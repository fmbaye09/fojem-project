<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class PlatformSetting extends Model
{
    use HasUuids, SoftDeletes;

    protected $fillable = [
        'zone_name', 'price_per_km', 'commission_pct', 'updated_by_admin_id',
        'is_default', 'commission_min', 'commission_max', 'center_lat', 'center_lng', 'radius_km',
    ];

    protected function casts(): array
    {
        return [
            'price_per_km' => 'decimal:2',
            'commission_pct' => 'decimal:2',
            'commission_min' => 'decimal:2',
            'commission_max' => 'decimal:2',
            'center_lat' => 'float',
            'center_lng' => 'float',
            'radius_km' => 'float',
            'is_default' => 'boolean',
        ];
    }

    public function updatedByAdmin(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'updated_by_admin_id');
    }
}
