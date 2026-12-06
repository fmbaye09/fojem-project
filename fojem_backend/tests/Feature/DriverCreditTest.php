<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Driver;
use App\Models\Notification;
use App\Models\PlatformSetting;
use App\Models\Transaction;
use App\Models\Trip;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\Wallet;
use App\Services\CommissionCalculator;
use App\Services\TripLifecycleService;
use App\Services\WalletService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Crédit prépayé des chauffeurs : la commission (15 %, 100 à 1 000 FCFA par
 * place) est réservée à l'acceptation, prélevée si le passager voyage,
 * rendue sinon ; le bonus de bienvenue passe en premier.
 */
class DriverCreditTest extends TestCase
{
    use RefreshDatabase;

    protected bool $withCommission = true;

    private User $driverUser;
    private Driver $driver;

    protected function setUp(): void
    {
        parent::setUp();
        $this->driverUser = User::factory()->create(['is_driver' => true]);
        $this->driver = Driver::create(['user_id' => $this->driverUser->id, 'verification_status' => Driver::STATUS_APPROVED]);
    }

    private function fund(float $credit = 0, float $bonus = 0, string $bonusFor = '+1 month'): Wallet
    {
        return Wallet::updateOrCreate(['user_id' => $this->driverUser->id], [
            'balance' => $credit,
            'held_balance' => 0,
            'bonus_balance' => $bonus,
            'bonus_expires_at' => $bonus > 0 ? now()->modify($bonusFor) : null,
        ]);
    }

    private function wallet(): Wallet
    {
        return Wallet::where('user_id', $this->driverUser->id)->first();
    }

    /** Dakar Plateau → Ouakam, 2 000 FCFA la place : 300 FCFA de commission par place. */
    private function trip(int $seats = 4, ?string $scheduledAt = null): Trip
    {
        $vehicle = Vehicle::firstOrCreate(['driver_id' => $this->driver->id], [
            'plate_number' => 'DK-'.random_int(1000, 9999).'-CR',
            'brand' => 'Renault',
            'model' => 'Logan',
            'color' => 'Gris',
            'seat_count' => 4,
        ]);
        $trip = new Trip([
            'driver_id' => $this->driver->id,
            'vehicle_id' => $vehicle->id,
            'departure_type' => $scheduledAt ? 'scheduled' : 'now',
            'scheduled_at' => $scheduledAt,
            'price_per_seat' => 2000,
            'seats_available' => $seats,
            'status' => Trip::STATUS_OPEN,
        ]);
        $trip->setOriginPoint(14.6928, -17.4467);
        $trip->setDestinationPoint(14.7167, -17.4677);
        $trip->save();

        return $trip;
    }

    private function book(Trip $trip, int $seats = 1): string
    {
        Sanctum::actingAs(User::factory()->create());

        return $this->postJson('/api/bookings', ['trip_id' => $trip->id, 'seat_count' => $seats])
            ->assertCreated()
            ->json('booking.id');
    }

    private function accept(string $bookingId)
    {
        Sanctum::actingAs($this->driverUser);

        return $this->postJson("/api/bookings/{$bookingId}/accept");
    }

    public function test_the_commission_is_fifteen_percent_between_a_floor_and_a_cap(): void
    {
        $calculator = app(CommissionCalculator::class);
        $default = PlatformSetting::where('is_default', true)->first();

        $this->assertSame(300.0, $calculator->perSeat(2000, $default));
        $this->assertSame(375.0, $calculator->perSeat(2500, $default));
        $this->assertSame(100.0, $calculator->perSeat(600, $default));   // 90 → plancher
        $this->assertSame(1000.0, $calculator->perSeat(12000, $default)); // 1 800 → plafond
        $this->assertSame(225.0, $calculator->perSeat(1500, $default));
        $this->assertSame(50.0, $calculator->perSeat(50, $default));     // jamais plus que la place

        $default->update(['commission_pct' => 0]);
        $this->assertSame(0.0, $calculator->perSeat(2000, $default->fresh()));
    }

    public function test_a_zone_replaces_the_default_rate_for_trips_leaving_from_it(): void
    {
        $trip = $this->trip();
        PlatformSetting::create([
            'zone_name' => 'Dakar', 'price_per_km' => 0, 'commission_pct' => 10, 'commission_min' => 100, 'commission_max' => 800,
            'center_lat' => 14.69, 'center_lng' => -17.45, 'radius_km' => 20,
        ]);
        PlatformSetting::create([
            'zone_name' => 'Ziguinchor', 'price_per_km' => 0, 'commission_pct' => 5, 'commission_min' => 50, 'commission_max' => 500,
            'center_lat' => 12.56, 'center_lng' => -16.27, 'radius_km' => 30,
        ]);

        $setting = app(CommissionCalculator::class)->settingFor($trip);

        $this->assertSame('Dakar', $setting->zone_name);
        $this->assertSame(200.0, app(CommissionCalculator::class)->perSeat(2000, $setting));
    }

