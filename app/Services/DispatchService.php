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
        // Application fermée : plus de position envoyée, on garde la dernière connue
        $maxAge = now()->subMinutes((int) config('anggelos.alert_location_max_age_minutes', 120));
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
     * Diagnostic pour l'administration : pour une course, chaque livreur validé avec
     * les raisons pour lesquelles il ne la voit pas (vide = il la voit dans l'application),
     * et s'il recevrait une alerte sonore sur son téléphone.
     *
     * @return Collection<int, array{profile: CourierProfile, distance_km: ?float, location_minutes: ?int,
     *                     reasons: string[], sees: bool, alert: bool}>
     */
    public function diagnose(Delivery $delivery): Collection
    {
        $radius = $this->radiusKm();
        $citywide = Vehicles::isCitywide($delivery->vehicle_type);
        $freshMinutes = (int) config('anggelos.location_max_age_minutes', 10);
        $alertMinutes = (int) config('anggelos.alert_location_max_age_minutes', 120);

        // Livreur → code de la course qu'il a en cours
        $busy = Delivery::whereNotNull('courier_id')
            ->whereIn('status', self::ACTIVE_STATUSES)
            ->pluck('tracking_code', 'courier_id');

        return CourierProfile::where('status', 'approved')
            ->with('user:id,name,phone,is_active,expo_push_token')
            ->get()
            ->map(function (CourierProfile $profile) use ($delivery, $radius, $citywide, $freshMinutes, $alertMinutes, $busy) {
                $located = $profile->current_latitude !== null && $profile->current_longitude !== null;
                $distance = $located ? round(self::distanceKm(
                    (float) $profile->current_latitude,
                    (float) $profile->current_longitude,
                    (float) $delivery->pickup_latitude,
                    (float) $delivery->pickup_longitude
                ), 2) : null;
                $minutes = $profile->last_location_updated_at
                    ? (int) $profile->last_location_updated_at->diffInMinutes(now(), true)
                    : null;

                $reasons = [];
                if ($profile->user && !$profile->user->is_active) {
                    $reasons[] = 'Compte désactivé';
                }
                if ($profile->vehicle_type !== $delivery->vehicle_type) {
                    $reasons[] = 'Véhicule différent : ' . Vehicles::label($profile->vehicle_type)
                        . ' (course : ' . Vehicles::label($delivery->vehicle_type) . ')';
                }
                if (!$profile->is_online) {
                    $reasons[] = 'Hors ligne';
                }
                $busyCode = $busy->get($profile->user_id);
                if ($busyCode && $busyCode !== $delivery->tracking_code) {
                    $reasons[] = 'Déjà en course (' . $busyCode . ')';
                }

                $tooFar = !$citywide && $distance !== null && $distance > $radius;
                if (!$citywide) {
                    if (!$located || $minutes === null) {
                        $reasons[] = 'Position GPS inconnue';
                    } elseif ($minutes > $freshMinutes) {
                        $reasons[] = 'Application fermée ou localisation coupée (position d\'il y a ' . self::minutesLabel($minutes) . ')';
                    }
                    if ($tooFar) {
                        $reasons[] = 'Trop loin du départ (' . number_format($distance, 1, ',', ' ') . ' km, rayon ' . number_format($radius, 1, ',', ' ') . ' km)';
                    }
                }

                $sees = empty($reasons);

                // Alerte sonore (application fermée) : jeton du téléphone, et dernière position récente pour les rayons
                $alertBlockers = array_filter($reasons, fn (string $r) => !str_starts_with($r, 'Application fermée'));
                $alertPosition = $citywide || ($located && $minutes !== null && $minutes <= $alertMinutes && !$tooFar);
                $alert = empty($alertBlockers) && $alertPosition && !empty($profile->user?->expo_push_token);

                return [
                    'profile' => $profile,
                    'distance_km' => $distance,
                    'location_minutes' => $minutes,
                    'reasons' => $reasons,
                    'sees' => $sees,
                    'alert' => $alert,
                ];
            })
            ->sortBy(fn (array $row) => [$row['sees'] ? 0 : 1, count($row['reasons']), $row['distance_km'] ?? PHP_FLOAT_MAX])
            ->values();
    }

    private static function minutesLabel(int $minutes): string
    {
        if ($minutes < 60) {
            return $minutes . ' min';
        }
        if ($minutes < 1440) {
            return intdiv($minutes, 60) . ' h';
        }

        return intdiv($minutes, 1440) . ' j';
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
