<?php

namespace Tests\Feature;

use App\Models\AdminPermission;
use App\Models\AdminRole;
use App\Models\AdminUser;
use App\Models\Driver;
use App\Models\PayoutRequest;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletRecharge;
use App\Services\Payments\FakePaymentProvider;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Recharge du crédit par Wave (intermédiaire simulé ici) et retrait du
 * crédit rechargé : un par semaine, au moins 2 000 FCFA.
 */
class RechargeAndPayoutTest extends TestCase
{
    use RefreshDatabase;

    private User $driverUser;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.payments.driver' => 'fake']);
        $this->driverUser = User::factory()->create(['is_driver' => true]);
        Driver::create(['user_id' => $this->driverUser->id, 'verification_status' => Driver::STATUS_APPROVED]);
    }

    private function wallet(): Wallet
    {
        return Wallet::where('user_id', $this->driverUser->id)->first();
    }

    private function startRecharge(int $amount = 5000): array
    {
        Sanctum::actingAs($this->driverUser);

        return $this->postJson('/api/wallet/recharges', ['amount' => $amount])->assertCreated()->json();
    }

    private function notify(string $rechargeId, string $status, ?string $sig = null)
    {
        return $this->postJson('/api/payments/fake/callback', [
            'recharge_id' => $rechargeId,
            'status' => $status,
            'sig' => $sig ?? FakePaymentProvider::sign($rechargeId),
        ]);
    }

    public function test_a_paid_recharge_credits_the_full_amount_once(): void
    {
        $started = $this->startRecharge(5000);
        $this->assertStringContainsString('/paiement-test/', $started['checkout_url']);
        $this->assertSame(WalletRecharge::STATUS_PENDING, $started['recharge']['status']);

        $this->notify($started['recharge']['id'], 'paid')->assertOk()->assertJsonPath('status', 'paid');
        $this->notify($started['recharge']['id'], 'paid')->assertOk();

        $this->assertEquals(5000, (float) $this->wallet()->balance);
        $this->assertSame(1, Transaction::where('type', 'recharge')->count());

        Sanctum::actingAs($this->driverUser);
        $this->getJson('/api/wallet/recharges/'.$started['recharge']['id'])->assertOk()->assertJsonPath('recharge.status', 'paid');
    }

    public function test_a_cancelled_payment_credits_nothing(): void
    {
        $started = $this->startRecharge();

        $this->notify($started['recharge']['id'], 'failed')->assertOk()->assertJsonPath('status', 'failed');

        $this->assertEquals(0, (float) $this->wallet()->balance);
    }

    public function test_a_forged_notification_is_refused(): void
    {
        $started = $this->startRecharge();

        $this->notify($started['recharge']['id'], 'paid', 'fausse-signature')->assertForbidden();
        $this->postJson('/api/payments/paytech/callback', ['recharge_id' => $started['recharge']['id']])->assertNotFound();

        $this->assertEquals(0, (float) $this->wallet()->balance);
    }

    public function test_the_fake_checkout_page_pays_the_recharge(): void
    {
        $started = $this->startRecharge(3000);
        $id = $started['recharge']['id'];
        $sig = FakePaymentProvider::sign($id);

        $this->get("/paiement-test/{$id}?sig={$sig}")->assertOk()->assertSee('Payer avec Wave');
        $this->post("/paiement-test/{$id}", ['sig' => $sig, 'status' => 'paid'])->assertOk()->assertSee('réussi');

        $this->assertEquals(3000, (float) $this->wallet()->balance);
    }

    public function test_a_recharge_starts_at_two_thousand_and_only_for_drivers(): void
    {
        Sanctum::actingAs($this->driverUser);
        $this->postJson('/api/wallet/recharges', ['amount' => 1500])
            ->assertStatus(422)
            ->assertJsonPath('errors.amount.0', 'La recharge minimum est de 2000 FCFA.');

        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/wallet/recharges', ['amount' => 5000])->assertForbidden();
    }

    public function test_without_a_payment_provider_the_app_is_told_to_recharge_through_the_team(): void
    {
        config(['services.payments.driver' => null]);
        Sanctum::actingAs($this->driverUser);

        $this->postJson('/api/wallet/recharges', ['amount' => 5000])
            ->assertStatus(503)
            ->assertJsonPath('code', 'recharge_unavailable');
    }

    public function test_a_driver_withdraws_his_recharged_credit_once_a_week(): void
    {
        Wallet::create(['user_id' => $this->driverUser->id, 'balance' => 6000, 'bonus_balance' => 5000, 'bonus_expires_at' => now()->addMonth()]);
        Sanctum::actingAs($this->driverUser);

        $this->postJson('/api/wallet/payouts', ['amount' => 3000, 'phone_number' => '77 123 45 67'])
            ->assertCreated()
            ->assertJsonPath('payout.status', 'pending')
            ->assertJsonPath('credit.balance', 3000)
            ->assertJsonPath('credit.bonus', 5000);
        $this->assertSame('+221771234567', PayoutRequest::first()->destination_ref);

        $this->postJson('/api/wallet/payouts', ['amount' => 2000, 'phone_number' => '771234567'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('amount');

        $this->travel(8)->days();
        $this->postJson('/api/wallet/payouts', ['amount' => 2000, 'phone_number' => '771234567'])->assertCreated();
        $this->getJson('/api/wallet/payouts')->assertOk()->assertJsonCount(2, 'data');
    }

    public function test_the_bonus_and_reserved_commissions_cannot_be_withdrawn(): void
    {
        Wallet::create(['user_id' => $this->driverUser->id, 'balance' => 2500, 'held_balance' => 700, 'bonus_balance' => 5000, 'bonus_expires_at' => now()->addMonth()]);
        Sanctum::actingAs($this->driverUser);

        $this->postJson('/api/wallet/payouts', ['amount' => 3000, 'phone_number' => '771234567'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('amount');
        $this->postJson('/api/wallet/payouts', ['amount' => 1500, 'phone_number' => '771234567'])
            ->assertStatus(422)
            ->assertJsonPath('errors.amount.0', 'Le retrait minimum est de 2000 FCFA.');
        $this->assertSame(0, PayoutRequest::count());
    }

    public function test_a_refused_payout_gives_the_money_back(): void
    {
        Wallet::create(['user_id' => $this->driverUser->id, 'balance' => 4000]);
        Sanctum::actingAs($this->driverUser);
        $payoutId = $this->postJson('/api/wallet/payouts', ['amount' => 4000, 'phone_number' => '771234567'])->json('payout.id');
        $this->assertEquals(0, (float) $this->wallet()->balance);

        $role = AdminRole::create(['name' => 'finance_'.uniqid()]);
        AdminPermission::create(['role_id' => $role->id, 'resource' => 'payout_requests', 'action' => 'edit']);
        $admin = AdminUser::create([
            'full_name' => 'Finance', 'email' => uniqid().'@fojem.sn', 'password_hash' => Hash::make('password123'),
            'role_id' => $role->id, 'is_active' => true,
        ]);
        Sanctum::actingAs($admin, ['admin'], 'admin');

        $this->patchJson("/api/admin/payout-requests/{$payoutId}/process", ['status' => 'rejected'])->assertOk();

        $this->assertEquals(4000, (float) $this->wallet()->balance);
        $this->assertTrue(Transaction::where('type', 'refund')->where('amount', 4000)->exists());

        // Refusé : il ne compte pas dans la limite d'un retrait par semaine.
        Sanctum::actingAs($this->driverUser);
        $this->postJson('/api/wallet/payouts', ['amount' => 2000, 'phone_number' => '771234567'])->assertCreated();
    }

    public function test_a_sent_payout_is_not_debited_twice(): void
    {
        Wallet::create(['user_id' => $this->driverUser->id, 'balance' => 5000]);
        Sanctum::actingAs($this->driverUser);
        $payoutId = $this->postJson('/api/wallet/payouts', ['amount' => 3000, 'phone_number' => '771234567'])->json('payout.id');

        $role = AdminRole::create(['name' => 'finance_'.uniqid()]);
        AdminPermission::create(['role_id' => $role->id, 'resource' => 'payout_requests', 'action' => 'edit']);
        $admin = AdminUser::create([
            'full_name' => 'Finance', 'email' => uniqid().'@fojem.sn', 'password_hash' => Hash::make('password123'),
            'role_id' => $role->id, 'is_active' => true,
        ]);
        Sanctum::actingAs($admin, ['admin'], 'admin');
        $this->patchJson("/api/admin/payout-requests/{$payoutId}/process", ['status' => 'processed'])->assertOk();

        $this->assertEquals(2000, (float) $this->wallet()->balance);
        $this->assertSame(1, Transaction::where('type', 'payout')->count());
    }
}
