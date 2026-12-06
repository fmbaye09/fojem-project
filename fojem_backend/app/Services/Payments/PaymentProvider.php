<?php

namespace App\Services\Payments;

use App\Models\WalletRecharge;
use Illuminate\Http\Request;

/**
 * Intermédiaire de paiement qui encaisse les recharges des chauffeurs (Wave).
 * Choisi par PAYMENT_DRIVER (voir AppServiceProvider) : brancher PayTech ou
 * PayDunya ne touche que cette couche, pas les applis.
 */
interface PaymentProvider
{
    /** Nom court, utilisé dans l'URL de notification : /api/payments/{name}/callback. */
    public function name(): string;

    /** Page de paiement où envoyer le chauffeur pour cette recharge. */
    public function checkoutUrl(WalletRecharge $recharge): string;

    /** Notification du fournisseur, vérifiée ; null si elle n'est pas authentique. */
    public function parseCallback(Request $request): ?PaymentNotice;
}
