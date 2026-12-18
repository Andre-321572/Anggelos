<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\DispatchService;
use App\Services\RoutingService;
use Illuminate\Http\Request;

/**
 * Itinéraire par la route pour les cartes de l'application (départ → arrivée,
 * livreur → point de ramassage ou de livraison).
 */
class RouteController extends Controller
{
    private const POINT = '/^-?\d{1,2}(\.\d{1,8})?,-?\d{1,3}(\.\d{1,8})?$/';

    public function show(Request $request, RoutingService $routing)
    {
        $validated = $request->validate([
            'from' => ['required', 'string', 'regex:' . self::POINT],
            'to' => ['required', 'string', 'regex:' . self::POINT],
        ], [
            'from.regex' => 'Point de départ invalide (latitude,longitude).',
            'to.regex' => 'Point d\'arrivée invalide (latitude,longitude).',
        ]);

        [$fromLat, $fromLng] = array_map('floatval', explode(',', $validated['from']));
        [$toLat, $toLng] = array_map('floatval', explode(',', $validated['to']));

        foreach ([[$fromLat, $fromLng], [$toLat, $toLng]] as [$lat, $lng]) {
            if (abs($lat) > 90 || abs($lng) > 180) {
                return response()->json(['message' => 'Coordonnées hors limites.'], 422);
            }
        }

        if (DispatchService::distanceKm($fromLat, $fromLng, $toLat, $toLng) > (float) config('anggelos.routing.max_distance_km', 300)) {
            return response()->json(['message' => 'Trajet trop long.'], 422);
        }

        $route = $routing->route($fromLat, $fromLng, $toLat, $toLng);
        if (!$route) {
            return response()->json(['message' => 'Itinéraire indisponible pour le moment.'], 503);
        }

        return response()->json($route)->header('Cache-Control', 'public, max-age=600');
    }
}
