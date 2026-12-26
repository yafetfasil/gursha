<?php
declare(strict_types=1);

// POST /api/location: save the delivery pin (BR-69, BR-71).
// Pin within 300 m of the looked-up address: keep that address. Otherwise: label from the pin itself.
// Logged-in customers also get it saved to their account (BR-62).

const MAX_PIN_DISTANCE_M = 300;
const PINNED_FALLBACK_LABEL = 'Pinned location';

$lat = filter_var(input('lat'), FILTER_VALIDATE_FLOAT);
$lng = filter_var(input('lng'), FILTER_VALIDATE_FLOAT);
if ($lat === false || $lng === false || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
    json_response(['error' => 'That pin position is not valid.'], 422);
}

$current = delivery_location();
$nearLookup = $current !== null
    && haversine_m($current['geo_lat'] ?? $current['lat'], $current['geo_lng'] ?? $current['lng'], $lat, $lng) <= MAX_PIN_DISTANCE_M;

if ($nearLookup) {
    $_SESSION['delivery']['lat'] = $lat;
    $_SESSION['delivery']['lng'] = $lng;
} else {
    try {
        $place = reverse_place($lat, $lng);
    } catch (RuntimeException $e) {
        error_log('Reverse geocoding failed: ' . $e->getMessage());
        $place = null;
    }
    remember_delivery([
        'label' => $place['label'] ?? PINNED_FALLBACK_LABEL,
        'lat'   => $lat,
        'lng'   => $lng,
        'parts' => $place['parts'] ?? empty_address_parts(),
    ]);
}

$user = current_user();
if ($user !== null && $user['role'] === 'customer') {
    save_customer_address($user['id'], delivery_location());
}

json_response(['ok' => true, 'location' => delivery_location()['label']]);