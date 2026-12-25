<?php
declare(strict_types=1);

const EARTH_RADIUS_M = 6371000;

function setting(string $name): string
{
    static $all = null;
    if ($all === null) {
        $all = [];
        foreach (db()->query('SELECT name, value FROM settings') as $row) {
            $all[$row['name']] = $row['value'];
        }
    }
    if (!isset($all[$name])) {
        throw new RuntimeException('Missing setting: ' . $name);
    }
    return $all[$name];
}

function haversine_m(float $lat1, float $lng1, float $lat2, float $lng2): float
{
    $dLat = deg2rad($lat2 - $lat1);
    $dLng = deg2rad($lng2 - $lng1);
    $a = sin($dLat / 2) ** 2
       + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_M * asin(min(1.0, sqrt($a)));
}

function delivery_quote(float $fromLat, float $fromLng, float $toLat, float $toLng): array
{
    $straight = haversine_m($fromLat, $fromLng, $toLat, $toLng);
    $roadM = (int) (round($straight * (float) setting('road_factor') / 100) * 100);

    $rawCents = (int) setting('base_fee_cents') + (int) setting('per_km_cents') * $roadM / 1000;
    $feeCents = (int) (round($rawCents / 10) * 10);

    return [
        'distance_m' => $roadM,
        'fee_cents'  => $feeCents,
        'in_range'   => $roadM <= (int) setting('max_distance_m'),
    ];
}