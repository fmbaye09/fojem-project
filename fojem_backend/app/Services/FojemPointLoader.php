<?php

namespace App\Services;

use App\Models\MeetingPlace;
use RuntimeException;

/**
 * Points Bokkoo conseillés : lieux de départ choisis avec l'équipe (une
 * station ou un parking à côté d'une gare routière, d'un marché, d'une gare
 * TER). Ils ne sont pas obligatoires : le chauffeur part d'où il veut, on les
 * lui propose quand ils sont près de lui. La liste vit dans
 * database/data/points_fojem.json ; ce chargement l'applique telle quelle.
 */
class FojemPointLoader
{
    public static function defaultPath(): string
    {
        return database_path('data/points_fojem.json');
    }

    /** @return array{loaded: int, removed: int} */
    public function load(?string $path = null): array
    {
        $path ??= self::defaultPath();
        $points = json_decode((string) @file_get_contents($path), true);
        if (! is_array($points) || $points === []) {
            throw new RuntimeException("Liste des points Bokkoo illisible : {$path}");
        }

        $refs = [];
        foreach ($points as $point) {
            if (! isset($point['ref'], $point['name'], $point['lat'], $point['lng'])) {
                throw new RuntimeException('Point Bokkoo incomplet : '.json_encode($point, JSON_UNESCAPED_UNICODE));
            }
            if (strlen($point['ref']) > 40) {
                throw new RuntimeException("Référence trop longue (40 caractères au plus) : {$point['ref']}");
            }
            MeetingPlace::updateOrCreate(['osm_id' => $point['ref']], [
                'kind' => MeetingPlace::KIND_FOJEM,
                'name' => mb_substr($point['name'], 0, 120),
                'address' => isset($point['hint']) ? mb_substr($point['hint'], 0, 255) : null,
                'lat' => (float) $point['lat'],
                'lng' => (float) $point['lng'],
            ]);
            $refs[] = $point['ref'];
        }
        $removed = MeetingPlace::where('kind', MeetingPlace::KIND_FOJEM)->whereNotIn('osm_id', $refs)->delete();

        return ['loaded' => count($refs), 'removed' => $removed];
    }
}
