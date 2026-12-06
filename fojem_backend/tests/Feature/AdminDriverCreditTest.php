<?php

namespace Tests\Feature;

use App\Models\AdminPermission;
use App\Models\AdminRole;
use App\Models\AdminUser;
use App\Models\AuditLog;
use App\Models\Driver;
use App\Models\Notification;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Dashboard : recharge manuelle du crédit d'un chauffeur et zones de commission. */
class AdminDriverCreditTest extends TestCase
{
    use RefreshDatabase;

    protected bool $withCommission = true;

    private function admin(array $permissions): AdminUser
    {
        $role = AdminRole::create(['name' => 'role_'.uniqid()]);
        foreach ($permissions as [$resource, $action]) {
            AdminPermission::create(['role_id' => $role->id, 'resource' => $resource, 'action' => $action]);
        }

        return AdminUser::create([
            'full_name' => 'Admin',
            'email' => uniqid().'@fojem.sn',
            'password_hash' => Hash::make('password123'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
    }

    private function driverUser(): User
    {
        $user = User::factory()->create(['is_driver' => true]);
        Driver::create(['user_id' => $user->id, 'verification_status' => Driver::STATUS_APPROVED]);

        return $user;
    }

    public function test_finance_credits_a_driver_who_paid_by_wave(): void
    {
        Sanctum::actingAs($this->admin([['payout_requests', 'edit'], ['transactions', 'view']]), ['admin'], 'admin');
        $driver = $this->driverUser();

        $this->postJson("/api/admin/drivers/{$driver->id}/credit", ['amount' => 5000, 'reference' => 'WAVE-123'])
            ->assertCreated()
            ->assertJsonPath('credit.balance', 5000)
            ->assertJsonPath('transaction.type', 'recharge');

        $this->assertEquals(5000, (float) Wallet::where('user_id', $driver->id)->value('balance'));
        $this->assertTrue(AuditLog::where('action', 'driver_credit.recharged')->exists());
        $this->assertTrue(Notification::where('user_id', $driver->id)->where('title', '💳 Crédit rechargé')->exists());

        $this->getJson("/api/admin/drivers/{$driver->id}/credit")
            ->assertOk()
            ->assertJsonPath('credit.available', 5000)
            ->assertJsonPath('transactions.0.external_reference', 'WAVE-123');
    }

    public function test_crediting_needs_the_finance_permission_and_a_driver(): void
    {
        Sanctum::actingAs($this->admin([['transactions', 'view']]), ['admin'], 'admin');
        $this->postJson('/api/admin/drivers/'.$this->driverUser()->id.'/credit', ['amount' => 5000])->assertForbidden();

        Sanctum::actingAs($this->admin([['payout_requests', 'edit']]), ['admin'], 'admin');
        $this->postJson('/api/admin/drivers/'.User::factory()->create()->id.'/credit', ['amount' => 5000])->assertNotFound();
    }

    public function test_zones_can_be_added_changed_and_removed_but_not_the_default(): void
    {
        Sanctum::actingAs($this->admin([['platform_settings', 'view'], ['platform_settings', 'edit']]), ['admin'], 'admin');

        $zone = $this->postJson('/api/admin/platform-settings', [
            'zone_name' => 'Thiès', 'commission_pct' => 12, 'commission_min' => 100, 'commission_max' => 800,
            'center_lat' => 14.79, 'center_lng' => -16.93, 'radius_km' => 25,
        ])->assertCreated()->json('platform_setting');

        $this->patchJson("/api/admin/platform-settings/{$zone['id']}", ['commission_pct' => 10])
            ->assertOk()->assertJsonPath('platform_setting.commission_pct', '10.00');

        $default = PlatformSetting::where('is_default', true)->first();
        $this->patchJson("/api/admin/platform-settings/{$default->id}", ['commission_pct' => 12, 'radius_km' => 10])
            ->assertOk()
            ->assertJsonPath('platform_setting.commission_pct', '12.00')
            ->assertJsonPath('platform_setting.radius_km', null);
        $this->deleteJson("/api/admin/platform-settings/{$default->id}")->assertStatus(422);

        $this->deleteJson("/api/admin/platform-settings/{$zone['id']}")->assertOk();
        $this->getJson('/api/admin/platform-settings')->assertOk()->assertJsonCount(1, 'data');

        $this->postJson('/api/admin/platform-settings', [
            'zone_name' => 'Mauvaise', 'commission_pct' => 10, 'commission_min' => 500, 'commission_max' => 100,
            'center_lat' => 14.79, 'center_lng' => -16.93, 'radius_km' => 25,
        ])->assertStatus(422)->assertJsonValidationErrors('commission_max');
    }
}
