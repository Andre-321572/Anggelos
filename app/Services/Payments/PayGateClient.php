<?php

namespace App\Services\Payments;

use Illuminate\Support\Facades\Http;

/**
 * Client HTTP de PayGate Global (Mobile Money au Togo).
 *
 * Vérifié sur la page publique de PayGate (décembre 2026) : POST /api/v1/pay
 * avec auth_token, phone_number (8 chiffres), amount (entier FCFA), identifier
 * et network ("FLOOZ"...), réponse { tx_reference, status: 0 }.
 *
 * À CONFIRMER dans la documentation du tableau de bord marchand (non publique) :
 * le code réseau de Mixx by Yas (TMONEY par défaut, réglable dans .env),
 * l'URL et les codes de statut de la vérification (/api/v2/status), et les
 * champs de la notification de paiement. Tout ce qui est propre à PayGate est
 * concentré dans cette classe.
 */
class PayGateClient
{
    /** Réponse de /api/v1/pay : demande enregistrée, le payeur doit valider sur son téléphone. */
    public const REQUEST_ACCEPTED = 0;

    /** Statuts renvoyés par la vérification de transaction. */
    public const STATUS_PAID = 0;
    public const STATUS_PENDING = 2;
    public const STATUS_EXPIRED = 4;
    public const STATUS_CANCELLED = 6;

    public function isConfigured(): bool
    {
        return filled(config('services.paygate.auth_token'));
    }

    public function networkFor(string $method): string
    {
        return (string) config("services.paygate.networks.{$method}");
    }

    /**
     * Envoie la demande de paiement sur le téléphone du payeur.
     */
    public function requestPayment(string $method, string $phone, int $amount, string $identifier, string $description): array
    {
        return $this->post('/api/v1/pay', [
            'phone_number' => $phone,
            'amount' => $amount,
            'description' => $description,
            'identifier' => $identifier,
            'network' => $this->networkFor($method),
        ]);
    }

    /**
     * Interroge PayGate sur l'état réel d'une transaction (source de vérité).
     */
    public function checkStatus(string $identifier): array
    {
        return $this->post('/api/v2/status', [
            'identifier' => $identifier,
        ]);
    }

    private function post(string $path, array $payload): array
    {
        $url = rtrim((string) config('services.paygate.base_url'), '/') . $path;

        return Http::timeout(15)
            ->acceptJson()
            ->asJson()
            ->post($url, ['auth_token' => config('services.paygate.auth_token')] + $payload)
            ->throw()
            ->json() ?? [];
    }
}
