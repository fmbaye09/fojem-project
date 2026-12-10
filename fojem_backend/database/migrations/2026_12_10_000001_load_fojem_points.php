<?php

use App\Models\MeetingPlace;
use App\Services\FojemPointLoader;
use Illuminate\Database\Migrations\Migration;

/**
 * Premiers points FOJËM conseillés (34 villes et quartiers, décembre 2026).
 * Pour les modifier ensuite : changer database/data/points_fojem.json puis
 * lancer `php artisan fojem:load-points`. Les tests créent leurs propres
 * lieux : on ne charge rien pendant les tests.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (app()->runningUnitTests()) {
            return;
        }
        app(FojemPointLoader::class)->load();
    }

    public function down(): void
    {
        MeetingPlace::where('kind', MeetingPlace::KIND_FOJEM)->delete();
    }
};
