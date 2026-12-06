<?php

namespace App\Support;

use App\Models\PayoutRequest;
use App\Models\PlatformSetting;
use App\Models\Wallet;

/** Crédit d'un chauffeur tel que l'appli et le dashboard l'affichent. */
final class WalletSummary
{
    public static function of(Wallet $wallet): array
    {
        $bonus = $wallet->validBonus();
        $default = PlatformSetting::where('is_default', true)->first();

        return [
            // Crédit rechargé disponible : c'est aussi ce qui peut être retiré.
            'balance' => (float) $wallet->balance,
            'bonus' => $bonus,
            'bonus_expires_at' => $bonus > 0 ? $wallet->bonus_expires_at?->toIso8601String() : null,
            // Commissions réservées sur les passagers acceptés.
            'held' => (float) $wallet->held_balance,
            'available' => (float) $wallet->balance + $bonus,
            'withdrawable' => (float) $wallet->balance,
            'next_payout_at' => self::nextPayoutAt($wallet)?->toIso8601String(),
            'min_recharge' => (int) config('credit.min_recharge', 2000),
            'min_payout' => (int) config('credit.min_payout', 2000),
            'low_threshold' => (int) config('credit.low_threshold', 1000),
            'commission' => $default ? [
                'pct' => (float) $default->commission_pct,
                'min' => (float) $default->commission_min,
                'max' => (float) $default->commission_max,
            ] : null,
        ];
    }

    /** Un retrait par période : null si le chauffeur peut retirer maintenant. */
    public static function nextPayoutAt(Wallet $wallet): ?\Illuminate\Support\Carbon
    {
        $driverId = $wallet->user?->driver?->id;
        if ($driverId === null) {
            return null;
        }

        $last = PayoutRequest::where('driver_id', $driverId)
            ->where('status', '!=', 'rejected')
            ->latest()
            ->value('created_at');
        if ($last === null) {
            return null;
        }

        $next = \Illuminate\Support\Carbon::parse($last)->addDays((int) config('credit.payout_interval_days', 7));

        return $next->isFuture() ? $next : null;
    }
}
