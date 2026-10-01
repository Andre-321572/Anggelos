<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Delivery;
use App\Models\DeliveryLog;
use Illuminate\Http\Request;

class CourierController extends Controller
{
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
        ]);
    }

    /**
     * Lister les courses disponibles en attente
     */
    public function availableOrders(Request $request)
    {
        $user = $request->user();

        if (!$user->isApprovedCourier()) {
            return response()->json(['message' => 'Compte livreur non validé.'], 403);
        }

        $deliveries = Delivery::where('status', 'pending')
            ->whereNull('courier_id')
            ->with('client:id,name,phone')
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'deliveries' => $deliveries,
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

        if ($delivery->status !== 'pending' || $delivery->courier_id !== null) {
            return response()->json(['message' => 'Cette livraison a déjà été prise par un autre livreur.'], 400);
        }

        $delivery->courier_id = $user->id;
        $delivery->status = 'accepted';
        $delivery->save();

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
                '🚴 Course Acceptée !',
                "Votre livreur {$user->name} a pris en charge votre livraison.",
                ['delivery_id' => $delivery->id, 'status' => 'accepted']
            );
        }

        return response()->json([
            'message' => 'Livraison acceptée avec succès',
            'delivery' => $delivery->load(['client', 'courier']),
        ]);
    }

    /**
     * Mettre à jour l'étape de livraison (picked_up, in_transit, delivered, cancelled)
     */
    public function updateDeliveryStatus($id, Request $request)
    {
        $request->validate([
            'status' => 'required|string|in:picked_up,in_transit,delivered,cancelled',
            'note' => 'nullable|string',
        ]);

        $user = $request->user();
        $delivery = Delivery::where('id', $id)->where('courier_id', $user->id)->first();

        if (!$delivery) {
            return response()->json(['message' => 'Livraison non trouvée ou non assignée à votre compte.'], 404);
        }

        $delivery->status = $request->status;

        if ($request->status === 'picked_up') {
            $delivery->pickup_at = now();
        } elseif ($request->status === 'delivered') {
            $delivery->delivered_at = now();
        }

        $delivery->save();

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
                'picked_up' => '📦 Colis Récupéré !',
                'in_transit' => '🚚 Colis en Route !',
                'delivered' => '🎉 Colis Livré !',
                'cancelled' => '⚠️ Course Annulée',
            ];
            $statusMsgs = [
                'picked_up' => "Le livreur {$user->name} a récupéré votre colis.",
                'in_transit' => "Votre livreur est en chemin vers l'adresse de destination.",
                'delivered' => "Votre colis a été remis à {$delivery->recipient_name}. Merci d'utiliser Anggelos !",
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
            'delivery' => $delivery,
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
            'cod_collected' => 'nullable|boolean',
            'note' => 'nullable|string',
        ]);

        $user = $request->user();
        $delivery = Delivery::where('id', $id)->where('courier_id', $user->id)->first();

        if (!$delivery) {
            return response()->json(['message' => 'Livraison non trouvée ou non assignée à votre compte.'], 404);
        }

        if ($delivery->otp_code && trim($delivery->otp_code) !== trim($request->otp_code)) {
            return response()->json(['message' => 'Code OTP incorrect. Veuillez demander le code secret à 4 chiffres au destinataire.'], 422);
        }

        // Upload de la photo de preuve de livraison (POD)
        if ($request->hasFile('pod_photo')) {
            $delivery->pod_photo_path = $request->file('pod_photo')->store('kyc/pod', 'public');
        }

        // Upload de la signature numérique du destinataire (POD)
        if ($request->hasFile('recipient_signature')) {
            $delivery->recipient_signature_path = $request->file('recipient_signature')->store('kyc/signatures', 'public');
        }

        // Gestion du Cash-on-Delivery (Collecte d'espèces)
        if ($delivery->cod_amount > 0 && $request->boolean('cod_collected')) {
            $delivery->cod_collected = true;
            if ($user->courierProfile) {
                $user->courierProfile->cash_on_hand += $delivery->cod_amount;
                $user->courierProfile->save();
            }
        }

        // Calcul des commissions (85% livreur, 15% plateforme)
        $courierEarnings = round($delivery->delivery_fee * 0.85);
        $platformFee = round($delivery->delivery_fee * 0.15);

        $delivery->status = 'delivered';
        $delivery->delivered_at = now();
        $delivery->courier_earnings = $courierEarnings;
        $delivery->platform_fee = $platformFee;
        $delivery->save();

        // Créditer le solde du livreur
        $profile = $user->courierProfile;
        if ($profile) {
            $profile->balance += $courierEarnings;
            $profile->save();
        }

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
                '🎉 Colis Livré avec Succès !',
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

        return response()->json([
            'balance' => $profile ? $profile->balance : 0,
            'cash_on_hand' => $profile ? $profile->cash_on_hand : 0,
            'mobile_money_provider' => $profile ? $profile->mobile_money_provider : null,
            'mobile_money_number' => $profile ? $profile->mobile_money_number : null,
            'total_earnings' => (float) $totalEarnings,
            'completed_deliveries_count' => $completedDeliveriesCount,
            'payout_requests' => $payoutRequests,
        ]);
    }

    /**
     * Configuration des identifiants Mobile Money pour les retraits
     */
    public function updateWalletSettings(Request $request)
    {
        $validated = $request->validate([
            'mobile_money_provider' => 'required|string|in:T-Money,Flooz,Orange Money,Wave',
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
            ->get();

        return response()->json([
            'deliveries' => $deliveries,
        ]);
    }
}
