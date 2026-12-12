<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WalletRecharge;
use App\Services\Payments\RechargeService;
use Illuminate\Http\Request;

/** Recharge du crédit chauffeur par Wave, via l'intermédiaire de paiement. */
class RechargeController extends Controller
{
    public function __construct(private readonly RechargeService $recharges)
    {
    }

    public function store(Request $request)
    {
        abort_unless($request->user()->driver()->exists(), 403, 'Profil chauffeur requis.');
        $min = (int) config('credit.min_recharge', 2000);
        $data = $request->validate([
            'amount' => ['required', 'integer', "min:{$min}", 'max:500000'],
        ], [
            'amount.min' => "La recharge minimum est de {$min} FCFA.",
        ]);

        $provider = $this->recharges->provider();
        if ($provider === null) {
            return response()->json([
                'message' => 'La recharge dans l’appli arrive bientôt. En attendant, envoyez votre recharge par Wave à Bokkoo : votre crédit sera ajouté par notre équipe.',
                'code' => 'recharge_unavailable',
            ], 503);
        }

        $recharge = $this->recharges->start($request->user(), (int) $data['amount'], $provider);

        return response()->json([
            'recharge' => $recharge,
            'checkout_url' => $provider->checkoutUrl($recharge),
        ], 201);
    }

    /** L'appli vérifie le paiement au retour de la page de paiement. */
    public function show(Request $request, WalletRecharge $recharge)
    {
        abort_unless($recharge->user_id === $request->user()->id, 404);

        return response()->json(['recharge' => $recharge]);
    }

    /** Notification de l'intermédiaire (publique, vérifiée par signature). */
    public function callback(Request $request, string $provider)
    {
        $current = $this->recharges->provider();
        abort_unless($current !== null && $current->name() === $provider, 404);

        $notice = $current->parseCallback($request);
        abort_if($notice === null, 403, 'Notification non authentique.');

        $recharge = $this->recharges->settle($notice);
        abort_if($recharge === null, 404);

        return response()->json(['status' => $recharge->status]);
    }
}
