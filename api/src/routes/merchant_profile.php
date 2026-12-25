<?php
declare(strict_types=1);

// POST /api/merchant/restaurant: the merchant edits their profile (BR-20).
// Changes go live at once and the activity log records which fields changed, old and new.

[$user, $restaurant] = require_merchant();

$new = [
    'name'            => input('name'),
    'cuisine'         => input('cuisine'),
    'description'     => input('description'),
    'phone'           => input('phone'),
    'min_order_cents' => euros_to_cents(input('min_order')),
    'prep_minutes'    => filter_var(input('prep_minutes'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 5, 'max_range' => 90]]),
];

if ($new['name'] === '' || mb_strlen($new['name']) > 100) {
    json_response(['error' => "Please enter the restaurant's name (up to 100 characters)."], 422);
}
if (!in_array($new['cuisine'], CUISINES, true)) {
    json_response(['error' => 'Please choose a cuisine from the list.'], 422);
}
if (mb_strlen($new['description']) < 10 || mb_strlen($new['description']) > 500) {
    json_response(['error' => 'Please describe the restaurant in 10 to 500 characters.'], 422);
}
if (preg_match('/^\+?[0-9 ]{6,20}$/', $new['phone']) !== 1) {
    json_response(['error' => 'Please enter a phone number the rider and support can call.'], 422);
}
if ($new['min_order_cents'] === null || $new['min_order_cents'] > 10000) {
    json_response(['error' => 'Minimum order must be between €0 and €100, for example 8.50.'], 422);
}
if ($new['prep_minutes'] === false) {
    json_response(['error' => 'Preparation time must be a whole number of minutes, from 5 to 90.'], 422);
}

// Which fields really changed? Only those are logged.
$changes = [];
foreach ($new as $field => $value) {
    $old = in_array($field, ['min_order_cents', 'prep_minutes'], true) ? (int) $restaurant[$field] : (string) $restaurant[$field];
    if ($old !== $value) {
        $changes[$field] = ['from' => $old, 'to' => $value];
    }
}

if ($changes !== []) {
    $stmt = db()->prepare(
        'UPDATE restaurants
         SET name = ?, cuisine = ?, description = ?, phone = ?, min_order_cents = ?, prep_minutes = ?
         WHERE id = ?'
    );
    $stmt->execute([
        $new['name'], $new['cuisine'], $new['description'], $new['phone'],
        $new['min_order_cents'], $new['prep_minutes'], $restaurant['id'],
    ]);
    log_activity($user['id'], 'merchant', 'restaurant_updated', 'restaurant', $restaurant['id'], $changes);
}

json_response(['ok' => true, 'changed' => array_keys($changes)]);