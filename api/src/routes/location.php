<?php
declare(strict_types=1);

// POST /api/location: save the delivery pin (BR-69, BR-71).
// The pin can come from a lookup that was then fine-tuned, or be placed straight on the map.
// Rule: the address label must always describe where the pin is, so the rider and the
// restaurant never see a street name that does not match the pin.
//   - pin within 300 m of the looked-up address -> keep the typed address (it has the house number)
//   - otherwise (or no lookup at all)           -> label = reverse geocode of the pin
//   - reverse geocoding down                    -> label "Pinned location" (BR-71: the pin still works)

const MAX_PIN_DISTANCE_M = 300;
const PINNED_FALLBACK_LABEL = 'Pinned location';

$lat = filter_var(input('lat'), FILTER_VALIDATE_FLOAT);
$lng = filter_var(input('lng'), FILTER_VALIDATE_FLOAT);
if ($lat === false || $lng === false || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
    json_response(['error' => 'That pin position is not valid.'], 422);
}

$current = delivery_location();
if ($current !== null) {
    $geoLat = $current['geo_lat'] ?? $current['lat'];
    $geoLng = $current['geo_lng'] ?? $current['lng'];
    if (haversine_m($geoLat, $geoLng, $lat, $lng) <= MAX_PIN_DISTANCE_M) {
        // Fine-tuning near the looked-up address: keep its label, move only the pin.
        $_SESSION['delivery']['lat'] = $lat;
        $_SESSION['delivery']['lng'] = $lng;
        json_response(['ok' => true, 'location' => $current['label']]);
    }
}

try {
    $label = reverse_label($lat, $lng) ?? PINNED_FALLBACK_LABEL;
} catch (RuntimeException $e) {
    error_log('Reverse geocoding failed: ' . $e->getMessage());
    $label = PINNED_FALLBACK_LABEL;
}

// The pin becomes the new reference point for later fine-tuning.
remember_delivery(['label' => $label, 'lat' => $lat, 'lng' => $lng]);
json_response(['ok' => true, 'location' => $label]);