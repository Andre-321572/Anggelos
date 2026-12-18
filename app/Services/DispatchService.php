<?php

namespace App\Services;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\SystemSetting;
use App\Support\Vehicles;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Attribution des courses :
 * - un livreur ne voit (et n'est notifié que pour) les courses de son type de véhicule ;
 * - motos, voitures et vans : seulement les courses dont le ramassage est dans le rayon
 *   défini autour de leur dernière position GPS ;
 * - déménageurs : tous les déménagements, où qu'ils soient dans la ville ;
 * - un livreur qui a déjà une course en cours ne reçoit plus rien tant qu'il ne l'a pas livrée.
 */
class DispatchService
{
    /** Course prise par un livreur et pas encore livrée. */
    public const ACTIVE_STATUSES = ['accepted', 'picked_up', 'in_transit'];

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
     * La position GPS n'est nécessaire que pour les types limités à un rayon.
     */
    public function needsLocation(CourierProfile $profile): bool
    {
        return !Vehicles::isCitywide($profile->vehicle_type);
    }

    /**
     * Le livreur a-t-il une course acceptée et pas encore livrée ?
     */
    public function isBusy(int $courierUserId): bool
    {
        return Delivery::where('courier_id', $courierUserId)
            ->whereIn('status', self::ACTIVE_STATUSES)
            ->exists();
    }

    /**
     * Courses en attente que ce livreur peut prendre, les plus proches d'abord.
     * Chaque course porte distance_to_pickup_km (à vol d'oiseau, null si la position
     * du déménageur est inconnue).
     */
    public function availableFor(CourierProfile $profile): Collection
    {
        $query = Delivery::where('status', 'pending')
            ->whereNull('courier_id')
            ->where('vehicle_type', $profile->vehicle_type)
            ->with('client:id,name');

        $located = $this->hasFreshLocation($profile);
        $lat = (float) $profile->current_latitude;
        $lng = (float) $profile->current_longitude;
        $citywide = Vehicles::isCitywide($profile->vehicle_type);
        $radius = $this->radiusKm();

        if (!$citywide) {
            [$latDelta, $lngDelta] = $this->boundingBox($lat, $radius);
            $query->whereBetween('pickup_latitude', [$lat - $latDelta, $lat + $latDelta])
                ->whereBetween('pickup_longitude', [$lng - $lngDelta, $lng + $lngDelta]);
        }

        return $query->get()
            ->each(function (Delivery $delivery) use ($located, $lat, $lng) {
                $delivery->setAttribute('distance_to_pickup_km', $located ? round(
                    self::distanceKm($lat, $lng, $delivery->pickup_latitude, $delivery->pickup_longitude),
                    2
                ) : null);
            })
            ->filter(fn (Delivery $delivery) => $citywide || $delivery->distance_to_pickup_km <= $radius)
            ->sortBy(fn (Delivery $delivery) => $delivery->distance_to_pickup_km ?? PHP_FLOAT_MAX)
            ->values();
    }

    /**
     * Jetons push des livreurs à prévenir d'une nouvelle course : en ligne, libres,
     * du bon véhicule et, sauf pour les déménagements, proches du ramassage.
     */
    public function nearbyCourierPushTokens(Delivery $delivery): array
    {
        $query = CourierProfile::query()
            ->where('status', 'approved')
            ->where('is_online', true)
            ->where('vehicle_type', $delivery->vehicle_type)
            ->whereNotIn('user_id', $this->busyCourierIds())
            ->whereHas('user', fn ($user) => $user->where('is_active', true)->whereNotNull('expo_push_token'))
            ->with('user:id,expo_push_token');

        if (Vehicles::isCitywide($delivery->vehicle_type)) {
            return $this->tokensOf($query->get());
        }

        $radius = $this->radiusKm();
        $maxAge = now()->subMinutes((int) config('anggelos.location_max_age_minutes', 10));
        [$latDelta, $lngDelta] = $this->boundingBox($delivery->pickup_latitude, $radius);

        $profiles = $query
            ->where('last_location_updated_at', '>=', $maxAge)
            ->whereBetween('current_latitude', [$delivery->pickup_latitude - $latDelta, $delivery->pickup_latitude + $latDelta])
            ->whereBetween('current_longitude', [$delivery->pickup_longitude - $lngDelta, $delivery->pickup_longitude + $lngDelta])
            ->get()
            ->filter(fn (CourierProfile $profile) => self::distanceKm(
                $profile->current_latitude,
                $profile->current_longitude,
                $delivery->pickup_latitude,
                $delivery->pickup_longitude
            ) <= $radius);

        return $this->tokensOf($profiles);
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
     * Sous-requête : livreurs ayant une course en cours.
     */
    private function busyCourierIds(): Builder
    {
        return Delivery::query()
            ->select('courier_id')
            ->whereNotNull('courier_id')
            ->whereIn('status', self::ACTIVE_STATUSES);
    }

    private function tokensOf(Collection $profiles): array
    {
        return $profiles
            ->pluck('user.expo_push_token')
            ->filter()
            ->unique()
            ->values()
            ->all();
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
