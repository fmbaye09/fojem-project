<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Crédit prépayé des chauffeurs : FOJËM prélève sa commission sur un crédit
 * rechargé, puisque les passagers paient en espèces.
 *
 * - wallets.balance devient le crédit rechargé disponible (retirable) ;
 *   bonus_balance le bonus de bienvenue, held_balance les commissions
 *   réservées sur les passagers acceptés.
 * - bookings garde la commission de chaque réservation et sa part prise
 *   sur le bonus, pour la rendre à la bonne source.
 * - platform_settings : un réglage par défaut et des zones (cercle autour
 *   d'un centre), chacun avec taux, plancher et plafond.
 *
 * Les soldes existants venaient des prix de course, déjà payés en espèces
 * au chauffeur : ils sont remis à zéro, et chaque chauffeur déjà validé
 * reçoit le bonus de bienvenue pour ne pas être bloqué.
 */
return new class extends Migration
{
    private const TYPES = [
        'payment', 'payout', 'commission', 'refund', 'referral_bonus',
        'recharge', 'commission_hold', 'commission_release', 'bonus', 'bonus_expiry', 'adjustment',
    ];

    public function up(): void
    {
        Schema::table('wallets', function (Blueprint $table) {
            $table->decimal('bonus_balance', 12, 2)->default(0);
            $table->timestamp('bonus_expires_at')->nullable();
            $table->timestamp('bonus_reminded_at')->nullable();
            // Dernier seuil de crédit signalé (low | empty), pour ne prévenir qu'une fois.
            $table->string('credit_alert', 8)->nullable();
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->decimal('commission_amount', 12, 2)->nullable();
            $table->decimal('commission_from_bonus', 12, 2)->default(0);
            // held | captured | released
            $table->string('commission_status', 10)->nullable();
        });

        Schema::table('platform_settings', function (Blueprint $table) {
            $table->boolean('is_default')->default(false);
            $table->decimal('commission_min', 10, 2)->default(100);
            $table->decimal('commission_max', 10, 2)->default(1000);
            $table->decimal('center_lat', 10, 7)->nullable();
            $table->decimal('center_lng', 10, 7)->nullable();
            $table->decimal('radius_km', 8, 2)->nullable();
        });

        Schema::table('drivers', function (Blueprint $table) {
            $table->timestamp('welcome_bonus_at')->nullable();
            // Une seule fois par véhicule, même si la plaque change de compte.
            $table->string('welcome_bonus_plate', 20)->nullable()->index();
        });

        DB::statement('ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_type_check');
        $types = implode(', ', array_map(fn ($t) => "'$t'", self::TYPES));
        DB::statement("ALTER TABLE transactions ADD CONSTRAINT transactions_type_check CHECK (type::text = ANY (ARRAY[$types]::text[]))");
        Schema::table('transactions', function (Blueprint $table) {
            // credit | bonus | held : la part du portefeuille que la ligne fait bouger.
            $table->string('bucket', 8)->default('credit');
        });

        $this->seedDefaultSetting();
        $this->resetEarnings();
        $this->grantBonusToApprovedDrivers();
    }

    private function seedDefaultSetting(): void
    {
        if (DB::table('platform_settings')->where('is_default', true)->exists()) {
            return;
        }
        DB::table('platform_settings')->insert([
            'id' => (string) Str::uuid(),
            'zone_name' => 'Par défaut',
            'price_per_km' => 0,
            'commission_pct' => 15,
            'commission_min' => 100,
            'commission_max' => 1000,
            'is_default' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function resetEarnings(): void
    {
        foreach (DB::table('wallets')->where('balance', '!=', 0)->orWhere('held_balance', '!=', 0)->get() as $wallet) {
            DB::table('transactions')->insert([
                'id' => (string) Str::uuid(),
                'wallet_id' => $wallet->id,
                'type' => 'adjustment',
                'bucket' => 'credit',
                'amount' => abs((float) $wallet->balance),
                'payment_method' => 'wallet',
                'idempotency_key' => 'reset_earnings:'.$wallet->id,
                'status' => 'completed',
                'external_reference' => 'Gains en espèces retirés du portefeuille',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            DB::table('wallets')->where('id', $wallet->id)->update(['balance' => 0, 'held_balance' => 0]);
        }
    }

    private function grantBonusToApprovedDrivers(): void
    {
        $amount = (int) config('credit.welcome_bonus', 5000);
        $expires = now()->addMonths((int) config('credit.welcome_bonus_months', 1));

        $drivers = DB::table('drivers')
            ->where('verification_status', 'approved')
            ->whereNull('welcome_bonus_at')
            ->whereNull('deleted_at')
            ->get();

        foreach ($drivers as $driver) {
            $wallet = DB::table('wallets')->where('user_id', $driver->user_id)->first();
            if (! $wallet) {
                $walletId = (string) Str::uuid();
                DB::table('wallets')->insert([
                    'id' => $walletId,
                    'user_id' => $driver->user_id,
                    'balance' => 0,
                    'held_balance' => 0,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            } else {
                $walletId = $wallet->id;
            }

            DB::table('wallets')->where('id', $walletId)->update([
                'bonus_balance' => $amount,
                'bonus_expires_at' => $expires,
            ]);
            DB::table('transactions')->insert([
                'id' => (string) Str::uuid(),
                'wallet_id' => $walletId,
                'type' => 'bonus',
                'bucket' => 'bonus',
                'amount' => $amount,
                'payment_method' => 'wallet',
                'idempotency_key' => 'welcome_bonus:'.$driver->id,
                'status' => 'completed',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $plate = DB::table('vehicles')->where('driver_id', $driver->id)->value('plate_number');
            DB::table('drivers')->where('id', $driver->id)->update([
                'welcome_bonus_at' => now(),
                'welcome_bonus_plate' => $plate,
            ]);
        }
    }

    public function down(): void
    {
        Schema::table('transactions', fn (Blueprint $table) => $table->dropColumn('bucket'));
        Schema::table('drivers', fn (Blueprint $table) => $table->dropColumn(['welcome_bonus_at', 'welcome_bonus_plate']));
        DB::table('platform_settings')->where('is_default', true)->delete();
        Schema::table('platform_settings', fn (Blueprint $table) => $table->dropColumn([
            'is_default', 'commission_min', 'commission_max', 'center_lat', 'center_lng', 'radius_km',
        ]));
        Schema::table('bookings', fn (Blueprint $table) => $table->dropColumn([
            'commission_amount', 'commission_from_bonus', 'commission_status',
        ]));
        Schema::table('wallets', fn (Blueprint $table) => $table->dropColumn([
            'bonus_balance', 'bonus_expires_at', 'bonus_reminded_at', 'credit_alert',
        ]));
    }
};
