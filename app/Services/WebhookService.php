<?php

namespace App\Services;

use App\Models\Delivery;
use App\Models\MerchantApiKey;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class WebhookService
{
    /**
     * Dispatcher une notification webhook vers le serveur marchand
     */
    public static function dispatch(Delivery $delivery, string $event = 'delivery.updated'): bool
    {
        $webhookUrl = $delivery->webhook_url;
        $secret = 'whsec_default_anggelos_secret';

        // Recherche de la clé API marchande associée si existante
        $merchantKey = MerchantApiKey::where('user_id', $delivery->client_id)
            ->where('is_active', true)
            ->first();

        if ($merchantKey && $merchantKey->webhook_url) {
            $webhookUrl = $webhookUrl ?? $merchantKey->webhook_url;
            $secret = $merchantKey->webhook_secret ?? $secret;
        }

        if (empty($webhookUrl)) {
            return false;
        }

        $payload = [
            'event' => $event,
            'timestamp' => now()->toIso8601String(),
            'data' => [
                'id' => $delivery->id,
                'tracking_code' => $delivery->tracking_code,
                'merchant_reference' => $delivery->merchant_reference,
                'status' => $delivery->status,
                'delivery_fee' => (float) $delivery->delivery_fee,
                'cod_amount' => (float) $delivery->cod_amount,
                'cod_collected' => (bool) $delivery->cod_collected,
                'pickup_address' => $delivery->pickup_address,
                'dropoff_address' => $delivery->dropoff_address,
                'recipient_name' => $delivery->recipient_name,
                'recipient_phone' => $delivery->recipient_phone,
                'delivered_at' => $delivery->delivered_at ? $delivery->delivered_at->toIso8601String() : null,
                'pod' => [
                    'photo_url' => $delivery->pod_photo_path ? asset('storage/' . $delivery->pod_photo_path) : null,
                    'signature_url' => $delivery->recipient_signature_path ? asset('storage/' . $delivery->recipient_signature_path) : null,
                ],
            ],
        ];

        $signature = hash_hmac('sha256', json_encode($payload), $secret);

        try {
            Http::timeout(5)
                ->withHeaders([
                    'Content-Type' => 'application/json',
                    'X-Anggelos-Signature' => $signature,
                    'User-Agent' => 'Anggelos-Webhook-Engine/1.0',
                ])
                ->post($webhookUrl, $payload);

            Log::info("Webhook expédié avec succès pour la livraison {$delivery->tracking_code} vers {$webhookUrl}");
            return true;
        } catch (\Exception $e) {
            Log::warning("Échec de l'envoi du webhook vers {$webhookUrl} pour la livraison {$delivery->tracking_code}: " . $e->getMessage());
            return false;
        }
    }
}
