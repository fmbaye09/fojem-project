<?php

namespace Tests\Feature;

use App\Models\MeetingPlace;
use App\Models\User;
use App\Services\FojemPointLoader;
use App\Services\MeetingPlaceImporter;
use App\Services\OverpassService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Points FOJËM conseillés : chargés depuis le fichier, gardés par l'import
 * OpenStreetMap, proposés au plus près et en tête de la recherche.
 */
class FojemPointTest extends TestCase
{
    use RefreshDatabase;

    public function test_loads_the_shipped_list_and_reloads_without_duplicates(): void
    {
        $count = count(json_decode(file_get_contents(FojemPointLoader::defaultPath()), true));
        $this->assertGreaterThanOrEqual(30, $count);

        $loader = app(FojemPointLoader::class);
        $this->assertSame(['loaded' => $count, 'removed' => 0], $loader->load());
        $this->assertSame(['loaded' => $count, 'removed' => 0], $loader->load());
        $this->assertSame($count, MeetingPlace::where('kind', MeetingPlace::KIND_FOJEM)->count());

        $liberte5 = MeetingPlace::where('osm_id', 'fojem/liberte-5')->firstOrFail();
        $this->assertStringContainsString('Station Shell', $liberte5->address);
    }

    public function test_points_dropped_from_the_file_are_removed(): void
    {
        $this->point('fojem/old', 'Ancien point', 14.70, -17.45);
        $path = tempnam(sys_get_temp_dir(), 'pts');
        file_put_contents($path, json_encode([['ref' => 'fojem/new', 'name' => 'Nouveau', 'hint' => 'Station', 'lat' => 14.7, 'lng' => -17.4]]));

        $result = app(FojemPointLoader::class)->load($path);

        $this->assertSame(['loaded' => 1, 'removed' => 1], $result);
        $this->assertDatabaseMissing('meeting_places', ['osm_id' => 'fojem/old']);
        unlink($path);
    }

    public function test_openstreetmap_import_keeps_fojem_points(): void
    {
        $this->point('fojem/keep', 'Point conseillé', 14.70, -17.45);
        MeetingPlace::create(['osm_id' => 'node/stale', 'kind' => 'station', 'name' => 'Disparue', 'lat' => 14.71, 'lng' => -17.44]);
        $overpass = $this->createMock(OverpassService::class);
        $overpass->method('placesIn')->willReturn([
            ['osm_id' => 'node/1', 'kind' => 'gare_routiere', 'name' => 'Gare', 'address' => null, 'lat' => 14.8, 'lng' => -16.9],
        ]);

        $result = (new MeetingPlaceImporter($overpass))->import(1, 0);

        $this->assertSame(['imported' => 1, 'removed' => 1], $result);
        $this->assertDatabaseHas('meeting_places', ['osm_id' => 'fojem/keep']);
        $this->assertDatabaseMissing('meeting_places', ['osm_id' => 'node/stale']);
    }

    public function test_nearby_returns_the_closest_points_within_reach(): void
    {
        $this->point('fojem/a', 'Liberté 5 – station Shell', 14.72279, -17.45796);
        $this->point('fojem/b', 'Colobane – station Oilibya', 14.69768, -17.44339);
        $this->point('fojem/c', 'Thiès gare routière – Titan Oil', 14.78158, -16.94149);
        MeetingPlace::create(['osm_id' => 'node/9', 'kind' => 'station', 'name' => 'Station OSM', 'lat' => 14.7228, 'lng' => -17.4580]);
        Sanctum::actingAs(User::factory()->create());

        $response = $this->getJson('/api/meeting-points/nearby?lat=14.7240&lng=-17.4590')->assertOk();

        $this->assertSame(['Liberté 5 – station Shell', 'Colobane – station Oilibya'], $response->json('points.*.name'));
        $this->assertSame('Station', $response->json('points.0.hint'));
        $this->assertLessThan(300, $response->json('points.0.distance_m'));
        $this->assertGreaterThan(2000, $response->json('points.1.distance_m'));
    }

    public function test_nearby_needs_a_position(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/meeting-points/nearby?lat=14.7')->assertStatus(422);
    }

    public function test_search_lists_fojem_points_first(): void
    {
        MeetingPlace::create(['osm_id' => 'node/1', 'kind' => 'gare_routiere', 'name' => 'Gare routière de Thiès', 'lat' => 14.7796, 'lng' => -16.9458]);
        $this->point('fojem/t', 'Thiès gare routière – Titan Oil', 14.78158, -16.94149);
        Sanctum::actingAs(User::factory()->create());

        $response = $this->getJson('/api/places/search?q=thies')->assertOk();

        $this->assertSame('Thiès gare routière – Titan Oil', $response->json('places.0.name'));
        $this->assertSame(MeetingPlace::KIND_FOJEM, $response->json('places.0.kind'));
    }

    private function point(string $ref, string $name, float $lat, float $lng): MeetingPlace
    {
        return MeetingPlace::create(['osm_id' => $ref, 'kind' => MeetingPlace::KIND_FOJEM, 'name' => $name, 'address' => 'Station', 'lat' => $lat, 'lng' => $lng]);
    }
}
