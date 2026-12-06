<?php

namespace App\Services\Payments;

/** Résultat d'un paiement, tel que l'intermédiaire le notifie. */
final class PaymentNotice
{
    public function __construct(
        public readonly string $rechargeId,
        public readonly bool $paid,
        public readonly ?string $providerRef = null,
    ) {
    }
}
