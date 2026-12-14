<?php

namespace Tests\Feature;

use App\Models\AdminRole;
use App\Models\AdminUser;
use App\Models\Booking;
use App\Models\Driver;
use App\Models\PayoutRequest;
use App\Models\Transaction;
use App\Models\Trip;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\Wallet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminStatsTest extends TestCase
{
    use RefreshDatabase;

    private function makeAdmin(): AdminUser
    {
        $role = AdminRole::firstOrCreate(['name' => AdminRole::SUPPORT]);

        return AdminUser::create([
            'full_name' => 'Stats Admin',
            'email' => 'stats-admin@fojem.sn',
            'password_hash' => Hash::make('password123'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
    }

    private function makeDriverWithVehicleAndTrip(): array
    {
        $driverUser = User::factory()->create(['is_driver' => true]);
        Wallet::create(['user_id' => $driverUser->id]);
        $driver = Driver::create([
            'user_id' => $driverUser->id,
            'verification_status' => Driver::STATUS_APPROVED,
        ]);
        $vehicle = Vehicle::create([
            'driver_id' => $driver->id,
            'plate_number' => 'DK-'.uniqid(),
            'brand' => 'Toyota',
            'model' => 'Corolla',
            'color' => 'Grise',
            'seat_count' => 4,
        ]);
        $trip = new Trip([
            'driver_id' => $driver->id,
            'vehicle_id' => $vehicle->id,
            'departure_type' => 'now',
            'price_per_seat' => 2000,
            'seats_available' => 3,
            'status' => Trip::STATUS_OPEN,
        ]);
        $trip->setOriginPoint(14.6928, -17.4467);
        $trip->setDestinationPoint(14.7167, -17.4677);
        $trip->save();

        return [$driver, $trip];
    }

    public function test_transactions_breakdown_groups_completed_transactions_by_method_and_type(): void
    {
        $admin = $this->makeAdmin();
        Sanctum::actingAs($admin, ['admin'], 'admin');

        [$driver, $trip] = $this->makeDriverWithVehicleAndTrip();
        $passenger = User::factory()->create();
        $passengerWallet = Wallet::create(['user_id' => $passenger->id]);

        $booking = new Booking([
            'trip_id' => $trip->id,
            'passenger_id' => $passenger->id,
            'status' => 'confirmed',
            'departure_code' => '1234',
            'price_charged' => 2000,
        ]);
        $booking->setPickupPoint(14.6928, -17.4467);
        $booking->save();

        Transaction::create([
            'wallet_id' => $passengerWallet->id,
            'booking_id' => $booking->id,
            'type' => 'payment',
            'amount' => 2000,
            'payment_method' => 'wave',
            'idempotency_key' => 'test-'.uniqid(),
            'status' => 'completed',
        ]);

        $response = $this->getJson('/api/admin/stats/transactions-breakdown');

        $response->assertOk();
        $response->assertJsonPath('by_payment_method.wave.count', 1);
        $response->assertJsonPath('by_type.payment.count', 1);
    }

    public function test_new_accounts_timeseries_splits_passengers_and_drivers(): void
    {
        $admin = $this->makeAdmin();
        Sanctum::actingAs($admin, ['admin'], 'admin');

        User::factory()->create(['is_driver' => false]);
        User::factory()->create(['is_driver' => true]);

        $response = $this->getJson('/api/admin/stats/new-accounts-timeseries');

        $response->assertOk();
        $today = now()->toDateString();
        $response->assertJsonPath("new_passengers_per_day.$today", 1);
        $response->assertJsonPath("new_drivers_per_day.$today", 1);
    }

    public function test_revenue_timeseries_counts_only_commissions(): void
    {
        $admin = $this->makeAdmin();
        Sanctum::actingAs($admin, ['admin'], 'admin');

        [$driver] = $this->makeDriverWithVehicleAndTrip();
        $wallet = Wallet::where('user_id', $driver->user_id)->firstOrFail();

        foreach ([['commission', 375], ['recharge', 5000], ['commission_hold', 375], ['bonus', 5000]] as [$type, $amount]) {
            Transaction::create([
                'wallet_id' => $wallet->id,
                'type' => $type,
                'amount' => $amount,
                'payment_method' => 'wallet',
                'idempotency_key' => "test-$type-".uniqid(),
                'status' => 'completed',
            ]);
        }

        $response = $this->getJson('/api/admin/stats/timeseries');

        $response->assertOk();
        $today = now()->toDateString();
        $this->assertEquals(375.0, (float) $response->json("revenue_per_day.$today"));
    }

    public function test_overview_counts_pending_payouts_and_identities(): void
    {
        $admin = $this->makeAdmin();
        Sanctum::actingAs($admin, ['admin'], 'admin');

        [$driver] = $this->makeDriverWithVehicleAndTrip();
        PayoutRequest::create([
            'driver_id' => $driver->id,
            'amount' => 2000,
            'destination' => 'wave',
            'destination_ref' => '+221770000000',
            'status' => 'pending',
        ]);
        PayoutRequest::create([
            'driver_id' => $driver->id,
            'amount' => 3000,
            'destination' => 'wave',
            'destination_ref' => '+221770000000',
            'status' => 'processed',
        ]);
        User::factory()->create(['identity_status' => 'pending']);
        User::factory()->create(['identity_status' => 'approved']);

        $response = $this->getJson('/api/admin/overview');

        $response->assertOk();
        $response->assertJsonPath('payout_requests_pending', 1);
        $response->assertJsonPath('identities_pending', 1);
    }

    public function test_stats_endpoints_require_an_active_admin_token(): void
    {
        $response = $this->getJson('/api/admin/stats/transactions-breakdown');
        $response->assertUnauthorized();

        $response = $this->getJson('/api/admin/stats/new-accounts-timeseries');
        $response->assertUnauthorized();
    }
}
