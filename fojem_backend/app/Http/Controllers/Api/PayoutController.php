<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PayoutRequest;
use App\Models\Wallet;
use App\Services\WalletService;
use App\Support\SenegalPhone;
use App\Support\WalletSummary;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Retrait du crédit rechargé par le chauffeur, vers son compte Wave : un
 * par semaine, au moins 2 000 FCFA. Le bonus et les commissions réservées
 * ne se retirent pas. Le montant quitte le crédit dès la demande et revient
 * si l'équipe la refuse.
 */
class PayoutController extends Controller
{
    public function index(Request $request)
    {
        $driver = $request->user()->driver;
        abort_unless($driver !== null, 403, 'Profil chauffeur requis.');

        return response()->json([
            'data' => PayoutRequest::where('driver_id', $driver->id)->latest()->limit(20)->get()
                ->map(fn (PayoutRequest $p) => $p->only(['id', 'amount', 'destination', 'status', 'created_at', 'updated_at'])),
        ]);
    }

    public function store(Request $request, WalletService $wallets)
    {
        $driver = $request->user()->driver;
        abort_unless($driver !== null, 403, 'Profil chauffeur requis.');
        $min = (int) config('credit.min_payout', 2000);
        $data = $request->validate([
            'amount' => ['required', 'integer', "min:{$min}"],
            'phone_number' => ['required', 'string', 'max:20'],
        ], [
            'amount.min' => "Le retrait minimum est de {$min} FCFA.",
        ]);
        $phone = SenegalPhone::normalize($data['phone_number']) ?? throw ValidationException::withMessages([
            'phone_number' => ['Entrez le numéro Wave qui recevra l’argent : 9 chiffres, commençant par 7.'],
        ]);

        $payout = DB::transaction(function () use ($request, $driver, $data, $phone, $wallets) {
            $wallet = Wallet::where('user_id', $request->user()->id)->lockForUpdate()->first();
            if ($wallet === null || (float) $wallet->balance < $data['amount']) {
                throw ValidationException::withMessages([
                    'amount' => ['Vous pouvez retirer au plus '.number_format((float) ($wallet?->balance ?? 0), 0, ',', "\u{00A0}").' FCFA : le bonus et les commissions réservées ne se retirent pas.'],
                ]);
            }
            if ($next = WalletSummary::nextPayoutAt($wallet)) {
                throw ValidationException::withMessages([
                    'amount' => ['Un retrait par semaine : le prochain sera possible le '.$next->format('d/m/Y à H:i').'.'],
                ]);
            }

            $payout = PayoutRequest::create([
                'driver_id' => $driver->id,
                'amount' => $data['amount'],
                'destination' => 'wave',
                'destination_ref' => $phone,
                'status' => 'pending',
            ]);
            $wallets->debit($wallet, 'payout', (float) $data['amount'], 'wave', 'payout_request:'.$payout->id);

            return $payout;
        });

        return response()->json([
            'payout' => $payout->only(['id', 'amount', 'destination', 'status', 'created_at']),
            'credit' => WalletSummary::of(Wallet::where('user_id', $request->user()->id)->first()),
        ], 201);
    }
}
