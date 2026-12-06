<?php

namespace App\Services;

use App\Exceptions\InsufficientCreditException;
use App\Models\Booking;
use App\Models\Driver;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Seul point d'écriture dans les portefeuilles. Chaque mouvement est une
 * transaction de base de données qui verrouille le portefeuille, ajuste ses
 * soldes et ajoute une ligne au grand livre `transactions` (jamais modifié),
 * avec une clé d'idempotence : rejouer une opération ne la compte pas deux fois.
 *
 * Crédit prépayé des chauffeurs (les passagers les paient en espèces) :
 * - hold() réserve la commission d'un passager accepté, sur le bonus
 *   d'abord, puis sur le crédit rechargé ;
 * - capture() la prélève quand le passager a voyagé ;
 * - release() la rend à sa source s'il n'a pas voyagé (annulation,
 *   absence, manqué, trajet annulé). Une part de bonus expiré entre-temps
 *   est perdue.
 */
class WalletService
{
    public function __construct(
        private readonly CommissionCalculator $commissions,
        private readonly NotificationService $notifications,
    ) {
    }

    /**
     * @param  'payment'|'payout'|'commission'|'refund'|'referral_bonus'|'recharge'|'adjustment'  $type
     * @param  'cash'|'wave'|'orange_money'|'free_money'|'card'|'wallet'  $paymentMethod
     */
    public function credit(
        Wallet $wallet,
        string $type,
        float $amount,
        string $paymentMethod,
        string $idempotencyKey,
        ?string $bookingId = null,
        ?string $externalReference = null,
    ): Transaction {
        return $this->applyDelta($wallet, $type, abs($amount), $paymentMethod, $idempotencyKey, $bookingId, $externalReference);
    }

    public function debit(
        Wallet $wallet,
        string $type,
        float $amount,
        string $paymentMethod,
        string $idempotencyKey,
        ?string $bookingId = null,
        ?string $externalReference = null,
    ): Transaction {
        return $this->applyDelta($wallet, $type, -abs($amount), $paymentMethod, $idempotencyKey, $bookingId, $externalReference);
    }

    /**
     * Réserve la commission d'une réservation qui devient confirmée.
     * À appeler dans la transaction qui la confirme : une erreur annule tout.
     *
     * @throws InsufficientCreditException
     */
    public function hold(Booking $booking): void
    {
        if ($booking->commission_status !== null) {
            return;
        }

        $amount = $this->commissions->forBooking($booking);
        if ($amount <= 0) {
            $booking->forceFill(['commission_amount' => 0, 'commission_from_bonus' => 0])->save();

            return;
        }

        $userId = $booking->trip->driverProfile?->user_id;

        DB::transaction(function () use ($booking, $amount, $userId) {
            $wallet = $userId ? Wallet::where('user_id', $userId)->lockForUpdate()->first() : null;
            if ($wallet === null) {
                throw new InsufficientCreditException($amount, $amount);
            }
            $this->expireBonusOf($wallet);

            $bonus = $wallet->validBonus();
            $credit = (float) $wallet->balance;
            if ($bonus + $credit < $amount) {
                throw new InsufficientCreditException($amount, $amount - $bonus - $credit);
            }

            $fromBonus = min($bonus, $amount);
            $wallet->bonus_balance = $this->sub($wallet->bonus_balance, $fromBonus);
            $wallet->balance = $this->sub($wallet->balance, $amount - $fromBonus);
            $wallet->held_balance = $this->add($wallet->held_balance, $amount);
            $wallet->save();

            $this->record($wallet, Transaction::TYPE_COMMISSION_HOLD, Transaction::BUCKET_HELD, $amount, 'commission_hold:'.$booking->id, $booking->id);

            $booking->forceFill([
                'commission_amount' => $amount,
                'commission_from_bonus' => $fromBonus,
                'commission_status' => 'held',
            ])->save();
        });
    }

    /** Prélève la commission réservée : le passager a voyagé. */
    public function capture(Booking $booking): void
    {
        if ($booking->commission_status !== 'held') {
            return;
        }

        DB::transaction(function () use ($booking) {
            $wallet = $this->lockedWalletOf($booking);
            $amount = (float) $booking->commission_amount;

            if ($wallet !== null) {
                $wallet->held_balance = $this->sub($wallet->held_balance, $amount);
                $wallet->save();
                $this->record($wallet, Transaction::TYPE_COMMISSION, Transaction::BUCKET_HELD, $amount, 'commission:'.$booking->id, $booking->id);
            }

            $booking->forceFill(['commission_status' => 'captured'])->save();
        });
    }

