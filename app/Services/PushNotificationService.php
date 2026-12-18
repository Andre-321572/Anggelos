<?php

namespace App\Services;

use App\Models\Delivery;
use App\Models\User;
use App\Support\Vehicles;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class PushNotificationService
{
    /** Canaux Android déclarés par l'application mobile. */
    public const CHANNEL_NEW_ORDERS = 'courses';
    public const CHANNEL_DEFAULT = 'default';

    /**
     * Envoyer une notification Push Expo à un utilisateur spécifique.
     *
     * @param User $user
     * @param string $title
     * @param string $body
     * @param array $data
     * @return bool
     */
    public function sendToUser(User $user, string $title, string $body, array $data = [], string $channelId = self::CHANNEL_DEFAULT): bool
    {
        if (!$user->expo_push_token) {
            return false;
        }

        return $this->sendNotification($user->expo_push_token, $title, $body, $data, $channelId);
    }

    /**
     * Prévenir les livreurs qui peuvent prendre la course : en ligne, libres, du bon
     * véhicule, proches du ramassage (déménageurs : toute la ville). Canal Android
     * « courses » : sonnerie et vibration, même téléphone verrouillé.
     */
    public function notifyNearbyCouriers(Delivery $delivery, string $title, string $body, array $data = []): void
    {
        $tokens = app(DispatchService::class)->nearbyCourierPushTokens($delivery);

        // L'API Expo accepte jusqu'à 100 destinataires par message
        foreach (array_chunk($tokens, 100) as $chunk) {
            $this->sendNotification($chunk, $title, $body, $data + ['type' => 'new_order'], self::CHANNEL_NEW_ORDERS);
        }
    }

    /**
     * Alerte de nouvelle course, avec le type demandé (« Nouveau déménagement »…).
     */
    public function notifyNewDelivery(Delivery $delivery): void
    {
        $isMove = $delivery->vehicle_type === Vehicles::TRUCK;
        $title = $isMove ? 'Nouveau déménagement' : 'Nouvelle course · ' . Vehicles::label($delivery->vehicle_type);
        $fee = number_format((float) $delivery->delivery_fee, 0, ',', ' ');

        $this->notifyNearbyCouriers(
            $delivery,
            $title,
            "{$delivery->pickup_address} → {$delivery->dropoff_address} · {$fee} FCFA",
            ['delivery_id' => $delivery->id]
        );
    }

    /**
     * Envoi HTTP vers l'API Expo Push Notifications
     *
     * @param string|string[] $expoToken
     */
    private function sendNotification(string|array $expoToken, string $title, string $body, array $data = [], string $channelId = self::CHANNEL_DEFAULT): bool
    {
        try {
            $response = Http::post('https://exp.host/--/api/v2/push/send', [
                'to' => $expoToken,
                'sound' => 'default',
                'title' => $title,
                'body' => $body,
                'data' => $data,
                'priority' => 'high',
                // Canaux créés par l'application (mobile/src/services/notifications.js)
                'channelId' => $channelId,
            ]);

            if ($response->successful()) {
                return true;
            }

            Log::warning('Expo Push notification failed', ['response' => $response->body()]);
            return false;
        } catch (\Exception $e) {
            Log::error('Error sending push notification', ['error' => $e->getMessage()]);
            return false;
        }
    }
}
