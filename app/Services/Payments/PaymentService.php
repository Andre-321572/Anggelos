<?php

namespace App\Services\Payments;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\Payment;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

/**
 * Encaissement des frais de livraison à l'arrivée : espèces (déclarées par le
 * livreur) ou Mobile Money (Mixx by Yas, Moov Money) via PayGate Global.
 *
 * Un paiement Mobile Money n'est jamais marqué payé sur la seule foi d'une
 * notification : son état est toujours revérifié auprès de PayGate.
 */
class PaymentService
{
    public const METHODS = [
        'cash' => 'Espèces',
        'mixx' => 'Mixx by Yas',
        'moov' => 'Moov Money (Flooz)',
    ];

    public const MOBILE_MONEY = ['mixx', 'moov'];

    public function __construct(private readonly PayGateClient $gateway)
    {
    }

    /**
     * Moyens de paiement proposés dans l'application.
     */
    public function availableMethods(): array
    {
        return collect(self::METHODS)
            ->map(fn (string $label, string $code) => [
                'code' => $code,
                'label' => $label,
                'available' => $this->isAvailable($code),
            ])
            ->values()
            ->all();
    }

    public function isAvailable(string $method): bool
    {
        if ($method === 'cash') {
            return true;
        }

        return in_array($method, self::MOBILE_MONEY, true) && $this->gateway->isConfigured();
    }

    /**
     * Ramène un numéro togolais au format attendu par PayGate (8 chiffres).
     */
    public static function normalizeTogoPhone(string $phone): ?string
    {
        $digits = preg_replace('/\D+/', '', $phone);

        if (str_starts_with($digits, '00228')) {
            $digits = substr($digits, 5);
        } elseif (strlen($digits) === 11 && str_starts_with($digits, '228')) {
            $digits = substr($digits, 3);
        }

        return preg_match('/^\d{8}$/', $digits) ? $digits : null;
    }

    /**
     * Le livreur déclare avoir reçu les frais en espèces. Il détient alors cet
     * argent pour le compte de la plateforme (ajouté à ses espèces détenues).
     */
    public function confirmCash(Delivery $delivery): void
    {
        $this->syncPendingPayments($delivery);
        $delivery->refresh();

        if ($delivery->payment_status === 'paid') {
            throw new PaymentException('Les frais de cette livraison sont déjà réglés.', 409);
        }

        if ($delivery->payments()->where('status', 'pending')->exists()) {
            throw new PaymentException('Une demande Mobile Money est en cours. Attendez sa validation ou son expiration avant d\'encaisser en espèces.', 409);
        }

        DB::transaction(function () use ($delivery) {
            $updated = Delivery::whereKey($delivery->id)
                ->where('payment_status', '!=', 'paid')
                ->update([
                    'payment_method' => 'cash',
                    'payment_status' => 'paid',
                    'paid_at' => now(),
                ]);

            if ($updated === 0) {
                throw new PaymentException('Les frais de cette livraison sont déjà réglés.', 409);
            }

            CourierProfile::where('user_id', $delivery->courier_id)
                ->increment('cash_on_hand', $delivery->delivery_fee);
        });
    }

    /**
     * Envoie une demande de paiement Mobile Money sur le téléphone du payeur.
     */
    public function requestMobileMoney(Delivery $delivery, string $method, string $phone): Payment
    {
        if (!$this->isAvailable($method)) {
            throw new PaymentException('Le paiement Mobile Money n\'est pas encore activé. Encaissez en espèces.', 422);
        }

        $this->syncPendingPayments($delivery);
        $delivery->refresh();

        if ($delivery->payment_status === 'paid') {
            throw new PaymentException('Les frais de cette livraison sont déjà réglés.', 409);
        }

        if ($delivery->payments()->where('status', 'pending')->exists()) {
            throw new PaymentException('Une demande de paiement attend déjà la validation du payeur sur son téléphone.', 409);
        }

        $payment = $delivery->payments()->create([
            'provider' => 'paygate',
            'method' => $method,
            'phone_number' => $phone,
            'amount' => (int) round($delivery->delivery_fee),
            'identifier' => 'ANG-' . $delivery->id . '-' . Str::upper(Str::random(8)),
            'status' => 'pending',
        ]);

        try {
            $response = $this->gateway->requestPayment(
                $method,
                $phone,
                $payment->amount,
                $payment->identifier,
                "Livraison Anggelos {$delivery->tracking_code}"
            );
        } catch (Throwable $e) {
            Log::error('PayGate : échec de la demande de paiement', ['payment_id' => $payment->id, 'error' => $e->getMessage()]);
            $payment->update(['status' => 'failed']);

            throw new PaymentException('Le service de paiement est indisponible. Réessayez ou encaissez en espèces.', 502);
        }

        $payment->provider_response = $response;

        if ((int) ($response['status'] ?? -1) !== PayGateClient::REQUEST_ACCEPTED) {
            $payment->status = 'failed';
            $payment->save();

            throw new PaymentException('La demande de paiement a été refusée. Vérifiez le numéro et l\'opérateur, puis réessayez.', 422);
        }

        $payment->tx_reference = isset($response['tx_reference']) ? (string) $response['tx_reference'] : null;
        $payment->save();

        Delivery::whereKey($delivery->id)
            ->where('payment_status', '!=', 'paid')
            ->update(['payment_method' => $method, 'payment_status' => 'pending']);

        return $payment;
    }

