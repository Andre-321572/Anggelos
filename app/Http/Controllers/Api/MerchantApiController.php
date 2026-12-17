<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Delivery;
use App\Models\DeliveryLog;
use App\Models\MerchantApiKey;
use App\Services\PricingService;

use Illuminate\Http\Request;
use Illuminate\Support\Str;

class MerchantApiController extends Controller
{
    /**
     * Générer ou mettre à jour une clé API Marchand & Webhook (E-Commerce)
     */
    public function generateApiKey(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'webhook_url' => 'nullable|url|max:255',
        ]);

        $user = $request->user();

        // Récupérer ou créer la clé API
        $merchantKey = MerchantApiKey::where('user_id', $user->id)->first();

        if ($merchantKey) {
            $merchantKey->name = $validated['name'];
            if ($request->has('webhook_url')) {
                $merchantKey->webhook_url = $validated['webhook_url'];
            }
            $merchantKey->api_key = 'ang_live_' . Str::random(32);
            $merchantKey->save();
        } else {
            $merchantKey = MerchantApiKey::generateKey($user, $validated['name'], $validated['webhook_url'] ?? null);
        }

        return response()->json([
            'message' => 'Clé API Marchand générée avec succès',
            'merchant_api_key' => $merchantKey,
        ], 201);
    }

    /**
     * Obtenir la clé API actuelle de l'utilisateur
     */
    public function getApiKey(Request $request)
    {
        $user = $request->user();
        $merchantKey = MerchantApiKey::where('user_id', $user->id)->first();

        return response()->json([
            'merchant_api_key' => $merchantKey,
        ]);
    }

    /**
     * Création automatique de livraison via l'API Marchande E-Commerce
     */
    public function createDeliveryFromApi(Request $request)
    {
        // Extraction de la clé API depuis le Header X-Api-Key ou la requête
        $apiKey = $request->header('X-Api-Key') ?? $request->input('api_key');

        if (!$apiKey) {
            return response()->json(['message' => 'En-tête X-Api-Key manquant.'], 401);
        }

        $merchantKey = MerchantApiKey::where('api_key', $apiKey)->where('is_active', true)->first();

        if (!$merchantKey) {
            return response()->json(['message' => 'Clé API Marchand invalide ou désactivée.'], 401);
        }

        $validated = $request->validate([
            'merchant_reference' => 'nullable|string|max:100',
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
            'vehicle_type' => 'nullable|string|in:Motorcycle,Car,Van',
            'cod_amount' => 'nullable|numeric|min:0',
            'webhook_url' => 'nullable|url',
        ]);

        $merchantUser = $merchantKey->user;

        $pricingService = new PricingService();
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
            'merchant_reference' => $validated['merchant_reference'] ?? null,
            'otp_code' => $otpCode,
            'client_id' => $merchantUser->id,
            'pickup_address' => $validated['pickup_address'],
            'pickup_latitude' => $validated['pickup_latitude'],
            'pickup_longitude' => $validated['pickup_longitude'],
            'dropoff_address' => $validated['dropoff_address'],
            'dropoff_latitude' => $validated['dropoff_latitude'],
            'dropoff_longitude' => $validated['dropoff_longitude'],
            'recipient_name' => $validated['recipient_name'],
            'recipient_phone' => $validated['recipient_phone'],
            'parcel_description' => $validated['parcel_description'] ?? 'Commande E-Commerce',
            'parcel_weight_kg' => $validated['parcel_weight_kg'] ?? 1.0,
            'vehicle_type' => $validated['vehicle_type'] ?? 'Motorcycle',
            'delivery_fee' => $estimate['total_fee'],
            'cod_amount' => $validated['cod_amount'] ?? 0.00,
            'webhook_url' => $validated['webhook_url'] ?? $merchantKey->webhook_url,
            'status' => 'pending',
        ]);

        DeliveryLog::create([
            'delivery_id' => $delivery->id,
            'status' => 'pending',
            'note' => 'Livraison créée via API Marchand (' . ($merchantKey->name) . ')',
            'latitude' => $validated['pickup_latitude'],
            'longitude' => $validated['pickup_longitude'],
        ]);

        // Dispatch Event WebSockets & Push
        event(new \App\Events\DeliveryStatusUpdated($delivery, 'Nouvelle commande e-commerce'));

        $pushService = new \App\Services\PushNotificationService();
        $pushService->notifyNearbyCouriers(
            $delivery,
            '🛒 Commande E-Commerce Disponible !',
            "Course marchande vers {$validated['dropoff_address']} ({$estimate['total_fee']} FCFA)",
            ['delivery_id' => $delivery->id]
        );

        return response()->json([
            'success' => true,
            'message' => 'Livraison créée avec succès via l\'API Marchand',
            'data' => [
                'id' => $delivery->id,
                'tracking_code' => $delivery->tracking_code,
                'merchant_reference' => $delivery->merchant_reference,
                'otp_code' => $delivery->otp_code,
                'delivery_fee' => $delivery->delivery_fee,
                'cod_amount' => $delivery->cod_amount,
                'status' => $delivery->status,
                'created_at' => $delivery->created_at->toIso8601String(),
            ],
        ], 201);
    }

    /**
     * Consulter le statut d'une livraison marchande via le code de suivi
     */
    public function getDeliveryStatusFromApi($trackingCode, Request $request)
    {
        $apiKey = $request->header('X-Api-Key') ?? $request->input('api_key');

        if (!$apiKey) {
            return response()->json(['message' => 'En-tête X-Api-Key manquant.'], 401);
        }

        $merchantKey = MerchantApiKey::where('api_key', $apiKey)->where('is_active', true)->first();

        if (!$merchantKey) {
            return response()->json(['message' => 'Clé API Marchand invalide.'], 401);
        }

        // Un marchand ne peut consulter que ses propres livraisons (code de suivi ou référence marchand)
        $delivery = Delivery::where('client_id', $merchantKey->user_id)
            ->where(function ($q) use ($trackingCode) {
                $q->where('tracking_code', $trackingCode)
                    ->orWhere('merchant_reference', $trackingCode);
            })
            ->with(['courier:id,name,phone', 'logs'])
            ->first();

        if (!$delivery) {
            return response()->json(['message' => 'Livraison introuvable.'], 404);
        }

        return response()->json([
            'success' => true,
            'data' => [
                'tracking_code' => $delivery->tracking_code,
                'merchant_reference' => $delivery->merchant_reference,
                'status' => $delivery->status,
                'delivery_fee' => $delivery->delivery_fee,
                'cod_amount' => $delivery->cod_amount,
                'cod_collected' => $delivery->cod_collected,
                'recipient_name' => $delivery->recipient_name,
                'recipient_phone' => $delivery->recipient_phone,
                'courier' => $delivery->courier ? [
                    'name' => $delivery->courier->name,
                    'phone' => $delivery->courier->phone,
                ] : null,
                'pod' => [
                    'photo_url' => $delivery->pod_photo_path ? asset('storage/' . $delivery->pod_photo_path) : null,
                    'signature_url' => $delivery->recipient_signature_path ? asset('storage/' . $delivery->recipient_signature_path) : null,
                ],
                'delivered_at' => $delivery->delivered_at ? $delivery->delivered_at->toIso8601String() : null,
                'logs' => $delivery->logs,
            ],
        ]);
    }
}