    /** Rend la commission réservée : le passager n'a pas voyagé. */
    public function release(Booking $booking): void
    {
        if ($booking->commission_status !== 'held') {
            return;
        }

        DB::transaction(function () use ($booking) {
            $wallet = $this->lockedWalletOf($booking);
            $amount = (float) $booking->commission_amount;
            $fromBonus = (float) $booking->commission_from_bonus;

            if ($wallet !== null) {
                $bonusStillValid = $wallet->bonus_expires_at !== null && $wallet->bonus_expires_at->isFuture();
                $wallet->held_balance = $this->sub($wallet->held_balance, $amount);
                $wallet->balance = $this->add($wallet->balance, $amount - $fromBonus);
                if ($bonusStillValid) {
                    $wallet->bonus_balance = $this->add($wallet->bonus_balance, $fromBonus);
                }
                $wallet->save();

                $this->record($wallet, Transaction::TYPE_COMMISSION_RELEASE, Transaction::BUCKET_HELD, $amount, 'commission_release:'.$booking->id, $booking->id);
                if (! $bonusStillValid && $fromBonus > 0) {
                    $this->record($wallet, Transaction::TYPE_BONUS_EXPIRY, Transaction::BUCKET_BONUS, $fromBonus, 'bonus_expiry_release:'.$booking->id, $booking->id);
                }
            }

            $booking->forceFill(['commission_status' => 'released'])->save();
        });
    }

    /**
     * Bonus de bienvenue, à la validation du dossier : une seule fois par
     * chauffeur et par véhicule. Renvoie false s'il a déjà été versé.
     */
    public function grantWelcomeBonus(Driver $driver): bool
    {
        if ($driver->welcome_bonus_at !== null || $driver->user === null) {
            return false;
        }

        $plate = $driver->vehicles()->value('plate_number') ?? $driver->pending_vehicle_plate_number;
        if ($plate && Driver::where('welcome_bonus_plate', $plate)->whereKeyNot($driver->id)->exists()) {
            return false;
        }

        $amount = (float) config('credit.welcome_bonus', 5000);
        $expires = now()->addMonths((int) config('credit.welcome_bonus_months', 1));

        DB::transaction(function () use ($driver, $plate, $amount, $expires) {
            Wallet::firstOrCreate(['user_id' => $driver->user_id], ['balance' => 0, 'held_balance' => 0]);
            $wallet = Wallet::where('user_id', $driver->user_id)->lockForUpdate()->first();

            $wallet->forceFill([
                'bonus_balance' => $amount,
                'bonus_expires_at' => $expires,
                'bonus_reminded_at' => null,
                'credit_alert' => null,
            ])->save();
            $this->record($wallet, Transaction::TYPE_BONUS, Transaction::BUCKET_BONUS, $amount, 'welcome_bonus:'.$driver->id);

            $driver->forceFill(['welcome_bonus_at' => now(), 'welcome_bonus_plate' => $plate])->save();
        });

        $this->notifications->system(
            $driver->user,
            '🎁 Bonus de bienvenue',
            $this->fcfa($amount).' FCFA offerts pour payer vos commissions jusqu’au '.$expires->format('d/m/Y').'. Ils sont utilisés en premier.',
            ['screen' => 'credit'],
        );

        return true;
    }

    /** Bonus arrivés à expiration : remis à zéro. Renvoie le nombre de portefeuilles. */
    public function expireBonuses(): int
    {
        $ids = Wallet::where('bonus_balance', '>', 0)->where('bonus_expires_at', '<=', now())->pluck('id');

        foreach ($ids as $id) {
            DB::transaction(function () use ($id) {
                $wallet = Wallet::whereKey($id)->lockForUpdate()->first();
                if ($wallet !== null) {
                    $this->expireBonusOf($wallet);
                }
            });
            $this->alertIfLow(Wallet::find($id));
        }

        return $ids->count();
    }

    /** Prévient quelques jours avant la fin d'un bonus encore utilisé. */
    public function remindExpiringBonuses(): int
    {
        $wallets = Wallet::where('bonus_balance', '>', 0)
            ->whereNull('bonus_reminded_at')
            ->whereBetween('bonus_expires_at', [now(), now()->addDays((int) config('credit.bonus_reminder_days', 3))])
            ->with('user')
            ->get();

        foreach ($wallets as $wallet) {
            $wallet->forceFill(['bonus_reminded_at' => now()])->save();
            if ($wallet->user) {
                $this->notifications->system(
                    $wallet->user,
                    '⏳ Votre bonus expire bientôt',
                    'Il vous reste '.$this->fcfa((float) $wallet->bonus_balance).' FCFA de bonus, utilisables jusqu’au '.$wallet->bonus_expires_at->format('d/m/Y').'.',
                    ['screen' => 'credit'],
                );
            }
        }

        return $wallets->count();
    }

