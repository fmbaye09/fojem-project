<?php

namespace App\Http\Controllers;

use App\Models\WalletRecharge;
use App\Services\Payments\FakePaymentProvider;
use App\Services\Payments\PaymentNotice;
use App\Services\Payments\RechargeService;
use Illuminate\Http\Request;

/**
 * Page de paiement simulée (développement seulement) : remplace la page
 * Wave de l'intermédiaire pour tester la recharge de bout en bout.
 */
class FakeCheckoutController extends Controller
{
    public function show(Request $request, WalletRecharge $recharge)
    {
        $this->guard($request, $recharge);

        return response($this->page($recharge, null));
    }

    public function pay(Request $request, WalletRecharge $recharge, RechargeService $recharges)
    {
        $this->guard($request, $recharge);
        $paid = $request->input('status') === 'paid';
        $recharges->settle(new PaymentNotice($recharge->id, $paid, 'TEST-'.substr($recharge->id, 0, 8)));

        return response($this->page($recharge->fresh(), $paid));
    }

    private function guard(Request $request, WalletRecharge $recharge): void
    {
        abort_unless(app()->environment('local', 'testing') && config('services.payments.driver') === 'fake', 404);
        abort_unless(hash_equals(FakePaymentProvider::sign($recharge->id), (string) $request->query('sig', $request->input('sig'))), 403);
    }

    private function page(WalletRecharge $recharge, ?bool $paid): string
    {
        $amount = number_format((float) $recharge->amount, 0, ',', "\u{00A0}");
        $sig = FakePaymentProvider::sign($recharge->id);
        $action = e(url("/paiement-test/{$recharge->id}"));
        $body = $paid === null
            ? "<p>Recharge de <b>{$amount} FCFA</b> du crédit Bokkoo.</p>
               <form method=\"post\" action=\"{$action}\"><input type=\"hidden\" name=\"sig\" value=\"{$sig}\">
               <button name=\"status\" value=\"paid\">Payer avec Wave (simulé)</button>
               <button name=\"status\" value=\"failed\" class=\"secondary\">Annuler</button></form>"
            : ($paid
                ? "<p>Paiement de <b>{$amount} FCFA</b> réussi.</p><p>Retournez dans Bokkoo Pro.</p>"
                : '<p>Paiement annulé.</p><p>Retournez dans Bokkoo Pro.</p>');

        return <<<HTML
<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Paiement test</title><style>
body{font-family:system-ui,sans-serif;background:#f3f5f7;color:#072945;margin:0;padding:24px}
main{max-width:420px;margin:40px auto;background:#fff;border:1px solid #e3e8ed;border-radius:16px;padding:24px}
h1{font-size:20px;margin:0 0 8px}p{font-size:16px;line-height:1.5}
button{display:block;width:100%;min-height:52px;margin-top:12px;border:0;border-radius:12px;font-size:16px;font-weight:700;background:#1dc8f2;color:#072945}
button.secondary{background:#f0f2f5}small{color:#52606d}
</style></head><body><main><h1>Wave · paiement test</h1>{$body}<small>Page de développement : aucun argent n'est débité.</small></main></body></html>
HTML;
    }
}
