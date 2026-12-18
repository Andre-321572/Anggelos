<?php

namespace App\Http\Controllers\Api;

use App\Support\Vehicles;
use App\Http\Controllers\Controller;
use App\Models\Delivery;
use App\Models\DeliveryLog;
use App\Services\Payments\PaymentService;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ClientDeliveryController extends Controller
{
    /**
     * Seuls champs du profil livreur exposés au client (véhicule + position de suivi).
     * Les données KYC, le solde et le numéro Mobile Money restent privés.
     */
    private const PUBLIC_COURIER_PROFILE = 'courier.courierProfile:id,user_id,vehicle_type,vehicle_plate,current_latitude,current_longitude,last_location_updated_at';

    /**
     * Obtenir une estimation dynamique du prix et de la durée avant création
     */
    public function estimatePrice(Request $request)
    {
        $validated = $request->validate([
            'pickup_latitude' => 'required|numeric',
            'pickup_longitude' => 'required|numeric',
            'dropoff_latitude' => 'required|numeric',
            'dropoff_longitude' => 'required|numeric',
            'parcel_weight_kg' => 'nullable|numeric|min:0.1',
            'vehicle_type' => 'nullable|string|' . Vehicles::rule(),
        ]);

        $pricingService = new \App\Services\PricingService();
        $estimate = $pricingService->calculate(
            $validated['pickup_latitude'],
            $validated['pickup_longitude'],
            $validated['dropoff_latitude'],
            $validated['dropoff_longitude'],
            $validated['parcel_weight_kg'] ?? 1.0,
            $validated['vehicle_type'] ?? 'Motorcycle'
        );

        return response()->json($estimate);
    }

    /**
     * Créer une commande de livraison avec tarification dynamique
     */
    public function createDelivery(Request $request, PaymentService $payments)
    {
        $validated = $request->validate([
            'pickup_address' => 'required|string|max:255',
            'pickup_latitude' => 'required|numeric',
            'pickup_longitude' => 'required|numeric',
            'dropoff_address' => 'required|string|max:255',
            'dropoff_latitude' => 'required|numeric',
            'dropoff_longitude' => 'required|numeric',
            'recipient_name' => 'required|string|max:255',
            'recipient_phone' => 'required|string|max:30',
            'parcel_description' => 'nullable|string',
            'parcel_weight_kg' => 'nullable|numeric|min:0.1',
            'vehicle_type' => 'nullable|string|' . Vehicles::rule(),
            'payment_method' => 'nullable|string|in:cash,mixx,moov',
        ]);

        $paymentMethod = $validated['payment_method'] ?? 'cash';
        if (!$payments->isAvailable($paymentMethod)) {
            return response()->json(['message' => 'Le paiement Mobile Money n\'est pas encore disponible. Choisissez le paiement en espèces.'], 422);
        }

        $user = $request->user();

        $pricingService = new \App\Services\PricingService();
        $estimate = $pricingService->calculate(
            $validated['pickup_latitude'],
            $validated['pickup_longitude'],
            $validated['dropoff_latitude'],
            $validated['dropoff_longitude'],
            $validated['parcel_weight_kg'] ?? 1.0,
            $validated['vehicle_type'] ?? 'Motorcycle'
        );

        $trackingCode = 'ANG-' . strtoupper(Str::random(4)) . '-' . rand(100, 999);
        $otpCode = (string) random_int(1000, 9999);

        $delivery = Delivery::create([
            'tracking_code' => $trackingCode,
            'otp_code' => $otpCode,
            'client_id' => $user->id,
            'pickup_address' => $validated['pickup_address'],
            'pickup_latitude' => $validated['pickup_latitude'],
            'pickup_longitude' => $validated['pickup_longitude'],
            'dropoff_address' => $validated['dropoff_address'],
            'dropoff_latitude' => $validated['dropoff_latitude'],
            'dropoff_longitude' => $validated['dropoff_longitude'],
            'recipient_name' => $validated['recipient_name'],
            'recipient_phone' => $validated['recipient_phone'],
            'parcel_description' => $validated['parcel_description'] ?? 'Colis Standard',
            'parcel_weight_kg' => $validated['parcel_weight_kg'] ?? 1.0,
            'vehicle_type' => $validated['vehicle_type'] ?? 'Motorcycle',
            'delivery_fee' => $estimate['total_fee'],
            'cod_amount' => $request->input('cod_amount', 0.00),
            'payment_method' => $paymentMethod,
            'payment_status' => 'unpaid',
            'status' => 'pending',
        ]);

        DeliveryLog::create([
            'delivery_id' => $delivery->id,
            'status' => 'pending',
            'note' => 'Commande de livraison créée par ' . $user->name,
            'latitude' => $validated['pickup_latitude'],
            'longitude' => $validated['pickup_longitude'],
        ]);

        // Dispatch WebSocket Event
        event(new \App\Events\DeliveryStatusUpdated($delivery, 'Nouvelle livraison disponible'));

        // Alerte (sonnerie) aux livreurs libres du bon véhicule : proches du ramassage,
        // ou dans toute la ville pour un déménagement
        (new \App\Services\PushNotificationService())->notifyNewDelivery($delivery);

        return response()->json([
            'message' => 'Demande de livraison créée avec succès',
            'delivery' => $delivery->makeVisible('otp_code'),
            'pricing_estimate' => $estimate,
        ], 201);
    }

    /**
     * Liste des livraisons commandées par le client
     */
    public function myDeliveries(Request $request)
    {
        $user = $request->user();

        $deliveries = Delivery::where('client_id', $user->id)
            ->with(['courier:id,name,phone', self::PUBLIC_COURIER_PROFILE])
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'deliveries' => $deliveries->makeVisible('otp_code'),
        ]);
    }

    /**
     * Détail et géolocalisation d'une livraison en cours (Suivi Carte)
     */
    public function showDelivery($id, Request $request)
    {
        $user = $request->user();

        $delivery = Delivery::where('id', $id)
            ->where('client_id', $user->id)
            ->with(['courier:id,name,phone', self::PUBLIC_COURIER_PROFILE, 'logs'])
            ->first();

        if (!$delivery) {
            return response()->json(['message' => 'Livraison introuvable.'], 404);
        }

        return response()->json([
            'delivery' => $delivery->makeVisible('otp_code'),
            // Temps d'arrivée du livreur (au départ, puis chez le destinataire)
            'courier_eta' => app(\App\Services\EtaService::class)->forDelivery($delivery),
        ]);
    }

    /**
     * Annuler une livraison (uniquement si statut pending)
     */
    public function cancelDelivery($id, Request $request)
    {
        $user = $request->user();

        $delivery = Delivery::where('id', $id)->where('client_id', $user->id)->first();

        if (!$delivery) {
            return response()->json(['message' => 'Livraison non trouvée.'], 404);
        }

        // Mise à jour conditionnelle : si un livreur accepte au même instant, l'annulation échoue
        $cancelled = Delivery::whereKey($delivery->id)
            ->where('status', 'pending')
            ->whereNull('courier_id')
            ->update(['status' => 'cancelled']);

        if (!$cancelled) {
            return response()->json(['message' => 'Impossible d\'annuler une livraison déjà prise en charge.'], 400);
        }

        $delivery->refresh();

        DeliveryLog::create([
            'delivery_id' => $delivery->id,
            'status' => 'cancelled',
            'note' => 'Annulation par le client',
        ]);

        return response()->json([
            'message' => 'Livraison annulée',
            'delivery' => $delivery,
        ]);
    }

    /**
     * Evaluer la prestation du livreur (Note 1 à 5 et Avis)
     */
    public function rateDelivery($id, Request $request)
    {
        $validated = $request->validate([
            'rating' => 'required|integer|min:1|max:5',
            'review_comment' => 'nullable|string|max:500',
        ]);

        $user = $request->user();

        $delivery = Delivery::where('id', $id)->where('client_id', $user->id)->first();

        if (!$delivery) {
            return response()->json(['message' => 'Livraison non trouvée.'], 404);
        }

        if ($delivery->status !== 'delivered') {
            return response()->json(['message' => 'Vous ne pouvez évaluer qu\'une livraison terminée.'], 400);
        }

        $delivery->rating = $validated['rating'];
        $delivery->review_comment = $validated['review_comment'] ?? null;
        $delivery->save();

        return response()->json([
            'message' => 'Merci pour votre évaluation !',
            'delivery' => $delivery,
        ]);
    }

    /**
     * Création de livraisons en lot / groupage (Batching Multi-Drop) avec remise groupée
     */
    public function createBatchDeliveries(Request $request, PaymentService $payments)
    {
        $validated = $request->validate([
            'pickup_address' => 'required|string|max:255',
            'pickup_latitude' => 'required|numeric',
            'pickup_longitude' => 'required|numeric',
            'vehicle_type' => 'nullable|string|' . Vehicles::rule(),
            'payment_method' => 'nullable|string|in:cash,mixx,moov',
            'items' => 'required|array|min:1|max:20',
            'items.*.dropoff_address' => 'required|string|max:255',
            'items.*.dropoff_latitude' => 'required|numeric',
            'items.*.dropoff_longitude' => 'required|numeric',
            'items.*.recipient_name' => 'required|string|max:255',
            'items.*.recipient_phone' => 'required|string|max:30',
            'items.*.parcel_description' => 'nullable|string',
            'items.*.parcel_weight_kg' => 'nullable|numeric|min:0.1',
            'items.*.cod_amount' => 'nullable|numeric|min:0',
        ]);

        $paymentMethod = $validated['payment_method'] ?? 'cash';
        if (!$payments->isAvailable($paymentMethod)) {
            return response()->json(['message' => 'Le paiement Mobile Money n\'est pas encore disponible. Choisissez le paiement en espèces.'], 422);
        }

        $user = $request->user();
        $batchCode = 'BATCH-' . strtoupper(Str::random(4)) . '-' . rand(100, 999);
        $pricingService = new \App\Services\PricingService();
        $createdDeliveries = [];
        $totalBatchFee = 0;

        foreach ($validated['items'] as $item) {
            $estimate = $pricingService->calculate(
                $validated['pickup_latitude'],
                $validated['pickup_longitude'],
                $item['dropoff_latitude'],
                $item['dropoff_longitude'],
                $item['parcel_weight_kg'] ?? 1.0,
                $validated['vehicle_type'] ?? 'Motorcycle'
            );

            // Remise de groupage 15% si plus d'une livraison dans le lot
            $fee = count($validated['items']) > 1 ? round($estimate['total_fee'] * 0.85) : $estimate['total_fee'];
            $totalBatchFee += $fee;

            $trackingCode = 'ANG-' . strtoupper(Str::random(4)) . '-' . rand(100, 999);
            $otpCode = (string) random_int(1000, 9999);

            $delivery = Delivery::create([
                'tracking_code' => $trackingCode,
                'batch_code' => $batchCode,
                'otp_code' => $otpCode,
                'client_id' => $user->id,
                'pickup_address' => $validated['pickup_address'],
                'pickup_latitude' => $validated['pickup_latitude'],
                'pickup_longitude' => $validated['pickup_longitude'],
                'dropoff_address' => $item['dropoff_address'],
                'dropoff_latitude' => $item['dropoff_latitude'],
                'dropoff_longitude' => $item['dropoff_longitude'],
                'recipient_name' => $item['recipient_name'],
                'recipient_phone' => $item['recipient_phone'],
                'parcel_description' => $item['parcel_description'] ?? 'Colis Groupé',
                'parcel_weight_kg' => $item['parcel_weight_kg'] ?? 1.0,
                'vehicle_type' => $validated['vehicle_type'] ?? 'Motorcycle',
                'delivery_fee' => $fee,
                'cod_amount' => $item['cod_amount'] ?? 0.00,
                'payment_method' => $paymentMethod,
                'payment_status' => 'unpaid',
                'status' => 'pending',
            ]);

            DeliveryLog::create([
                'delivery_id' => $delivery->id,
                'status' => 'pending',
                'note' => "Course de lot {$batchCode} créée par {$user->name}",
                'latitude' => $validated['pickup_latitude'],
                'longitude' => $validated['pickup_longitude'],
            ]);

            $createdDeliveries[] = $delivery->makeVisible('otp_code');
        }

        // Push aux livreurs proches (même point de ramassage et même véhicule pour tout le lot)
        $pushService = new \App\Services\PushNotificationService();
        $pushService->notifyNearbyCouriers(
            $createdDeliveries[0],
            'Nouvelles courses groupées · ' . Vehicles::label($createdDeliveries[0]->vehicle_type),
            count($createdDeliveries) . " courses groupées ({$batchCode}) pour un total de {$totalBatchFee} FCFA",
            ['batch_code' => $batchCode]
        );

        return response()->json([
            'message' => count($createdDeliveries) . ' livraisons groupées créées avec succès !',
            'batch_code' => $batchCode,
            'total_batch_fee' => $totalBatchFee,
            'deliveries' => $createdDeliveries,
        ], 201);
    }

    /**
     * Formule de la distance orthodromique (Haversine) en km
     */
    private function calculateDistance($lat1, $lon1, $lat2, $lon2)
    {
        $earthRadius = 6371; // km
        $dLat = deg2rad($lat2 - $lat1);
        $dLon = deg2rad($lon2 - $lon1);

        $a = sin($dLat / 2) * sin($dLat / 2) +
            cos(deg2rad($lat1)) * cos(deg2rad($lat2)) *
            sin($dLon / 2) * sin($dLon / 2);

        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

        return $earthRadius * $c;
    }
}
