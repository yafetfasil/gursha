<?php
declare(strict_types=1);

$address = input('address');
if (mb_strlen($address) < 5 || mb_strlen($address) > 200) {
    json_response(['error' => 'Please enter a full street address.'], 422);
}

$normalized = mb_strtolower(preg_replace('/\s+/u', ' ', $address));
$hash = hash('sha256', $normalized);

$stmt = db()->prepare('SELECT lat, lng, display_name FROM geocode_cache WHERE query_hash = ?');
$stmt->execute([$hash]);
$cached = $stmt->fetch();

if ($cached !== false) {
    $place = [
        'lat'   => (float) $cached['lat'],
        'lng'   => (float) $cached['lng'],
        'label' => $cached['display_name'],
    ];
    remember_delivery($place);
    json_response($place + ['cached' => true]);
}

try {
    $place = nominatim_search($address);
} catch (RuntimeException $e) {
    error_log('Geocoding failed: ' . $e->getMessage());
    json_response(['error' => "We can't look up addresses right now. Please try again in a minute."], 503);
}

if ($place === null) {
    json_response(['error' => "We couldn't find that address. Try adding the street number and city."], 404);
}

$stmt = db()->prepare(
    'INSERT IGNORE INTO geocode_cache (query_hash, query_text, lat, lng, display_name) VALUES (?, ?, ?, ?, ?)'
);
$stmt->execute([$hash, mb_substr($normalized, 0, 255), $place['lat'], $place['lng'], mb_substr($place['label'], 0, 255)]);

remember_delivery($place);
json_response($place + ['cached' => false]);