    /**
     * Met à jour toutes les demandes Mobile Money en attente d'une livraison.
     */
    public function syncPendingPayments(Delivery $delivery): void
    {
        $delivery->payments()
            ->where('status', 'pending')
            ->get()
            ->each(fn (Payment $payment) => $this->sync($payment));
    }

    /**
     * Interroge PayGate et applique l'état réel de la transaction.
     */
    public function sync(Payment $payment): Payment
    {
        if ($payment->status !== 'pending' || !$this->gateway->isConfigured()) {
            return $payment;
        }

        try {
            $response = $this->gateway->checkStatus($payment->identifier);
        } catch (Throwable $e) {
            Log::warning('PayGate : vérification de statut impossible', ['payment_id' => $payment->id, 'error' => $e->getMessage()]);

            return $payment;
        }

        match ((int) ($response['status'] ?? PayGateClient::STATUS_PENDING)) {
            PayGateClient::STATUS_PAID => $this->markPaid($payment, $response),
            PayGateClient::STATUS_EXPIRED => $this->markClosed($payment, 'expired', $response),
            PayGateClient::STATUS_CANCELLED => $this->markClosed($payment, 'cancelled', $response),
            default => null,
        };

        return $payment->refresh();
    }

    /**
     * Notification de PayGate : on retrouve la transaction puis on revérifie son état.
     */
    public function handleCallback(array $data): bool
    {
        $payment = null;

        if (!empty($data['identifier'])) {
            $payment = Payment::where('identifier', (string) $data['identifier'])->first();
        }

        if (!$payment && !empty($data['tx_reference'])) {
            $payment = Payment::where('tx_reference', (string) $data['tx_reference'])->first();
        }

        if (!$payment) {
            Log::warning('PayGate : notification pour une transaction inconnue', ['data' => $data]);

            return false;
        }

        $this->sync($payment);

        return true;
    }

    private function markPaid(Payment $payment, array $response): void
    {
        if (isset($response['amount']) && (int) $response['amount'] < $payment->amount) {
            Log::critical('PayGate : montant payé inférieur au montant demandé', [
                'payment_id' => $payment->id,
                'expected' => $payment->amount,
                'received' => $response['amount'],
            ]);

            return;
        }

        DB::transaction(function () use ($payment, $response) {
            $updated = Payment::whereKey($payment->id)
                ->where('status', 'pending')
                ->update([
                    'status' => 'paid',
                    'tx_reference' => isset($response['tx_reference']) ? (string) $response['tx_reference'] : $payment->tx_reference,
                    'payment_reference' => $response['payment_reference'] ?? null,
                    'provider_response' => json_encode($response),
                    'paid_at' => now(),
                ]);

            if ($updated === 0) {
                return;
            }

            Delivery::whereKey($payment->delivery_id)->update([
                'payment_method' => $payment->method,
                'payment_status' => 'paid',
                'paid_at' => now(),
            ]);
        });
    }

    private function markClosed(Payment $payment, string $status, array $response): void
    {
        DB::transaction(function () use ($payment, $status, $response) {
            $updated = Payment::whereKey($payment->id)
                ->where('status', 'pending')
                ->update(['status' => $status, 'provider_response' => json_encode($response)]);

            if ($updated === 0) {
                return;
            }

            $stillPending = Payment::where('delivery_id', $payment->delivery_id)
                ->where('status', 'pending')
                ->exists();

            if (!$stillPending) {
                Delivery::whereKey($payment->delivery_id)
                    ->where('payment_status', 'pending')
                    ->update(['payment_status' => 'unpaid']);
            }
        });
    }
}
