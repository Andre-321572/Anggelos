<?php

namespace App\Services;

use Carbon\Carbon;

class PricingService
{
    /**
     * Calcul de la tarification dynamique basée sur la distance, le type de véhicule, le poids et l'heure.
     *
     * @param float $pickupLat
     * @param float $pickupLng
     * @param float $dropoffLat
     * @param float $dropoffLng
     * @param float $weightKg
     * @param string $vehicleType (Motorcycle, Bicycle, Car, Van)
     * @return array
     */
    public function calculate(
        float $pickupLat,
        float $pickupLng,
        float $dropoffLat,
        float $dropoffLng,
        float $weightKg = 1.0,
        string $vehicleType = 'Motorcycle'
    ): array {
        // 1. Calcul de la distance orthodromique (Haversine)
        $distanceKm = $this->calculateHaversineDistance($pickupLat, $pickupLng, $dropoffLat, $dropoffLng);

        // Ajustement pour la distance réelle sur route (+20% d'estimation d'itinéraire routier)
        $estimatedRoadDistanceKm = round($distanceKm * 1.20, 2);

        // 2. Tarifs de base selon le véhicule (en FCFA)
        $baseFeeConfig = \App\Models\SystemSetting::get('base_fee_' . strtolower($vehicleType));
        $perKmRateConfig = \App\Models\SystemSetting::get('per_km_rate_' . strtolower($vehicleType));

        $baseRates = [
            'Bicycle'    => 1000,
            'Motorcycle' => 1500,
            'Car'        => 3000,
            'Van'        => 5000,
        ];

        // 3. Tarif au kilomètre
        $perKmRates = [
            'Bicycle'    => 200,
            'Motorcycle' => 300,
            'Car'        => 500,
            'Van'        => 800,
        ];

        $baseFee = $baseFeeConfig ? (float) $baseFeeConfig : ($baseRates[$vehicleType] ?? 1500);
        $perKmRate = $perKmRateConfig ? (float) $perKmRateConfig : ($perKmRates[$vehicleType] ?? 300);

        $distanceFee = $estimatedRoadDistanceKm * $perKmRate;

        // 4. Surcoût selon le poids (> 5 kg)
        $weightSurcharge = 0;
        if ($weightKg > 5.0) {
            $extraKg = ceil($weightKg - 5.0);
            $weightSurcharge = $extraKg * 250; // 250 FCFA par kg supplémentaire
        }

        // 5. Majoration heures de pointe (7h-9h et 17h-19h : +20%)
        $currentHour = Carbon::now()->hour;
        $isRushHour = ($currentHour >= 7 && $currentHour <= 9) || ($currentHour >= 17 && $currentHour <= 19);
        $surgeConfig = \App\Models\SystemSetting::get('surge_multiplier');
        // Le coefficient configuré par l'admin ne s'applique qu'aux heures de pointe
        $surgeMultiplier = $isRushHour ? ($surgeConfig ? (float) $surgeConfig : 1.20) : 1.00;

        $subtotal = ($baseFee + $distanceFee + $weightSurcharge) * $surgeMultiplier;

        // Arrondi aux 50 FCFA les plus proches
        $totalFee = max($baseFee, round($subtotal / 50) * 50);

        // Durée estimée du trajet en minutes (vitesse moyenne 25 km/h)
        $estimatedDurationMinutes = max(10, ceil(($estimatedRoadDistanceKm / 25) * 60) + 5);

        return [
            'total_fee' => (float) $totalFee,
            'currency' => 'XOF', // FCFA
            'distance_km' => $estimatedRoadDistanceKm,
            'estimated_duration_minutes' => (int) $estimatedDurationMinutes,
            'breakdown' => [
                'base_fee' => $baseFee,
                'distance_fee' => round($distanceFee),
                'weight_surcharge' => $weightSurcharge,
                'is_rush_hour' => $isRushHour,
                'surge_multiplier' => $surgeMultiplier,
                'vehicle_type' => $vehicleType,
            ],
        ];
    }

    /**
     * Calcul de la distance haversine en kilomètres entre deux coordonnées GPS
     */
    private function calculateHaversineDistance($lat1, $lon1, $lat2, $lon2): float
    {
        $earthRadius = 6371; // km
        $dLat = deg2rad($lat2 - $lat1);
        $dLon = deg2rad($lon2 - $lon1);

        $a = sin($dLat / 2) * sin($dLat / 2) +
            cos(deg2rad($lat1)) * cos(deg2rad($lat2)) *
            sin($dLon / 2) * sin($dLon / 2);

        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

        return $earthRadius * $c;
    }
}
