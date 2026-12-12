<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\PlatformSetting;
use App\Models\Trip;
use Illuminate\Support\Collection;

/**
 * Commission Bokkoo sur chaque place : un pourcentage du prix de la place,
 * arrondi (25 FCFA), ramené entre un plancher et un plafond. Le réglage est
 * celui de la plus petite zone qui contient le départ du trajet, sinon le
 * réglage par défaut. Un taux de 0 % désactive la commission.
 */
class CommissionCalculator
{
    private ?Collection $settings = null;

    public function settingFor(Trip $trip): ?PlatformSetting
    {
        $settings = $this->settings ??= PlatformSetting::all();
        $origin = $trip->ensureStops()->stops->first();

        if ($origin !== null) {
            $zone = $settings
                ->filter(fn (PlatformSetting $s) => ! $s->is_default
                    && $s->center_lat !== null && $s->center_lng !== null && $s->radius_km > 0
                    && Trip::haversineMeters($origin->lat, $origin->lng, $s->center_lat, $s->center_lng) <= $s->radius_km * 1000)
                ->sortBy('radius_km')
                ->first();
            if ($zone !== null) {
                return $zone;
            }
        }

        return $settings->firstWhere('is_default', true);
    }

    /** Commission sur une place vendue à ce prix. */
    public function perSeat(float $seatPrice, ?PlatformSetting $setting): float
    {
        if ($setting === null || (float) $setting->commission_pct <= 0 || $seatPrice <= 0) {
            return 0.0;
        }

        $step = max(1, (int) config('credit.rounding', 25));
        $rounded = round($seatPrice * (float) $setting->commission_pct / 100 / $step) * $step;
        $amount = max((float) $setting->commission_min, min((float) $setting->commission_max, $rounded));

        // Jamais plus que la place elle-même.
        return min($amount, $seatPrice);
    }

    /** Commission d'une réservation : par place, sur la portion du passager. */
    public function forBooking(Booking $booking, ?PlatformSetting $setting = null): float
    {
        $seats = max(1, (int) $booking->seat_count);
        $setting ??= $this->settingFor($booking->trip);

        return $seats * $this->perSeat((float) $booking->price_charged / $seats, $setting);
    }

    /** La plus petite commission possible sur ce trajet (une place). */
    public function minimumFor(Trip $trip): float
    {
        $setting = $this->settingFor($trip);

        return $setting === null || (float) $setting->commission_pct <= 0 ? 0.0 : (float) $setting->commission_min;
    }
}