    public function test_accepting_reserves_the_commission_on_the_bonus_first(): void
    {
        $this->fund(credit: 1000, bonus: 200);
        $booking = $this->book($this->trip());

        $this->accept($booking)->assertOk()->assertJsonPath('booking.status', Booking::STATUS_CONFIRMED);

        $wallet = $this->wallet();
        $this->assertEquals(0, (float) $wallet->bonus_balance);
        $this->assertEquals(900, (float) $wallet->balance);
        $this->assertEquals(300, (float) $wallet->held_balance);
        $fresh = Booking::find($booking);
        $this->assertEquals(300, (float) $fresh->commission_amount);
        $this->assertEquals(200, (float) $fresh->commission_from_bonus);
        $this->assertSame('held', $fresh->commission_status);
    }

    public function test_the_commission_counts_every_seat(): void
    {
        $this->fund(credit: 5000);
        $booking = $this->book($this->trip(), seats: 3);

        $this->accept($booking)->assertOk();

        $this->assertEquals(900, (float) Booking::find($booking)->commission_amount);
        $this->assertEquals(4100, (float) $this->wallet()->balance);
    }

    public function test_a_driver_without_enough_credit_cannot_accept(): void
    {
        $this->fund(credit: 100, bonus: 100, bonusFor: '-1 day'); // bonus expiré
        $trip = $this->trip();
        $booking = $this->book($trip);

        $this->accept($booking)
            ->assertStatus(422)
            ->assertJsonPath('code', 'insufficient_credit')
            ->assertJsonPath('suggested_recharge', 2000);

        $this->assertSame(Booking::STATUS_PENDING_DRIVER, Booking::find($booking)->status);
        $this->assertSame(4, $trip->fresh()->seats_available);
        $this->assertEquals(100, (float) $this->wallet()->balance);
        $this->assertEquals(0, (float) $this->wallet()->held_balance);
    }

    public function test_the_driver_sees_what_he_keeps_on_each_request(): void
    {
        $this->fund(credit: 5000);
        $this->book($this->trip());

        Sanctum::actingAs($this->driverUser);
        $this->getJson('/api/bookings/received')
            ->assertOk()
            ->assertJsonPath('data.0.commission_estimate', 300)
            ->assertJsonPath('data.0.driver_keeps', 1700);
    }

    public function test_the_commission_is_taken_when_the_passenger_travelled(): void
    {
        $this->fund(credit: 1000);
        $trip = $this->trip();
        $booking = $this->book($trip);
        $this->accept($booking)->assertOk();

        Sanctum::actingAs($this->driverUser);
        $this->postJson("/api/trips/{$trip->id}/complete")->assertOk();

        $wallet = $this->wallet();
        $this->assertEquals(0, (float) $wallet->held_balance);
        $this->assertEquals(700, (float) $wallet->balance);
        $this->assertSame('captured', Booking::find($booking)->commission_status);
        $this->assertTrue(Transaction::where('type', 'commission')->where('booking_id', $booking)->where('amount', 300)->exists());
        // Plus aucun prix de course crédité : il a été payé en espèces.
        $this->assertFalse(Transaction::where('type', 'payment')->exists());
    }

    public function test_a_passenger_who_did_not_travel_costs_nothing(): void
    {
        $this->fund(credit: 1000);
        $trip = $this->trip();
        $booking = $this->book($trip);
        $this->accept($booking)->assertOk();

        Sanctum::actingAs($this->driverUser);
        $this->postJson("/api/trips/{$trip->id}/complete", ['not_boarded_booking_ids' => [$booking]])->assertOk();

        $this->assertSame(Booking::STATUS_MISSED, Booking::find($booking)->status);
        $this->assertSame('released', Booking::find($booking)->commission_status);
        $this->assertEquals(1000, (float) $this->wallet()->balance);
        $this->assertEquals(0, (float) $this->wallet()->held_balance);
    }

    public function test_the_commission_is_given_back_when_the_passenger_cancels(): void
    {
        $this->fund(credit: 600, bonus: 200);
        $booking = $this->book($this->trip());
        $this->accept($booking)->assertOk();

        Sanctum::actingAs(Booking::find($booking)->passenger);
        $this->postJson("/api/bookings/{$booking}/cancel")->assertOk();

        $wallet = $this->wallet();
        $this->assertEquals(600, (float) $wallet->balance);
        $this->assertEquals(200, (float) $wallet->bonus_balance);
        $this->assertEquals(0, (float) $wallet->held_balance);
        $this->assertSame('released', Booking::find($booking)->commission_status);
    }

    public function test_a_bonus_that_expired_meanwhile_is_not_given_back(): void
    {
        $this->fund(credit: 0, bonus: 300, bonusFor: '+1 hour');
        $booking = $this->book($this->trip());
        $this->accept($booking)->assertOk();

        $this->travel(2)->hours();
        Sanctum::actingAs(Booking::find($booking)->passenger);
        $this->postJson("/api/bookings/{$booking}/cancel")->assertOk();

        $wallet = $this->wallet();
        $this->assertEquals(0, (float) $wallet->bonus_balance);
        $this->assertEquals(0, (float) $wallet->balance);
        $this->assertEquals(0, (float) $wallet->held_balance);
        $this->assertTrue(Transaction::where('type', 'bonus_expiry')->where('booking_id', $booking)->exists());
    }

