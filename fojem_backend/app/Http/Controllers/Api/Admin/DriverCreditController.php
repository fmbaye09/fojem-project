<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Wallet;
use App\Services\AuditLogger;
use App\Services\NotificationService;
use App\Services\WalletService;
use App\Support\WalletSummary;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Crédit d'un chauffeur vu du dashboard, et recharge manuelle : le
 * chauffeur paie Bokkoo par Wave hors de l'appli, un admin crédite son compte.
 */
class DriverCreditController extends Controller
{
    public function show(User $user)
    {
        abort_unless($user->driver()->exists(), 404, 'Ce compte n’est pas un chauffeur.');
        $wallet = Wallet::firstOrCreate(['user_id' => $user->id], ['balance' => 0, 'held_balance' => 0]);

        return response()->json([
            'credit' => WalletSummary::of($wallet),
            'transactions' => $wallet->transactions()->latest()->limit(50)->get(),
        ]);
    }

    public function credit(Request $request, User $user, WalletService $wallets, NotificationService $notifications)
    {
        abort_unless($user->driver()->exists(), 404, 'Ce compte n’est pas un chauffeur.');
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:1', 'max:1000000'],
            // Référence du paiement Wave reçu, pour retrouver la recharge.
            'reference' => ['nullable', 'string', 'max:150'],
        ]);

        $wallet = Wallet::firstOrCreate(['user_id' => $user->id], ['balance' => 0, 'held_balance' => 0]);
        $transaction = $wallets->credit(
            $wallet,
            'recharge',
            (float) $data['amount'],
            'wave',
            'manual_recharge:'.Str::uuid(),
            null,
            $data['reference'] ?? 'Recharge manuelle',
        );
        $wallets->alertIfLow($wallet);

        AuditLogger::logFromRequest($request, 'driver_credit.recharged', 'wallet', $wallet->id, [], [
            'amount' => (float) $data['amount'],
            'reference' => $data['reference'] ?? null,
        ]);

        $notifications->system(
            $user,
            '💳 Crédit rechargé',
            '+'.number_format((float) $data['amount'], 0, ',', "\u{00A0}").' FCFA ajoutés à votre crédit Bokkoo.',
            ['screen' => 'credit'],
        );

        return response()->json([
            'credit' => WalletSummary::of($wallet->fresh()),
            'transaction' => $transaction,
        ], 201);
    }
}
