<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Delivery;
use App\Models\DeliveryCall;
use App\Models\DeliveryMessage;
use App\Models\User;
use App\Services\PushNotificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Discussion entre le livreur et le client qui a lancé la commande (pas le
 * destinataire) : messages écrits, notes vocales et appels audio dans
 * l'application. Les appels relient les deux téléphones en WebRTC ; le serveur
 * ne fait que transmettre l'offre et la réponse de connexion.
 */
class DeliveryChatController extends Controller
{
    // Discussion et appels possibles tant que la course est en cours
    private const OPEN_STATUSES = ['accepted', 'picked_up', 'in_transit'];

    private const MAX_VOICE_SECONDS = 120;
    private const MAX_VOICE_BYTES = 2 * 1024 * 1024;

    // Sans réponse au bout de 45 s : appel manqué
    private const RING_TIMEOUT_SECONDS = 45;
    // Pendant un appel, chaque téléphone se signale toutes les 2 s ; silence de 30 s : appel coupé
    private const HEARTBEAT_TIMEOUT_SECONDS = 30;

    /**
     * Messages de la course (les plus récents, ou ceux après ?after=id).
     * Les messages reçus sont marqués comme lus.
     */
    public function messages(Request $request, $id)
    {
        $me = $request->user();
        $delivery = $this->deliveryFor($me, $id);
        $this->expireStaleCalls();

        $after = (int) $request->query('after', 0);
        $query = DeliveryMessage::where('delivery_id', $delivery->id)->with('sender:id,name');
        $messages = $after > 0
            ? $query->where('id', '>', $after)->orderBy('id')->take(200)->get()
            : $query->orderByDesc('id')->take(200)->get()->reverse()->values();

        DeliveryMessage::where('delivery_id', $delivery->id)
            ->where('sender_id', '!=', $me->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        $call = DeliveryCall::where('delivery_id', $delivery->id)->whereIn('status', DeliveryCall::OPEN)->latest('id')->first();
        $other = $this->otherParty($delivery, $me);

        return response()->json([
            'messages' => $messages->map(fn (DeliveryMessage $m) => $this->presentMessage($m, $me))->values(),
            // Dernier de mes messages lu par l'autre personne
            'read_up_to' => (int) DeliveryMessage::where('delivery_id', $delivery->id)
                ->where('sender_id', $me->id)
                ->whereNotNull('read_at')
                ->max('id'),
            'can_write' => $this->isOpen($delivery),
            'other' => [
                'name' => $other?->name,
                'role' => $me->id === $delivery->client_id ? 'courier' : 'client',
            ],
            'tracking_code' => $delivery->tracking_code,
            'call' => $call ? $this->presentCall($call, $me) : null,
        ]);
    }

    public function sendText(Request $request, $id)
    {
        $validated = $request->validate([
            'body' => 'required|string|max:1000',
        ]);

        $me = $request->user();
        $delivery = $this->deliveryFor($me, $id);
        $this->ensureOpen($delivery);

        $body = trim($validated['body']);
        if ($body === '') {
            return response()->json(['message' => 'Écrivez un message.'], 422);
        }

        $message = DeliveryMessage::create([
            'delivery_id' => $delivery->id,
            'sender_id' => $me->id,
            'type' => DeliveryMessage::TEXT,
            'body' => $body,
        ]);

        $this->notify($delivery, $me, 'Message de ' . $me->name, Str::limit($body, 120));

        return response()->json(['message' => $this->presentMessage($message->load('sender:id,name'), $me)], 201);
    }

    /**
     * Note vocale enregistrée dans l'application : data URL base64
     * (audio/webm, audio/ogg ou audio/mp4), durée en secondes.
     */
    public function sendVoice(Request $request, $id)
    {
        $validated = $request->validate([
            'audio' => 'required|string|max:3000000',
            'duration' => 'required|integer|min:1|max:' . self::MAX_VOICE_SECONDS,
        ]);

        $me = $request->user();
        $delivery = $this->deliveryFor($me, $id);
        $this->ensureOpen($delivery);

        $audio = $this->decodeAudio($validated['audio']);
        if (!$audio) {
            return response()->json(['message' => 'Note vocale illisible. Réessayez.'], 422);
        }

        [$bytes, $mime, $extension] = $audio;
        $path = 'chat/' . $delivery->id . '/' . Str::random(40) . '.' . $extension;
        Storage::disk('local')->put($path, $bytes);

        $message = DeliveryMessage::create([
            'delivery_id' => $delivery->id,
            'sender_id' => $me->id,
            'type' => DeliveryMessage::VOICE,
            'audio_path' => $path,
            'audio_mime' => $mime,
            'audio_token' => Str::random(48),
            'duration_seconds' => $validated['duration'],
        ]);

        $this->notify($delivery, $me, 'Message de ' . $me->name, 'Note vocale · ' . $this->formatDuration($validated['duration']));

        return response()->json(['message' => $this->presentMessage($message->load('sender:id,name'), $me)], 201);
    }

    /**
     * Écoute d'une note vocale. L'adresse contient un jeton secret propre au
     * message : elle n'est donnée qu'aux deux participants de la discussion.
     */
    public function audio($message, $token)
    {
        $voice = DeliveryMessage::where('id', $message)->where('type', DeliveryMessage::VOICE)->first();

        if (!$voice || !$voice->audio_token || !hash_equals($voice->audio_token, (string) $token)) {
            abort(404);
        }

        $disk = Storage::disk('local');
        if (!$disk->exists($voice->audio_path)) {
            abort(404);
        }

        return response()->file($disk->path($voice->audio_path), [
            'Content-Type' => $voice->audio_mime ?: 'audio/webm',
            'Cache-Control' => 'private, max-age=86400',
        ]);
    }

    /**
     * Appels entrants et messages non lus, interrogés régulièrement par
     * l'application ouverte.
     */
    public function inbox(Request $request)
    {
        $me = $request->user();
        $this->expireStaleCalls();

        $incoming = DeliveryCall::where('callee_id', $me->id)
            ->where('status', DeliveryCall::RINGING)
            ->with(['caller:id,name,phone', 'callee:id,name,phone', 'delivery:id,tracking_code'])
            ->latest('id')
            ->first();

        $unread = DeliveryMessage::query()
            ->join('deliveries', 'deliveries.id', '=', 'delivery_messages.delivery_id')
            ->where(fn ($q) => $q->where('deliveries.client_id', $me->id)->orWhere('deliveries.courier_id', $me->id))
            ->where('delivery_messages.sender_id', '!=', $me->id)
            ->whereNull('delivery_messages.read_at')
            ->selectRaw('delivery_messages.delivery_id, COUNT(*) as unread, MAX(delivery_messages.id) as last_id')
            ->groupBy('delivery_messages.delivery_id')
            ->get();

        $lastMessages = DeliveryMessage::with('sender:id,name')->whereIn('id', $unread->pluck('last_id'))->get()->keyBy('id');

        return response()->json([
            'incoming_call' => $incoming ? $this->presentCall($incoming, $me) : null,
            'unread' => $unread->map(function ($row) use ($lastMessages) {
                $last = $lastMessages->get($row->last_id);

                return [
                    'delivery_id' => (int) $row->delivery_id,
                    'count' => (int) $row->unread,
                    'last_id' => (int) $row->last_id,
                    'from' => $last?->sender?->name,
                    'preview' => $last ? $this->preview($last) : null,
                ];
            })->values(),
            'total_unread' => (int) $unread->sum('unread'),
        ]);
    }

    /**
     * Serveurs de connexion (STUN / TURN) à utiliser avant de lancer un appel.
     */
    public function callConfig()
    {
        return response()->json(['ice_servers' => config('anggelos.webrtc.ice_servers')]);
    }

    /**
     * Lancer un appel : offre de connexion WebRTC du téléphone appelant.
     */
    public function startCall(Request $request, $id)
    {
        $validated = $request->validate([
            'offer' => 'required|string|max:20000',
        ]);

        $me = $request->user();
        $delivery = $this->deliveryFor($me, $id);
        $this->ensureOpen($delivery);
        $this->expireStaleCalls();

        $other = $this->otherParty($delivery, $me);
        if (!$other) {
            return response()->json(['message' => 'Personne à appeler introuvable.'], 404);
        }

        if (DeliveryCall::where('delivery_id', $delivery->id)->whereIn('status', DeliveryCall::OPEN)->exists()) {
            return response()->json(['message' => 'Un appel est déjà en cours pour cette course.'], 409);
        }

        $busy = DeliveryCall::whereIn('status', DeliveryCall::OPEN)
            ->where(fn ($q) => $q->whereIn('caller_id', [$me->id, $other->id])->orWhereIn('callee_id', [$me->id, $other->id]))
            ->exists();
        if ($busy) {
            return response()->json(['message' => $other->name . ' est déjà en ligne. Réessayez dans un instant.'], 409);
        }

        $call = DeliveryCall::create([
            'delivery_id' => $delivery->id,
            'caller_id' => $me->id,
            'callee_id' => $other->id,
            'status' => DeliveryCall::RINGING,
            'offer' => $validated['offer'],
            'caller_seen_at' => now(),
        ]);

        (new PushNotificationService())->sendToUser(
            $other,
            'Appel de ' . $me->name,
            'Course ' . $delivery->tracking_code . ' · ouvrez Anggelos pour répondre',
            ['type' => 'call', 'call_id' => $call->id, 'delivery_id' => $delivery->id],
            PushNotificationService::CHANNEL_NEW_ORDERS
        );

        return response()->json(['call' => $this->presentCall($call->load(['caller:id,name,phone', 'callee:id,name,phone', 'delivery:id,tracking_code']), $me)], 201);
    }

    /**
     * État d'un appel ; sert aussi de signal de présence pendant l'appel.
     */
    public function showCall(Request $request, $call)
    {
        $me = $request->user();
        $call = $this->callFor($me, $call);

        if ($call->isOpen()) {
            $call->forceFill([$call->caller_id === $me->id ? 'caller_seen_at' : 'callee_seen_at' => now()])->save();
        }
        $this->expireStaleCalls();

        return response()->json(['call' => $this->presentCall($call->fresh(['caller:id,name,phone', 'callee:id,name,phone', 'delivery:id,tracking_code']), $me)]);
    }

    public function answerCall(Request $request, $call)
    {
        $validated = $request->validate([
            'answer' => 'required|string|max:20000',
        ]);

        $me = $request->user();
        $call = $this->callFor($me, $call);

        if ($call->callee_id !== $me->id) {
            return response()->json(['message' => 'Seule la personne appelée peut répondre.'], 403);
        }

        $answered = DeliveryCall::whereKey($call->id)->where('status', DeliveryCall::RINGING)->update([
            'status' => DeliveryCall::ACTIVE,
            'answer' => $validated['answer'],
            'answered_at' => now(),
            'callee_seen_at' => now(),
            'caller_seen_at' => now(),
        ]);

        if (!$answered) {
            return response()->json(['message' => 'L\'appel est terminé.'], 409);
        }

        return response()->json(['call' => $this->presentCall($call->fresh(['caller:id,name,phone', 'callee:id,name,phone', 'delivery:id,tracking_code']), $me)]);
    }

    public function declineCall(Request $request, $call)
    {
        $me = $request->user();
        $call = $this->callFor($me, $call);

        if ($call->callee_id === $me->id && $call->status === DeliveryCall::RINGING) {
            $this->closeCall($call, 'declined');
        }

        return response()->json(['call' => $this->presentCall($call->fresh(['caller:id,name,phone', 'callee:id,name,phone', 'delivery:id,tracking_code']), $me)]);
    }

    public function endCall(Request $request, $call)
    {
        $me = $request->user();
        $call = $this->callFor($me, $call);

        if ($call->status === DeliveryCall::ACTIVE) {
            $this->closeCall($call, 'ended');
        } elseif ($call->status === DeliveryCall::RINGING) {
            $this->closeCall($call, $call->caller_id === $me->id ? 'cancelled' : 'declined');
        }

        return response()->json(['call' => $this->presentCall($call->fresh(['caller:id,name,phone', 'callee:id,name,phone', 'delivery:id,tracking_code']), $me)]);
    }

    // ─── Outils ───

    private function deliveryFor(User $me, $id): Delivery
    {
        $delivery = Delivery::with(['client:id,name', 'courier:id,name'])->find($id);

        if (!$delivery || !$delivery->courier_id || !in_array($me->id, [$delivery->client_id, $delivery->courier_id], true)) {
            abort(response()->json(['message' => 'Discussion introuvable.'], 404));
        }

        return $delivery;
    }

    private function callFor(User $me, $id): DeliveryCall
    {
        $call = DeliveryCall::with(['caller:id,name,phone', 'callee:id,name,phone', 'delivery:id,tracking_code'])->find($id);

        if (!$call || !in_array($me->id, [$call->caller_id, $call->callee_id], true)) {
            abort(response()->json(['message' => 'Appel introuvable.'], 404));
        }

        return $call;
    }

    private function isOpen(Delivery $delivery): bool
    {
        return in_array($delivery->status, self::OPEN_STATUSES, true);
    }

    private function ensureOpen(Delivery $delivery): void
    {
        if (!$this->isOpen($delivery)) {
            abort(response()->json(['message' => 'La course est terminée : la discussion est fermée.'], 409));
        }
    }

    // Le client qui a commandé parle au livreur, et inversement
    private function otherParty(Delivery $delivery, User $me): ?User
    {
        return $me->id === $delivery->client_id ? $delivery->courier : $delivery->client;
    }

    private function presentMessage(DeliveryMessage $message, User $me): array
    {
        return [
            'id' => $message->id,
            'type' => $message->type,
            'body' => $message->body,
            'mine' => $message->sender_id === $me->id,
            'sender_name' => $message->sender?->name,
            'duration_seconds' => $message->duration_seconds,
            // Chemin relatif : l'application le complète avec l'adresse du serveur
            'audio_url' => $message->type === DeliveryMessage::VOICE
                ? '/api/v1/chat/audio/' . $message->id . '/' . $message->audio_token
                : null,
            'created_at' => $message->created_at?->toIso8601String(),
        ];
    }

    private function presentCall(DeliveryCall $call, User $me): array
    {
        $iAmCaller = $call->caller_id === $me->id;

        return [
            'id' => $call->id,
            'delivery_id' => $call->delivery_id,
            'tracking_code' => $call->delivery?->tracking_code,
            'status' => $call->status,
            'i_am' => $iAmCaller ? 'caller' : 'callee',
            'other_name' => $iAmCaller ? $call->callee?->name : $call->caller?->name,
            // Repli si la connexion dans l'application échoue : appel téléphonique classique
            'other_phone' => $iAmCaller ? $call->callee?->phone : $call->caller?->phone,
            // Chaque téléphone ne reçoit que la description de connexion de l'autre
            'offer' => $iAmCaller ? null : $call->offer,
            'answer' => $iAmCaller ? $call->answer : null,
            'ice_servers' => config('anggelos.webrtc.ice_servers'),
            'answered_at' => $call->answered_at?->toIso8601String(),
            'created_at' => $call->created_at?->toIso8601String(),
        ];
    }

    /**
     * Appels sans réponse (sonnerie trop longue) ou dont un téléphone ne se
     * signale plus (réseau perdu, application fermée).
     */
    private function expireStaleCalls(): void
    {
        DeliveryCall::where('status', DeliveryCall::RINGING)
            ->where('created_at', '<', now()->subSeconds(self::RING_TIMEOUT_SECONDS))
            ->get()
            ->each(fn (DeliveryCall $call) => $this->closeCall($call, 'missed'));

        $limit = now()->subSeconds(self::HEARTBEAT_TIMEOUT_SECONDS);
        DeliveryCall::where('status', DeliveryCall::ACTIVE)
            ->where(fn ($q) => $q->where('caller_seen_at', '<', $limit)->orWhere('callee_seen_at', '<', $limit))
            ->get()
            ->each(fn (DeliveryCall $call) => $this->closeCall($call, 'ended'));
    }

    /**
     * Termine l'appel (une seule fois, même si les deux téléphones raccrochent
     * en même temps) et l'inscrit dans la discussion.
     */
    private function closeCall(DeliveryCall $call, string $status): void
    {
        $closed = DeliveryCall::whereKey($call->id)
            ->whereIn('status', DeliveryCall::OPEN)
            ->update(['status' => $status, 'ended_at' => now()]);

        if (!$closed) {
            return;
        }

        $call->refresh();
        $duration = $call->answered_at ? (int) $call->answered_at->diffInSeconds($call->ended_at, true) : null;

        DeliveryMessage::create([
            'delivery_id' => $call->delivery_id,
            'sender_id' => $call->caller_id,
            'type' => DeliveryMessage::CALL,
            'body' => match ($status) {
                'ended' => 'Appel · ' . $this->formatDuration((int) $duration),
                'declined' => 'Appel refusé',
                default => 'Appel manqué',
            },
            'duration_seconds' => $duration,
            // Pas de pastille « non lu » pour celui qui a appelé
            'read_at' => in_array($status, ['missed', 'cancelled'], true) ? null : now(),
        ]);

        if (in_array($status, ['missed', 'cancelled'], true) && $call->callee) {
            (new PushNotificationService())->sendToUser(
                $call->callee,
                'Appel manqué',
                ($call->caller?->name ?? 'Votre contact') . ' a essayé de vous appeler.',
                ['type' => 'chat', 'delivery_id' => $call->delivery_id]
            );
        }
    }

    private function notify(Delivery $delivery, User $me, string $title, string $body): void
    {
        $other = $this->otherParty($delivery, $me);
        if ($other) {
            (new PushNotificationService())->sendToUser($other, $title, $body, ['type' => 'chat', 'delivery_id' => $delivery->id]);
        }
    }

    /**
     * @return array{0: string, 1: string, 2: string}|null octets, type MIME, extension
     */
    private function decodeAudio(string $dataUrl): ?array
    {
        if (!preg_match('#^data:audio/[a-z0-9.+-]+(?:;[a-z0-9=._+-]+)*;base64,([A-Za-z0-9+/=\s]+)$#i', $dataUrl, $matches)) {
            return null;
        }

        $bytes = base64_decode(preg_replace('/\s+/', '', $matches[1]), true);
        if ($bytes === false || strlen($bytes) < 100 || strlen($bytes) > self::MAX_VOICE_BYTES) {
            return null;
        }

        // Type réel d'après le contenu du fichier, pas d'après ce que l'application annonce
        if (str_starts_with($bytes, "\x1A\x45\xDF\xA3")) {
            return [$bytes, 'audio/webm', 'webm'];
        }
        if (str_starts_with($bytes, 'OggS')) {
            return [$bytes, 'audio/ogg', 'ogg'];
        }
        if (substr($bytes, 4, 4) === 'ftyp') {
            return [$bytes, 'audio/mp4', 'm4a'];
        }

        return null;
    }

    private function preview(DeliveryMessage $message): string
    {
        return match ($message->type) {
            DeliveryMessage::VOICE => 'Note vocale',
            default => Str::limit((string) $message->body, 80),
        };
    }

    private function formatDuration(int $seconds): string
    {
        if ($seconds < 60) {
            return $seconds . ' s';
        }

        return intdiv($seconds, 60) . ' min ' . str_pad((string) ($seconds % 60), 2, '0', STR_PAD_LEFT);
    }
}