    public function test_a_cancelled_trip_gives_every_commission_back(): void
    {
        $this->fund(credit: 2000);
        $trip = $this->trip();
        $this->accept($this->book($trip))->assertOk();
        $this->accept($this->book($trip))->assertOk();
        $this->assertEquals(600, (float) $this->wallet()->held_balance);

        Sanctum::actingAs($this->driverUser);
        $this->postJson("/api/trips/{$trip->id}/cancel")->assertOk();

        $this->assertEquals(2000, (float) $this->wallet()->balance);
        $this->assertEquals(0, (float) $this->wallet()->held_balance);
    }

    public function test_a_trip_that_never_left_is_closed_and_its_commissions_given_back(): void
    {
        $this->fund(credit: 1000);
        $trip = $this->trip(scheduledAt: now()->addHour()->toIso8601String());
        $booking = $this->book($trip);
        $this->accept($booking)->assertOk();

        $this->travel(26)->hours();
        TripLifecycleService::sync();

        $this->assertSame(Trip::STATUS_CANCELLED, $trip->fresh()->status);
        $this->assertSame(Booking::STATUS_CANCELLED_DRIVER, Booking::find($booking)->status);
        $this->assertEquals(1000, (float) $this->wallet()->balance);
        $this->assertEquals(0, (float) $this->wallet()->held_balance);
    }

    public function test_the_welcome_bonus_is_given_once_per_driver_and_per_vehicle(): void
    {
        $wallets = app(WalletService::class);
        $this->trip(); // crée le véhicule
        $this->driver->update(['welcome_bonus_at' => null]);

        $this->assertTrue($wallets->grantWelcomeBonus($this->driver->fresh()));
        $this->assertFalse($wallets->grantWelcomeBonus($this->driver->fresh()));
        $wallet = $this->wallet();
        $this->assertEquals(5000, (float) $wallet->bonus_balance);
        $this->assertTrue($wallet->bonus_expires_at->between(now()->addMonth()->subMinute(), now()->addMonth()->addMinute()));
        $this->assertTrue(Notification::where('user_id', $this->driverUser->id)->where('title', '🎁 Bonus de bienvenue')->exists());

        // Même véhicule sur un autre compte : pas de second bonus.
        $plate = $this->driver->fresh()->welcome_bonus_plate;
        $other = User::factory()->create(['is_driver' => true]);
        $otherDriver = Driver::create([
            'user_id' => $other->id,
            'verification_status' => Driver::STATUS_APPROVED,
            'pending_vehicle_plate_number' => $plate,
        ]);
        $this->assertFalse($wallets->grantWelcomeBonus($otherDriver));
    }

    public function test_bonuses_are_reminded_then_expire(): void
    {
        $this->fund(bonus: 3000, bonusFor: '+2 days');
        $wallets = app(WalletService::class);

        $this->assertSame(1, $wallets->remindExpiringBonuses());
        $this->assertSame(0, $wallets->remindExpiringBonuses());
        $this->assertTrue(Notification::where('user_id', $this->driverUser->id)->where('title', '⏳ Votre bonus expire bientôt')->exists());

        $this->travel(3)->days();
        $this->assertSame(1, $wallets->expireBonuses());

        $this->assertEquals(0, (float) $this->wallet()->bonus_balance);
        $this->assertTrue(Transaction::where('type', 'bonus_expiry')->where('amount', 3000)->exists());
    }

    public function test_the_driver_is_warned_once_when_credit_runs_low_then_out(): void
    {
        $this->fund(credit: 1300);
        $trip = $this->trip();

        $this->accept($this->book($trip))->assertOk(); // reste 1 000
        $this->accept($this->book($trip))->assertOk(); // reste 700 : bas
        $this->accept($this->book($trip))->assertOk(); // reste 400 : toujours bas
        $this->assertSame(1, Notification::where('user_id', $this->driverUser->id)->where('title', '💳 Crédit bientôt épuisé')->count());

        $this->accept($this->book($trip))->assertOk(); // reste 100 : encore une commission possible
        $this->fund(credit: 50);
        app(WalletService::class)->alertIfLow($this->wallet());
        $this->assertSame(1, Notification::where('user_id', $this->driverUser->id)->where('title', '💳 Crédit épuisé')->count());
    }

    public function test_the_wallet_api_tells_what_the_driver_can_spend_and_withdraw(): void
    {
        $this->fund(credit: 3000, bonus: 5000);
        $this->accept($this->book($this->trip()))->assertOk();

        Sanctum::actingAs($this->driverUser);
        $this->getJson('/api/wallet')
            ->assertOk()
            ->assertJsonPath('credit.balance', 3000)
            ->assertJsonPath('credit.bonus', 4700)
            ->assertJsonPath('credit.held', 300)
            ->assertJsonPath('credit.available', 7700)
            ->assertJsonPath('credit.withdrawable', 3000)
            ->assertJsonPath('credit.min_recharge', 2000)
            ->assertJsonPath('credit.commission.pct', 15);
    }
}
