<?php
declare(strict_types=1);

// POST /api/geocode: look up an address.
// purpose=restaurant (partner form) and purpose=rider (rider position) only look up; otherwise
// the result also becomes the visitor's delivery address.

$address = input('address');
if (mb_strlen($address) < 5 || mb_strlen($address) > 200) {
    json_response(['error' => 'Please enter a full street address.'], 422);
}

try {
    $place = geocode_address($address);
} catch (RuntimeException $e) {
    error_log('Geocoding failed: ' . $e->getMessage());
    json_response(['error' => "We can't look up addresses right now. Please try again in a minute."], 503);
}

if ($place === null) {
    json_response(['error' => "We couldn't find that address. Try adding the street number and city."], 404);
}

if (!in_array(input('purpose'), ['restaurant', 'rider'], true)) {
    remember_delivery($place);
}
json_response($place);