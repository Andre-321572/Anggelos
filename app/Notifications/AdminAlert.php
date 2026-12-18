<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification as Notifier;

/**
 * Alerte affichée dans l'administration (cloche, compteur, bandeau à l'écran).
 * kind : client | courier
 */
class AdminAlert extends Notification
{
    public function __construct(
        public string $kind,
        public string $title,
        public string $message,
        public string $url,
        public string $icon = 'fa-bell',
    ) {
    }

    public static function newClient(User $client): self
    {
        return new self(
            'client',
            'Nouveau client inscrit',
            trim($client->name . ' · ' . $client->phone, ' ·'),
            route('admin.clients.show', $client->id, false),
            'fa-user-plus',
        );
    }

    public static function newCourier(User $courier): self
    {
        return new self(
            'courier',
            'Nouveau livreur à valider',
            trim($courier->name . ' · ' . $courier->phone, ' ·'),
            $courier->courierProfile
                ? route('admin.couriers.show', $courier->courierProfile->id, false)
                : route('admin.couriers', ['status' => 'pending'], false),
            'fa-id-card',
        );
    }

    /**
     * Prévient tous les administrateurs. Une erreur ici ne doit jamais bloquer
     * l'inscription : elle est seulement journalisée.
     */
    public static function toAdmins(self $alert): void
    {
        try {
            $admins = User::where('role', 'admin')->get();
            if ($admins->isNotEmpty()) {
                Notifier::send($admins, $alert);
            }
        } catch (\Throwable $e) {
            Log::warning('Alerte administrateur non enregistrée', ['error' => $e->getMessage()]);
        }
    }

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toArray(object $notifiable): array
    {
        return [
            'kind' => $this->kind,
            'title' => $this->title,
            'message' => $this->message,
            'url' => $this->url,
            'icon' => $this->icon,
        ];
    }
}
