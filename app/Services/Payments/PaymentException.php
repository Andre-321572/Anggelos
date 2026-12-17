<?php

namespace App\Services\Payments;

use RuntimeException;

/**
 * Erreur métier de paiement, avec le code HTTP à renvoyer à l'application.
 */
class PaymentException extends RuntimeException
{
    public function __construct(string $message, public readonly int $status = 422)
    {
        parent::__construct($message);
    }
}