    /**
     * Prévient le chauffeur une fois quand son crédit devient bas, puis une
     * fois quand il ne couvre plus aucune commission.
     */
    public function alertIfLow(?Wallet $wallet): void
    {
        if ($wallet === null) {
            return;
        }
        $wallet->refresh();
        $spendable = $wallet->spendable();
        $level = match (true) {
            $spendable < $this->smallestCommission() => 'empty',
            $spendable < (float) config('credit.low_threshold', 1000) => 'low',
            default => null,
        };

        $previous = $wallet->credit_alert;
        if ($level === $previous) {
            return;
        }
        $wallet->forceFill(['credit_alert' => $level])->save();

        $worse = $level === 'empty' || ($level === 'low' && $previous === null);
        if (! $worse || $wallet->user === null) {
            return;
        }

        try {
            $this->notifications->system(
                $wallet->user,
                $level === 'empty' ? '💳 Crédit épuisé' : '💳 Crédit bientôt épuisé',
                $level === 'empty'
                    ? 'Rechargez votre crédit pour accepter de nouveaux passagers.'
                    : 'Il vous reste '.$this->fcfa($spendable).' FCFA de crédit. Rechargez pour continuer à accepter des passagers.',
                ['screen' => 'credit'],
            );
        } catch (\Throwable $e) {
            Log::warning('Alerte de crédit non envoyée : '.$e->getMessage());
        }
    }

    public function walletOfDriverFor(Booking $booking): ?Wallet
    {
        $userId = $booking->trip?->driverProfile?->user_id;

        return $userId ? Wallet::where('user_id', $userId)->first() : null;
    }

    private function smallestCommission(): float
    {
        $default = \App\Models\PlatformSetting::where('is_default', true)->first();

        return $default && (float) $default->commission_pct > 0 ? (float) $default->commission_min : 0.0;
    }

    /** À appeler sous verrou. */
    private function expireBonusOf(Wallet $wallet): void
    {
        if ((float) $wallet->bonus_balance <= 0 || $wallet->bonus_expires_at === null || $wallet->bonus_expires_at->isFuture()) {
            return;
        }
        $amount = (float) $wallet->bonus_balance;
        $wallet->bonus_balance = 0;
        $wallet->save();
        $this->record($wallet, Transaction::TYPE_BONUS_EXPIRY, Transaction::BUCKET_BONUS, $amount, 'bonus_expiry:'.$wallet->id.':'.$wallet->bonus_expires_at->timestamp);
    }

    private function lockedWalletOf(Booking $booking): ?Wallet
    {
        $userId = $booking->trip?->driverProfile?->user_id;

        return $userId ? Wallet::where('user_id', $userId)->lockForUpdate()->first() : null;
    }

    private function record(Wallet $wallet, string $type, string $bucket, float $amount, string $key, ?string $bookingId = null): Transaction
    {
        return Transaction::firstOrCreate(['idempotency_key' => $key], [
            'wallet_id' => $wallet->id,
            'booking_id' => $bookingId,
            'type' => $type,
            'bucket' => $bucket,
            'amount' => $this->money($amount),
            'payment_method' => 'wallet',
            'status' => Transaction::STATUS_COMPLETED,
        ]);
    }

    private function applyDelta(
        Wallet $wallet,
        string $type,
        float $signedAmount,
        string $paymentMethod,
        string $idempotencyKey,
        ?string $bookingId,
        ?string $externalReference,
    ): Transaction {
        return DB::transaction(function () use ($wallet, $type, $signedAmount, $paymentMethod, $idempotencyKey, $bookingId, $externalReference) {
            $existing = Transaction::where('idempotency_key', $idempotencyKey)->first();
            if ($existing) {
                return $existing;
            }

            $locked = Wallet::where('id', $wallet->id)->lockForUpdate()->firstOrFail();
            $locked->balance = bcadd((string) $locked->balance, (string) $signedAmount, 2);
            $locked->save();

            return Transaction::create([
                'wallet_id' => $wallet->id,
                'booking_id' => $bookingId,
                'type' => $type,
                'bucket' => Transaction::BUCKET_CREDIT,
                'amount' => abs($signedAmount),
                'payment_method' => $paymentMethod,
                'idempotency_key' => $idempotencyKey,
                'status' => Transaction::STATUS_COMPLETED,
                'external_reference' => $externalReference,
            ]);
        });
    }

    private function money(float $amount): string
    {
        return number_format($amount, 2, '.', '');
    }

    private function add($a, float $b): string
    {
        return bcadd((string) $a, $this->money($b), 2);
    }

    private function sub($a, float $b): string
    {
        return bcsub((string) $a, $this->money($b), 2);
    }

    private function fcfa(float $amount): string
    {
        return number_format($amount, 0, ',', "\u{00A0}");
    }
}
