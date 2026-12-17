<?php

namespace App\Services;

use App\Models\Delivery;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class PushNotificationService
{
    /**
     * Envoyer une notification Push Expo à un utilisateur spécifique.
     *
     * @param User $user
     * @param string $title
     * @param string $body
     * @param array $data
     * @return bool
     */
    public function sendToUser(User $user, string $title, string $body, array $data = []): bool
    {
        if (!$user->expo_push_token) {
            return false;
        }

        return $this->sendNotification($user->expo_push_token, $title, $body, $data);
    }

    /**
     * Prévenir les livreurs en ligne, du bon véhicule, proches du point de ramassage
     */
    public function notifyNearbyCouriers(Delivery $delivery, string $title, string $body, array $data = []): void
    {
        $tokens = app(DispatchService::class)->nearbyCourierPushTokens($delivery);

        // L'API Expo accepte jusqu'à 100 destinataires par message
        foreach (array_chunk($tokens, 100) as $chunk) {
            $this->sendNotification($chunk, $title, $body, $data);
        }
    }

    /**
     * Envoi HTTP vers l'API Expo Push Notifications
     *
     * @param string|string[] $expoToken
     */
    private function sendNotification(string|array $expoToken, string $title, string $body, array $data = []): bool
    {
        try {
            $response = Http::post('https://exp.host/--/api/v2/push/send', [
                'to' => $expoToken,
                'sound' => 'default',
                'title' => $title,
                'body' => $body,
                'data' => $data,
                'priority' => 'high',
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
