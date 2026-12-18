<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Itinéraire par la route entre deux points (OSRM, données OpenStreetMap).
 * Les résultats sont gardés en cache : un même trajet n'est demandé qu'une fois.
 */
class RoutingService
{
    /**
     * @return array{coordinates: array<int, array{0: float, 1: float}>, distance_km: float, duration_min: int}|null
     *         points [latitude, longitude] du tracé, ou null si aucun itinéraire n'est disponible
     */
    public function route(float $fromLat, float $fromLng, float $toLat, float $toLng): ?array
    {
        // Arrondi à ~10 m : deux demandes presque identiques partagent le même résultat
        [$fromLat, $fromLng, $toLat, $toLng] = array_map(fn ($v) => round($v, 4), [$fromLat, $fromLng, $toLat, $toLng]);
        $key = sprintf('route:%.4f,%.4f:%.4f,%.4f', $fromLat, $fromLng, $toLat, $toLng);

        if ($cached = Cache::get($key)) {
            return $cached;
        }

        $base = rtrim((string) config('anggelos.routing.url'), '/');
        $url = sprintf('%s/route/v1/driving/%F,%F;%F,%F', $base, $fromLng, $fromLat, $toLng, $toLat);

        try {
            $response = Http::timeout(8)
                ->withHeaders(['User-Agent' => 'Anggelos/1.0 (livraison)'])
                ->get($url, ['overview' => 'full', 'geometries' => 'geojson', 'steps' => 'false']);
        } catch (\Throwable $e) {
            Log::warning('Itinéraire indisponible', ['error' => $e->getMessage()]);

            return null;
        }

        $route = $response->ok() && $response->json('code') === 'Ok' ? $response->json('routes.0') : null;
        $points = $route['geometry']['coordinates'] ?? null;
        if (!is_array($points) || count($points) < 2) {
            return null;
        }

        $result = [
            'coordinates' => array_map(fn (array $p) => [round((float) $p[1], 6), round((float) $p[0], 6)], $points),
            'distance_km' => round(((float) $route['distance']) / 1000, 2),
            'duration_min' => (int) max(1, ceil(((float) $route['duration']) / 60)),
        ];

        Cache::put($key, $result, now()->addHours((int) config('anggelos.routing.cache_hours', 12)));

        return $result;
    }
}
