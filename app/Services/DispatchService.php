<?php

namespace App\Services;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\SystemSetting;
use Illuminate\Support\Collection;

/**
 * Attribution des courses : un livreur ne voit (et n'est notifié que pour) les
 * courses demandant son type de véhicule, dont le point de ramassage est dans
 * le rayon défini autour de sa dernière position GPS.
 */
class DispatchService
{
    public function radiusKm(): float
    {
        $setting = SystemSetting::get('dispatch_radius_km');

        return $setting ? (float) $setting : (float) config('anggelos.dispatch_radius_km', 5);
    }

    public function hasFreshLocation(CourierProfile $profile): bool
    {
        $maxAge = now()->subMinutes((int) config('anggelos.location_max_age_minutes', 10));

        return $profile->current_latitude !== null
            && $profile->current_longitude !== null
            && $profile->last_location_updated_at !== null
            && $profile->last_location_updated_at->gte($maxAge);
    }

    /**
     * Courses en attente que ce livreur peut prendre, les plus proches d'abord.
     * Chaque course porte distance_to_pickup_km (distance à vol d'oiseau).
     */
    public function availableFor(CourierProfile $profile): Collection
    {
        $radius = $this->radiusKm();
        $lat = (float) $profile->current_latitude;
        $lng = (float) $profile->current_longitude;
        [$latDelta, $lngDelta] = $this->boundingBox($lat, $radius);

        return Delivery::where('status', 'pending')
            ->whereNull('courier_id')
            ->where('vehicle_type', $profile->vehicle_type)
            ->whereBetween('pickup_latitude', [$lat - $latDelta, $lat + $latDelta])
            ->whereBetween('pickup_longitude', [$lng - $lngDelta, $lng + $lngDelta])
            ->with('client:id,name')
            ->get()
            ->each(function (Delivery $delivery) use ($lat, $lng) {
                $delivery->setAttribute('distance_to_pickup_km', round(
                    self::distanceKm($lat, $lng, $delivery->pickup_latitude, $delivery->pickup_longitude),
                    2
                ));
            })
            ->filter(fn (Delivery $delivery) => $delivery->distance_to_pickup_km <= $radius)
            ->sortBy('distance_to_pickup_km')
            ->values();
    }

    /**
     * Jetons push des livreurs en ligne, du bon véhicule, proches du ramassage.
     */
    public function nearbyCourierPushTokens(Delivery $delivery): array
    {
        $radius = $this->radiusKm();
        $maxAge = now()->subMinutes((int) config('anggelos.location_max_age_minutes', 10));
        [$latDelta, $lngDelta] = $this->boundingBox($delivery->pickup_latitude, $radius);

        return CourierProfile::query()
            ->where('status', 'approved')
            ->where('is_online', true)
            ->where('vehicle_type', $delivery->vehicle_type)
            ->where('last_location_updated_at', '>=', $maxAge)
            ->whereBetween('current_latitude', [$delivery->pickup_latitude - $latDelta, $delivery->pickup_latitude + $latDelta])
            ->whereBetween('current_longitude', [$delivery->pickup_longitude - $lngDelta, $delivery->pickup_longitude + $lngDelta])
            ->whereHas('user', fn ($query) => $query->where('is_active', true)->whereNotNull('expo_push_token'))
            ->with('user:id,expo_push_token')
            ->get()
            ->filter(fn (CourierProfile $profile) => self::distanceKm(
                $profile->current_latitude,
                $profile->current_longitude,
                $delivery->pickup_latitude,
                $delivery->pickup_longitude
            ) <= $radius)
            ->pluck('user.expo_push_token')
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Distance orthodromique (Haversine) en kilomètres.
     */
    public static function distanceKm(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);

        $a = sin($dLat / 2) ** 2
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;

        return 6371 * 2 * atan2(sqrt($a), sqrt(1 - $a));
    }

    /**
     * Pré-filtre SQL : écarts de latitude/longitude couvrant le rayon.
     */
    private function boundingBox(float $lat, float $radiusKm): array
    {
        $latDelta = $radiusKm / 111.0;
        $lngDelta = $radiusKm / (111.0 * max(cos(deg2rad($lat)), 0.01));

        return [$latDelta, $lngDelta];
    }
}
