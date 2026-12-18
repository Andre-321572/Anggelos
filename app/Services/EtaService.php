<?php

namespace App\Services;

use App\Models\Delivery;
use App\Support\Vehicles;

/**
 * Temps d'arrivée estimé du livreur, affiché au client pendant la course :
 * - course acceptée : jusqu'au point de départ (il vient chercher le colis) ;
 * - colis récupéré / en route : jusqu'au destinataire.
 *
 * Estimation sans service de cartographie externe : distance à vol d'oiseau
 * corrigée par un facteur de détour, à la vitesse moyenne du véhicule en ville.
 */
class EtaService
{
    // Les rues ne vont pas en ligne droite
    public const ROAD_FACTOR = 1.3;

    // En dessous de cette distance (vol d'oiseau), le livreur est considéré arrivé
    public const ARRIVED_KM = 0.15;

    // Au-delà, la position affichée est signalée comme ancienne
    public const STALE_AFTER_SECONDS = 120;

    private const ACTIVE = ['accepted', 'picked_up', 'in_transit'];

    /**
     * null si la course n'a pas de livreur en route ; sinon :
     * target (pickup|dropoff), available, distance_km, minutes, arrived,
     * location_age_seconds, stale.
     */
    public function forDelivery(Delivery $delivery): ?array
    {
        if (!in_array($delivery->status, self::ACTIVE, true) || !$delivery->courier_id) {
            return null;
        }

        $target = $delivery->status === 'accepted' ? 'pickup' : 'dropoff';
        $eta = ['target' => $target, 'available' => false];

        $profile = $delivery->courier?->courierProfile;
        if (!$profile || $profile->current_latitude === null || $profile->current_longitude === null) {
            return $eta;
        }

        [$lat, $lng] = $target === 'pickup'
            ? [$delivery->pickup_latitude, $delivery->pickup_longitude]
            : [$delivery->dropoff_latitude, $delivery->dropoff_longitude];

        $straightKm = DispatchService::distanceKm(
            (float) $profile->current_latitude,
            (float) $profile->current_longitude,
            (float) $lat,
            (float) $lng
        );
        $arrived = $straightKm <= self::ARRIVED_KM;
        $roadKm = $straightKm * self::ROAD_FACTOR;
        $speed = Vehicles::speedKmh($profile->vehicle_type ?? $delivery->vehicle_type);

        $age = $profile->last_location_updated_at
            ? max(0, (int) $profile->last_location_updated_at->diffInSeconds(now(), true))
            : null;

        return array_merge($eta, [
            'available' => true,
            'distance_km' => round($roadKm, 1),
            'minutes' => $arrived ? 0 : max(1, (int) ceil($roadKm / $speed * 60)),
            'arrived' => $arrived,
            'location_age_seconds' => $age,
            'stale' => $age === null || $age > self::STALE_AFTER_SECONDS,
        ]);
    }
}
