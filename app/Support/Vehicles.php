<?php

namespace App\Support;

/**
 * Types de course proposés par Anggelos. Une course n'est proposée qu'aux livreurs
 * inscrits avec ce même type : une course moto ne va qu'aux motos, un déménagement
 * qu'aux déménageurs (camions).
 */
final class Vehicles
{
    public const MOTORCYCLE = 'Motorcycle';
    public const CAR = 'Car';
    public const VAN = 'Van';
    public const TRUCK = 'Truck';

    /** Libellés affichés (admin, notifications). */
    public const LABELS = [
        self::MOTORCYCLE => 'Moto',
        self::CAR => 'Voiture',
        self::VAN => 'Van',
        self::TRUCK => 'Déménagement',
    ];

    /** Icônes Font Awesome 6 (admin). */
    public const ICONS = [
        self::MOTORCYCLE => 'fa-motorcycle',
        self::CAR => 'fa-car',
        self::VAN => 'fa-van-shuttle',
        self::TRUCK => 'fa-truck-moving',
    ];

    /**
     * Tarifs utilisés tant que l'admin ne les a pas réglés dans « Tarification » :
     * [prix de base, prix par kilomètre] en FCFA.
     */
    public const DEFAULT_RATES = [
        self::MOTORCYCLE => [1500, 300],
        self::CAR => [3000, 500],
        self::VAN => [5000, 800],
        self::TRUCK => [15000, 1000],
    ];

    /** Règle de validation Laravel : un des types connus. */
    // Vitesse moyenne en ville (km/h), pour le temps d'arrivée estimé
    public const AVG_SPEED_KMH = [
        self::MOTORCYCLE => 25,
        self::CAR => 22,
        self::VAN => 20,
        self::TRUCK => 18,
    ];

    public static function speedKmh(?string $type): float
    {
        return (float) (self::AVG_SPEED_KMH[$type] ?? self::AVG_SPEED_KMH[self::MOTORCYCLE]);
    }

    public static function rule(): string
    {
        return 'in:' . implode(',', array_keys(self::LABELS));
    }

    public static function label(?string $type): string
    {
        return self::LABELS[$type] ?? (string) $type;
    }

    public static function icon(?string $type): string
    {
        return self::ICONS[$type] ?? 'fa-truck-fast';
    }

    /**
     * Les déménageurs sont peu nombreux : ils sont prévenus de tous les déménagements,
     * où qu'ils soient. Les autres livreurs ne voient que les courses proches d'eux.
     */
    public static function isCitywide(?string $type): bool
    {
        return $type === self::TRUCK;
    }

    /** Clé des réglages admin : base_fee_motorcycle, per_km_rate_truck… */
    public static function settingKey(string $prefix, string $type): string
    {
        return $prefix . '_' . strtolower($type);
    }
}
