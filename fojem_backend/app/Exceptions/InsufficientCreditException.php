<?php

namespace App\Exceptions;

use RuntimeException;

/** Le crédit du chauffeur ne couvre pas la commission d'une réservation. */
class InsufficientCreditException extends RuntimeException
{
    public function __construct(public readonly float $required, public readonly float $missing)
    {
        parent::__construct('Crédit insuffisant.');
    }

    /** Montant conseillé : ce qui manque, au moins la recharge minimum. */
    public function suggestedRecharge(): int
    {
        return (int) max(ceil($this->missing), (int) config('credit.min_recharge', 2000));
    }
}
