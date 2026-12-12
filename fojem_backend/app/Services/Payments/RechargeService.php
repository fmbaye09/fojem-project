<?php

namespace App\Services\Payments;

use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletRecharge;
use App\Services\NotificationService;
use App\Services\WalletService;
use Illuminate\Support\Facades\DB;

/**
 * Recharge du crédit chauffeur payée en ligne : création, puis règlement à
 * la notification de l'intermédiaire. Bokkoo paie les frais : le chauffeur
 * reçoit le montant entier.
 */
class RechargeService
{
    public function __construct(
        private readonly WalletService $wallets,
        private readonly NotificationService $notifications,
    ) {
    }

    /** L'intermédiaire configuré, ou null si la recharge en ligne n'est pas encore branchée. */
    public function provider(): ?PaymentProvider
    {
        return match (config('services.payments.driver')) {
            'fake' => app()->environment('local', 'testing') ? new FakePaymentProvider : null,
            default => null,
        };
    }

    public function start(User $user, int $amount, PaymentProvider $provider): WalletRecharge
    {
        $wallet = Wallet::firstOrCreate(['user_id' => $user->id], ['balance' => 0, 'held_balance' => 0]);

        return WalletRecharge::create([
            'wallet_id' => $wallet->id,
            'user_id' => $user->id,
            'amount' => $amount,
            'provider' => $provider->name(),
            'status' => WalletRecharge::STATUS_PENDING,
        ]);
    }

    /** Applique une notification vérifiée ; rejouée, elle ne crédite pas deux fois. */
    public function settle(PaymentNotice $notice): ?WalletRecharge
    {
        $paid = false;
        $recharge = DB::transaction(function () use ($notice, &$paid) {
            $recharge = WalletRecharge::whereKey($notice->rechargeId)->lockForUpdate()->first();
            if ($recharge === null || $recharge->status !== WalletRecharge::STATUS_PENDING) {
                return $recharge;
            }

            if (! $notice->paid) {
                $recharge->update(['status' => WalletRecharge::STATUS_FAILED, 'provider_ref' => $notice->providerRef]);

                return $recharge;
            }

            $recharge->update([
                'status' => WalletRecharge::STATUS_PAID,
                'paid_at' => now(),
                'provider_ref' => $notice->providerRef,
            ]);
            $this->wallets->credit(
                $recharge->wallet,
                'recharge',
                (float) $recharge->amount,
                'wave',
                'recharge:'.$recharge->id,
                null,
                $notice->providerRef,
            );
            $paid = true;

            return $recharge;
        });

        if ($paid) {
            $this->wallets->alertIfLow($recharge->wallet);
            $this->notifications->system(
                $recharge->user,
                '💳 Crédit rechargé',
                '+'.number_format((float) $recharge->amount, 0, ',', "\u{00A0}").' FCFA ajoutés à votre crédit Bokkoo.',
                ['screen' => 'credit'],
            );
        }

        return $recharge;
    }
}
