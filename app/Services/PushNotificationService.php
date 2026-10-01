<?php

namespace App\Services;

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
     * Envoyer une notification Push à plusieurs livreurs en ligne
     */
    public function notifyOnlineCouriers(string $title, string $body, array $data = []): void
    {
        $tokens = User::where('role', 'courier')
            ->where('is_active', true)
            ->whereNotNull('expo_push_token')
            ->whereHas('courierProfile', function ($query) {
                $query->where('status', 'approved')->where('is_online', true);
            })
            ->pluck('expo_push_token')
            ->toArray();

        if (empty($tokens)) {
            return;
        }

        foreach ($tokens as $token) {
            $this->sendNotification($token, $title, $body, $data);
        }
    }

    /**
     * Envoi HTTP vers l'API Expo Push Notifications
     */
    private function sendNotification(string $expoToken, string $title, string $body, array $data = []): bool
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
