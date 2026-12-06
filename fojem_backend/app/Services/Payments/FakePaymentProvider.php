<?php

namespace App\Services\Payments;

use App\Models\WalletRecharge;
use Illuminate\Http\Request;

/**
 * Développement : une page locale simule le paiement Wave (payer ou
 * annuler), puis notifie le serveur comme le ferait un intermédiaire, avec
 * une signature HMAC. Jamais utilisé hors APP_ENV=local ou testing.
 */
class FakePaymentProvider implements PaymentProvider
{
    public function name(): string
    {
        return 'fake';
    }

    public function checkoutUrl(WalletRecharge $recharge): string
    {
        return url("/paiement-test/{$recharge->id}?sig=".self::sign($recharge->id));
    }

    public function parseCallback(Request $request): ?PaymentNotice
    {
        $id = (string) $request->input('recharge_id');
        $status = (string) $request->input('status');
        if ($id === '' || ! hash_equals(self::sign($id), (string) $request->input('sig'))) {
            return null;
        }

        return new PaymentNotice($id, $status === 'paid', 'TEST-'.substr($id, 0, 8));
    }

    public static function sign(string $rechargeId): string
    {
        return hash_hmac('sha256', 'fake-payment:'.$rechargeId, (string) config('app.key'));
    }
}
