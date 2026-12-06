<?php

namespace Tests;

use App\Models\PlatformSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /**
     * Commission FOJËM active dans ce test. Désactivée par défaut : la
     * plupart des tests créent des chauffeurs sans crédit et portent sur
     * autre chose ; les tests du crédit l'activent (CommissionTest…).
     */
    protected bool $withCommission = false;

    protected function setUp(): void
    {
        parent::setUp();

        if (! $this->withCommission && in_array(RefreshDatabase::class, class_uses_recursive($this), true)) {
            PlatformSetting::query()->update(['commission_pct' => 0]);
        }
    }
}
