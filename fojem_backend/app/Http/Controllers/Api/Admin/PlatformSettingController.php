<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Settings\UpdatePlatformSettingRequest;
use App\Models\PlatformSetting;
use App\Services\AuditLogger;
use Illuminate\Http\Request;

/**
 * Commission Bokkoo : un réglage par défaut et des zones qui le remplacent
 * pour les trajets qui partent dans leur cercle (voir CommissionCalculator).
 */
class PlatformSettingController extends Controller
{
    private const FIELDS = [
        'zone_name', 'price_per_km', 'commission_pct', 'commission_min', 'commission_max',
        'center_lat', 'center_lng', 'radius_km',
    ];

    public function index()
    {
        return response()->json([
            'data' => PlatformSetting::orderByDesc('is_default')->orderBy('zone_name')->get(),
        ]);
    }

    public function store(UpdatePlatformSettingRequest $request)
    {
        $setting = PlatformSetting::create([
            'price_per_km' => 0,
            ...$request->only(self::FIELDS),
            'is_default' => false,
            'updated_by_admin_id' => $request->user()->id,
        ]);

        AuditLogger::logFromRequest($request, 'platform_setting.created', 'platform_setting', $setting->id, [], $setting->only(self::FIELDS));

        return response()->json(['platform_setting' => $setting], 201);
    }

    public function update(UpdatePlatformSettingRequest $request, PlatformSetting $platformSetting)
    {
        $old = $platformSetting->only(self::FIELDS);
        $fields = $request->only(self::FIELDS);
        // Le réglage par défaut s'applique partout : il n'a pas de zone.
        if ($platformSetting->is_default) {
            unset($fields['center_lat'], $fields['center_lng'], $fields['radius_km']);
        }

        $platformSetting->update([...$fields, 'updated_by_admin_id' => $request->user()->id]);

        AuditLogger::logFromRequest($request, 'platform_setting.updated', 'platform_setting', $platformSetting->id, $old, $platformSetting->fresh()->only(self::FIELDS));

        return response()->json(['platform_setting' => $platformSetting->fresh()]);
    }

    public function destroy(Request $request, PlatformSetting $platformSetting)
    {
        if ($platformSetting->is_default) {
            return response()->json(['message' => 'Le réglage par défaut ne peut pas être supprimé.'], 422);
        }

        $old = $platformSetting->only(self::FIELDS);
        $platformSetting->delete();
        AuditLogger::logFromRequest($request, 'platform_setting.deleted', 'platform_setting', $platformSetting->id, $old, []);

        return response()->json(['message' => 'Zone supprimée.']);
    }
}
