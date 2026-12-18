<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\DeliveryLog;
use App\Services\DispatchService;
use App\Services\Payments\PaymentException;
use App\Services\Payments\PaymentService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class CourierController extends Controller
{
    /**
     * Statuts d'une course assignée encore en cours. Une course "delivered" ou
     * "cancelled" est clôturée : son statut ne peut plus changer.
     */
    private const OPEN_STATUSES = ['accepted', 'picked_up', 'in_transit'];

    /**
     * Basculer le statut en ligne / hors ligne
     */
    public function toggleOnline(Request $request)
    {
        $user = $request->user();

        if (!$user->isApprovedCourier()) {
            return response()->json([
                'message' => 'Votre compte livreur n\'a pas encore été validé par l\'administration.',
                'status' => $user->courierProfile ? $user->courierProfile->status : 'none',
            ], 403);
        }

        $profile = $user->courierProfile;

        // Pendant une course, le client suit le livreur sur la carte : il reste en ligne
        if ($profile->is_online && app(DispatchService::class)->isBusy($user->id)) {
            return response()->json([
                'message' => 'Terminez votre course en cours avant de passer hors ligne : le client suit votre position.',
                'is_online' => true,
            ], 409);
        }

        $profile->is_online = !$profile->is_online;
        $profile->save();

        return response()->json([
            'message' => $profile->is_online ? 'Vous êtes maintenant EN LIGNE' : 'Vous êtes maintenant HORS LIGNE',
            'is_online' => $profile->is_online,
        ]);
    }

    /**
     * Mettre à jour la géolocalisation GPS du livreur
     */
    public function updateLocation(Request $request)
    {
        $request->validate([
            'latitude' => 'required|numeric',
            'longitude' => 'required|numeric',
        ]);

        $user = $request->user();

        if (!$user->isApprovedCourier()) {
            return response()->json(['message' => 'Compte livreur non validé.'], 403);
        }

        $profile = $user->courierProfile;
        $profile->current_latitude = $request->latitude;
        $profile->current_longitude = $request->longitude;
        $profile->last_location_updated_at = now();
        $profile->save();

        // Broadcast position GPS en temps réel
        event(new \App\Events\CourierLocationUpdated($user, (float) $request->latitude, (float) $request->longitude));

        return response()->json([
            'message' => 'Position GPS mise à jour',
            'latitude' => $profile->current_latitude,
            'longitude' => $profile->current_longitude,
            // En course, l'application envoie sa position plus souvent (suivi en direct)
            'in_delivery' => app(DispatchService::class)->isBusy($user->id),
        ]);
    }

    /**
     * Courses en attente proches du livreur : même type de véhicule, ramassage
     * dans le rayon autour de sa position. Le contact du destinataire est masqué.
     */
    public function availableOrders(Request $request, DispatchService $dispatch)
    {
        $user = $request->user();

        if (!$user->isApprovedCourier()) {
            return response()->json(['message' => 'Compte livreur non validé.'], 403);
        }

        $profile = $user->courierProfile;

        if (!$profile->is_online) {
            return response()->json([
                'deliveries' => [],
                'message' => 'Passez en ligne pour voir les courses proches de vous.',
            ]);
        }

        // Une course à la fois : rien de nouveau tant que la course en cours n'est pas livrée
        if ($dispatch->isBusy($user->id)) {
            return response()->json([
                'deliveries' => [],
                'busy' => true,
                'message' => 'Terminez votre course en cours pour recevoir de nouvelles courses.',
            ]);
        }

        if ($dispatch->needsLocation($profile) && !$dispatch->hasFreshLocation($profile)) {
            return response()->json([
                'deliveries' => [],
                'location_required' => true,
                'message' => 'Activez votre localisation pour voir les courses proches de vous.',
            ]);
        }

        $deliveries = $dispatch->availableFor($profile)
            ->each(fn (Delivery $delivery) => $delivery->hideRecipientContactUntilPickup());

        return response()->json([
            'deliveries' => $deliveries,
            // null : déménageur, prévenu de tous les déménagements de la ville
            'radius_km' => $dispatch->needsLocation($profile) ? $dispatch->radiusKm() : null,
        ]);
    }

    /**
     * Accepter une course de livraison
     */
    public function acceptDelivery($id, Request $request)
    {
        $user = $request->user();

        if (!$user->isApprovedCourier()) {
            return response()->json(['message' => 'Compte livreur non validé par l\'admin.'], 403);
        }

        $delivery = Delivery::find($id);

        if (!$delivery) {
            return response()->json(['message' => 'Livraison non trouvée.'], 404);
        }

        if ($delivery->vehicle_type !== $user->courierProfile->vehicle_type) {
            return response()->json(['message' => 'Cette course demande un autre type de véhicule.'], 403);
        }

        if (app(DispatchService::class)->isBusy($user->id)) {
            return response()->json([
                'message' => 'Vous avez déjà une course en cours. Livrez-la avant d\'en accepter une autre.',
            ], 409);
        }

        // Attribution atomique : si deux livreurs acceptent en même temps, un seul l'obtient
        $assigned = Delivery::whereKey($delivery->id)
            ->where('status', 'pending')
            ->whereNull('courier_id')
            ->update(['courier_id' => $user->id, 'status' => 'accepted']);

        if ($assigned === 0) {
            return response()->json(['message' => 'Cette livraison a déjà été prise par un autre livreur.'], 400);
        }

        $delivery->refresh();

        DeliveryLog::create([
            'delivery_id' => $delivery->id,
            'status' => 'accepted',
            'note' => 'Course acceptée par le livreur ' . $user->name,
            'latitude' => $user->courierProfile->current_latitude,
            'longitude' => $user->courierProfile->current_longitude,
        ]);

        // Dispatch WebSocket Event
        event(new \App\Events\DeliveryStatusUpdated(
            $delivery,
            'Course acceptée par le livreur ' . $user->name,
            $user->courierProfile->current_latitude,
            $user->courierProfile->current_longitude
        ));

        // Push notification au client
        if ($delivery->client) {
            $pushService = new \App\Services\PushNotificationService();
            $pushService->sendToUser(
                $delivery->client,
                'Course acceptée',
                "Votre livreur {$user->name} a pris en charge votre livraison.",
                ['delivery_id' => $delivery->id, 'status' => 'accepted']
            );
        }

        return response()->json([
            'message' => 'Livraison acceptée avec succès',
            'delivery' => $delivery->load(['client:id,name,phone', 'courier'])->hideRecipientContactUntilPickup(),
        ]);
    }

    /**
     * Mettre à jour l'étape de livraison (picked_up, in_transit, cancelled).
     * Le passage à "delivered" se fait uniquement via completeDeliveryWithOtp.
     */
    public function updateDeliveryStatus($id, Request $request)
    {
        if ($request->input('status') === 'delivered') {
            return response()->json(['message' => 'La livraison doit être validée avec le code OTP du destinataire.'], 422);
        }

        $request->validate([
            'status' => 'required|string|in:picked_up,in_transit,cancelled',
            'note' => 'nullable|string',
        ]);

        $user = $request->user();
        $delivery = Delivery::where('id', $id)->where('courier_id', $user->id)->first();

        if (!$delivery) {
            return response()->json(['message' => 'Livraison non trouvée ou non assignée à votre compte.'], 404);
        }

        $changes = ['status' => $request->status];

        if ($request->status === 'picked_up') {
            $changes['pickup_at'] = now();
        }

        // Mise à jour conditionnelle et atomique : une course clôturée (livrée ou
        // annulée) ne peut pas être rouverte, même par des requêtes simultanées.
        $updated = Delivery::whereKey($delivery->id)
            ->whereIn('status', self::OPEN_STATUSES)
            ->update($changes);

        if ($updated === 0) {
            return response()->json(['message' => 'Cette livraison est déjà clôturée et ne peut plus changer de statut.'], 409);
        }

        $delivery->refresh();

        $lat = $user->courierProfile ? $user->courierProfile->current_latitude : null;
        $lng = $user->courierProfile ? $user->courierProfile->current_longitude : null;

        DeliveryLog::create([
            'delivery_id' => $delivery->id,
            'status' => $request->status,
            'note' => $request->note ?? 'Changement de statut par le livreur ' . $user->name,
            'latitude' => $lat,
            'longitude' => $lng,
        ]);

        // Dispatch WebSocket Event
        event(new \App\Events\DeliveryStatusUpdated($delivery, $request->note, $lat, $lng));

        // Dispatch Webhook Notification vers le marchand e-commerce
        \App\Services\WebhookService::dispatch($delivery);

        // Push Notification au Client
        if ($delivery->client) {
            $statusTitles = [
                'picked_up' => 'Colis récupéré',
                'in_transit' => 'Colis en route',
                'cancelled' => 'Course annulée',
            ];
            $statusMsgs = [
                'picked_up' => "Le livreur {$user->name} a récupéré votre colis.",
                'in_transit' => "Votre livreur est en chemin vers l'adresse de destination.",
                'cancelled' => "La course a été annulée.",
            ];

            $pushService = new \App\Services\PushNotificationService();
            $pushService->sendToUser(
                $delivery->client,
                $statusTitles[$request->status] ?? 'Mise à jour Livraison',
                $statusMsgs[$request->status] ?? 'Le statut de votre livraison a été mis à jour.',
                ['delivery_id' => $delivery->id, 'status' => $request->status]
            );
        }

        return response()->json([
            'message' => 'Statut mis à jour avec succès',
            'delivery' => $delivery->hideRecipientContactUntilPickup(),
        ]);
    }

    /**
     * Valider la livraison avec le Code OTP destinataire, Photo POD, Signature Tactile & COD
     */
    public function completeDeliveryWithOtp($id, Request $request)
    {
        $request->validate([
            'otp_code' => 'required|string|size:4',
            'pod_photo' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:10240',
            'recipient_signature' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:10240',
            // Signature tracée sur l'écran du livreur : image PNG en base64 (data URL)
            'recipient_signature_data' => 'nullable|string|max:1500000',
            // Note donnée par le destinataire au moment de la remise
            'rating' => 'nullable|integer|min:1|max:5',
            'cod_collected' => 'nullable|boolean',
            'note' => 'nullable|string',
        ]);

        $signaturePng = null;
        if ($request->filled('recipient_signature_data')) {
            $signaturePng = $this->decodeSignature($request->input('recipient_signature_data'));
            if ($signaturePng === null) {
                return response()->json(['message' => 'Signature illisible. Faites signer à nouveau le destinataire.'], 422);
            }
        }

        $user = $request->user();
        $delivery = Delivery::where('id', $id)->where('courier_id', $user->id)->first();

        if (!$delivery) {
            return response()->json(['message' => 'Livraison non trouvée ou non assignée à votre compte.'], 404);
        }

        if (!in_array($delivery->status, self::OPEN_STATUSES, true)) {
            return response()->json(['message' => 'Cette livraison est déjà clôturée.'], 409);
        }

        // Les frais doivent être encaissés à l'arrivée (espèces ou Mobile Money) avant la remise.
        // Les commandes de l'API marchand (sans moyen de paiement) sont facturées au marchand.
        if ($delivery->payment_method !== null && $delivery->payment_status !== 'paid') {
            return response()->json(['message' => 'Encaissez d\'abord les frais de livraison (espèces ou Mobile Money) avant de valider la remise.'], 422);
        }

        // Comparaison stricte et à temps constant : une course sans OTP ne peut pas être validée ici
        if (!$delivery->otp_code || !hash_equals(trim((string) $delivery->otp_code), trim($request->otp_code))) {
            return response()->json(['message' => 'Code OTP incorrect. Veuillez demander le code secret à 4 chiffres au destinataire.'], 422);
        }

        // Upload de la photo de preuve de livraison (POD) et de la signature du destinataire
        $podPhotoPath = $request->hasFile('pod_photo')
            ? $request->file('pod_photo')->store('kyc/pod', 'public')
            : null;
        $signaturePath = null;
        if ($request->hasFile('recipient_signature')) {
            $signaturePath = $request->file('recipient_signature')->store('kyc/signatures', 'public');
        } elseif ($signaturePng !== null) {
            $signaturePath = 'kyc/signatures/' . Str::random(40) . '.png';
            Storage::disk('public')->put($signaturePath, $signaturePng);
        }
        $rating = $request->filled('rating') ? (int) $request->input('rating') : null;

        // Gestion du Cash-on-Delivery (Collecte d'espèces)
        $codCollected = $delivery->cod_amount > 0 && $request->boolean('cod_collected');

        // Calcul des commissions (85% livreur, 15% plateforme)
        $courierEarnings = round($delivery->delivery_fee * 0.85);
        $platformFee = round($delivery->delivery_fee * 0.15);

        // Clôture atomique : seule la requête qui fait réellement passer la course
        // d'un statut ouvert à "delivered" crédite le livreur (pas de double crédit
        // en cas de rejeu ou de requêtes simultanées).
        $closed = DB::transaction(function () use ($delivery, $user, $podPhotoPath, $signaturePath, $rating, $codCollected, $courierEarnings, $platformFee) {
            $changes = [
                'status' => 'delivered',
                'delivered_at' => now(),
                'courier_earnings' => $courierEarnings,
                'platform_fee' => $platformFee,
            ];
            if ($podPhotoPath) {
                $changes['pod_photo_path'] = $podPhotoPath;
            }
            if ($signaturePath) {
                $changes['recipient_signature_path'] = $signaturePath;
            }
            if ($rating) {
                $changes['rating'] = $rating;
            }
            if ($codCollected) {
                $changes['cod_collected'] = true;
            }

            $updated = Delivery::whereKey($delivery->id)
                ->whereIn('status', self::OPEN_STATUSES)
                ->update($changes);

            if ($updated === 0) {
                return false;
            }

            // Incréments SQL atomiques du solde et des espèces détenues
            CourierProfile::where('user_id', $user->id)->increment('balance', $courierEarnings);
            if ($codCollected) {
                CourierProfile::where('user_id', $user->id)->increment('cash_on_hand', $delivery->cod_amount);
            }

            return true;
        });

        if (!$closed) {
            Storage::disk('public')->delete(array_filter([$podPhotoPath, $signaturePath]));
            return response()->json(['message' => 'Cette livraison est déjà clôturée.'], 409);
        }

        $delivery->refresh();
        $profile = $user->courierProfile()->first();

        $lat = $profile ? $profile->current_latitude : null;
        $lng = $profile ? $profile->current_longitude : null;

        DeliveryLog::create([
            'delivery_id' => $delivery->id,
            'status' => 'delivered',
            'note' => $request->note ?? 'Livraison validée par OTP par le livreur ' . $user->name,
            'latitude' => $lat,
            'longitude' => $lng,
        ]);

        // Dispatch WebSocket Event
        event(new \App\Events\DeliveryStatusUpdated($delivery, 'Livraison validée par OTP', $lat, $lng));

        // Dispatch Webhook Notification vers le marchand e-commerce
        \App\Services\WebhookService::dispatch($delivery);

        // Push Notification au Client
        if ($delivery->client) {
            $pushService = new \App\Services\PushNotificationService();
            $pushService->sendToUser(
                $delivery->client,
                'Colis livré',
                "Votre colis a été remis à {$delivery->recipient_name}. Merci d'utiliser Anggelos !",
                ['delivery_id' => $delivery->id, 'status' => 'delivered']
            );
        }

        return response()->json([
            'message' => 'Livraison validée par OTP avec succès ! Vos gains de ' . $courierEarnings . ' FCFA ont été crédités.',
            'delivery' => $delivery,
            'courier_earnings' => $courierEarnings,
            'current_balance' => $profile ? $profile->balance : 0,
        ]);
    }

    /**
     * Portefeuille du livreur (Gains, Solde, Demandes de Retrait)
     */
    public function getWallet(Request $request)
    {
        $user = $request->user();
        $profile = $user->courierProfile;

        $payoutRequests = \App\Models\PayoutRequest::where('courier_id', $user->id)
            ->orderBy('created_at', 'desc')
            ->take(20)
            ->get();

        $completedDeliveriesCount = Delivery::where('courier_id', $user->id)
            ->where('status', 'delivered')
            ->count();

        $totalEarnings = Delivery::where('courier_id', $user->id)
            ->where('status', 'delivered')
            ->sum('courier_earnings');

        // Note moyenne laissée par les destinataires et les clients
        $ratings = Delivery::where('courier_id', $user->id)
            ->where('status', 'delivered')
            ->whereNotNull('rating')
            ->selectRaw('AVG(rating) as average, COUNT(*) as total')
            ->first();

        return response()->json([
            'balance' => $profile ? $profile->balance : 0,
            'cash_on_hand' => $profile ? $profile->cash_on_hand : 0,
            'mobile_money_provider' => $profile ? $profile->mobile_money_provider : null,
            'mobile_money_number' => $profile ? $profile->mobile_money_number : null,
            'total_earnings' => (float) $totalEarnings,
            'completed_deliveries_count' => $completedDeliveriesCount,
            'rating_average' => $ratings && $ratings->total ? round((float) $ratings->average, 1) : null,
            'rating_count' => $ratings ? (int) $ratings->total : 0,
            'payout_requests' => $payoutRequests,
        ]);
    }

    /**
     * Configuration des identifiants Mobile Money pour les retraits
     */
    public function updateWalletSettings(Request $request)
    {
        $validated = $request->validate([
            'mobile_money_provider' => 'required|string|in:Mixx by Yas,Moov Money',
            'mobile_money_number' => 'required|string|max:30',
        ]);

        $user = $request->user();
        $profile = $user->courierProfile;

        if ($profile) {
            $profile->mobile_money_provider = $validated['mobile_money_provider'];
            $profile->mobile_money_number = $validated['mobile_money_number'];
            $profile->save();
        }

        return response()->json([
            'message' => 'Identifiants Mobile Money enregistrés avec succès',
            'mobile_money_provider' => $profile->mobile_money_provider,
            'mobile_money_number' => $profile->mobile_money_number,
        ]);
    }

    /**
     * Soumettre une demande de retrait Mobile Money (Cash-out)
     */
    public function requestPayout(Request $request)
    {
        $validated = $request->validate([
            'amount' => 'required|numeric|min:500',
        ]);

        $user = $request->user();
        $profile = $user->courierProfile;

        if (!$profile || !$profile->mobile_money_number) {
            return response()->json(['message' => 'Veuillez d\'abord configurer votre numéro Mobile Money dans votre portefeuille.'], 400);
        }

        if ($profile->balance < $validated['amount']) {
            return response()->json(['message' => 'Solde insuffisant pour ce montant de retrait.'], 400);
        }

        // Déduire du solde temporairement
        $profile->balance -= $validated['amount'];
        $profile->save();

        $payout = \App\Models\PayoutRequest::create([
            'courier_id' => $user->id,
            'amount' => $validated['amount'],
            'provider' => $profile->mobile_money_provider,
            'phone_number' => $profile->mobile_money_number,
            'status' => 'pending',
        ]);

        return response()->json([
            'message' => 'Demande de retrait de ' . $validated['amount'] . ' FCFA soumise. L\'administration procédera au virement sous peu.',
            'payout_request' => $payout,
            'new_balance' => $profile->balance,
        ], 201);
    }

    /**
     * Mes livraisons en cours et passées
     */
    public function myDeliveries(Request $request)
    {
        $user = $request->user();

        $deliveries = Delivery::where('courier_id', $user->id)
            ->with(['client:id,name,phone', 'logs'])
            ->orderBy('created_at', 'desc')
            ->get()
            ->each(fn (Delivery $delivery) => $delivery->hideRecipientContactUntilPickup());

        return response()->json([
            'deliveries' => $deliveries,
        ]);
    }

    /**
     * Encaissement à l'arrivée : le livreur déclare avoir reçu les frais en espèces.
     */
    public function confirmCashPayment($id, Request $request, PaymentService $payments)
    {
        $delivery = $this->deliveryAtDestination($id, $request);

        if (!$delivery) {
            return response()->json(['message' => 'Livraison introuvable ou colis pas encore récupéré.'], 404);
        }

        try {
            $payments->confirmCash($delivery);
        } catch (PaymentException $e) {
            return response()->json(['message' => $e->getMessage()], $e->status);
        }

        return response()->json([
            'message' => 'Paiement en espèces enregistré.',
            'payment' => $this->paymentState($delivery),
        ]);
    }

    /**
     * Encaissement à l'arrivée : demande de paiement Mobile Money envoyée sur le
     * téléphone du payeur (par défaut le destinataire), à valider avec son code secret.
     */
    public function requestMobileMoneyPayment($id, Request $request, PaymentService $payments)
    {
        $validated = $request->validate([
            'method' => 'required|string|in:mixx,moov',
            'phone_number' => 'required|string|max:30',
        ]);

        $phone = PaymentService::normalizeTogoPhone($validated['phone_number']);
        if (!$phone) {
            return response()->json(['message' => 'Numéro invalide : saisissez un numéro togolais à 8 chiffres.'], 422);
        }

        $delivery = $this->deliveryAtDestination($id, $request);

        if (!$delivery) {
            return response()->json(['message' => 'Livraison introuvable ou colis pas encore récupéré.'], 404);
        }

        try {
            $payments->requestMobileMoney($delivery, $validated['method'], $phone);
        } catch (PaymentException $e) {
            return response()->json(['message' => $e->getMessage()], $e->status);
        }

        return response()->json([
            'message' => 'Demande envoyée. Le payeur doit valider le paiement sur son téléphone.',
            'payment' => $this->paymentState($delivery),
        ], 201);
    }

    /**
     * État du paiement d'une course (revérifié auprès de l'agrégateur si en attente).
     */
    public function paymentStatus($id, Request $request, PaymentService $payments)
    {
        $delivery = Delivery::where('id', $id)->where('courier_id', $request->user()->id)->first();

        if (!$delivery) {
            return response()->json(['message' => 'Livraison non trouvée ou non assignée à votre compte.'], 404);
        }

        $payments->syncPendingPayments($delivery);

        return response()->json([
            'payment' => $this->paymentState($delivery),
        ]);
    }

    /**
     * Course du livreur dont le colis a été récupéré (encaissement possible).
     */
    /**
     * Décode la signature envoyée en data URL (« data:image/png;base64,… »).
     * Renvoie les octets du PNG, ou null si ce n'est pas une image PNG valide.
     */
    private function decodeSignature(string $dataUrl): ?string
    {
        if (!preg_match('#^data:image/png;base64,([A-Za-z0-9+/=\s]+)$#', $dataUrl, $matches)) {
            return null;
        }

        $png = base64_decode(preg_replace('/\s+/', '', $matches[1]), true);
        if ($png === false || strlen($png) > 1024 * 1024) {
            return null;
        }

        $info = @getimagesizefromstring($png);

        return ($info && $info[2] === IMAGETYPE_PNG) ? $png : null;
    }

    private function deliveryAtDestination($id, Request $request): ?Delivery
    {
        return Delivery::where('id', $id)
            ->where('courier_id', $request->user()->id)
            ->whereIn('status', ['picked_up', 'in_transit'])
            ->first();
    }

    private function paymentState(Delivery $delivery): array
    {
        $delivery->refresh();

        return [
            'payment_method' => $delivery->payment_method,
            'payment_status' => $delivery->payment_status,
            'paid_at' => $delivery->paid_at?->toIso8601String(),
            'amount' => $delivery->delivery_fee,
            'latest_attempt' => $delivery->payments()->latest('id')->first(),
        ];
    }
}
