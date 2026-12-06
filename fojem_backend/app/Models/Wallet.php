<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Crédit prépayé d'un chauffeur (voir WalletService, seul point d'écriture) :
 * - balance : crédit rechargé disponible, retirable ;
 * - bonus_balance : bonus de bienvenue, non retirable, jusqu'à bonus_expires_at ;
 * - held_balance : commissions réservées sur les passagers acceptés.
 */
class Wallet extends Model
{
    use HasUuids, SoftDeletes;

    protected $fillable = ['user_id', 'balance', 'held_balance', 'bonus_balance', 'bonus_expires_at'];

    protected $hidden = ['bonus_reminded_at', 'credit_alert'];

    protected function casts(): array
    {
        return [
            'balance' => 'decimal:2',
            'held_balance' => 'decimal:2',
            'bonus_balance' => 'decimal:2',
            'bonus_expires_at' => 'datetime',
            'bonus_reminded_at' => 'datetime',
        ];
    }

    /** Bonus encore utilisable (0 une fois expiré). */
    public function validBonus(): float
    {
        if ($this->bonus_expires_at === null || $this->bonus_expires_at->isPast()) {
            return 0.0;
        }

        return (float) $this->bonus_balance;
    }

    /** Ce que le chauffeur peut encore engager en commissions. */
    public function spendable(): float
    {
        return (float) $this->balance + $this->validBonus();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class);
    }
}
