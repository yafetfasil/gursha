<?php
declare(strict_types=1);

const MAX_PIN_DISTANCE_M = 300;

$current = delivery_location();
if ($current === null) {
    json_response(['error' => 'Look up your address first.'], 409);
}

$lat = filter_var(input('lat'), FILTER_VALIDATE_FLOAT);
$lng = filter_var(input('lng'), FILTER_VALIDATE_FLOAT);
if ($lat === false || $lng === false || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
    json_response(['error' => 'That pin position is not valid.'], 422);
}

$geoLat = $current['geo_lat'] ?? $current['lat'];
$geoLng = $current['geo_lng'] ?? $current['lng'];
if (haversine_m($geoLat, $geoLng, $lat, $lng) > MAX_PIN_DISTANCE_M) {
    json_response(['error' => 'Your pin is more than 300 m from the address. Move it closer, or change the address.'], 422);
}

$_SESSION['delivery']['lat'] = $lat;
$_SESSION['delivery']['lng'] = $lng;

json_response(['ok' => true, 'location' => $current['label']]);