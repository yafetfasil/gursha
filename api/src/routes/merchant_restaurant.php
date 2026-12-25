<?php
declare(strict_types=1);

// GET /api/merchant/restaurant: the merchant's own restaurant, for the dashboard.

[$user, $restaurant] = require_merchant();

$stmt = db()->prepare(
    'SELECT COUNT(*) FROM menu_items WHERE restaurant_id = ? AND is_available = 1 AND is_archived = 0'
);
$stmt->execute([$restaurant['id']]);
$availableDishes = (int) $stmt->fetchColumn();

$stmt = db()->prepare(
    "SELECT weekday, TIME_FORMAT(opens_at, '%H:%i') AS opens, TIME_FORMAT(closes_at, '%H:%i') AS closes
     FROM opening_hours WHERE restaurant_id = ? ORDER BY weekday, opens_at"
);
$stmt->execute([$restaurant['id']]);
$hours = array_map(function (array $row): array {
    return ['weekday' => (int) $row['weekday'], 'opens' => $row['opens'], 'closes' => $row['closes']];
}, $stmt->fetchAll());

json_response([
    'restaurant' => [
        'name'            => $restaurant['name'],
        'description'     => $restaurant['description'],
        'cuisine'         => $restaurant['cuisine'],
        'image'           => $restaurant['image_path'],
        'address'         => $restaurant['address'],
        'phone'           => $restaurant['phone'],
        'min_order_cents' => (int) $restaurant['min_order_cents'],
        'prep_minutes'    => (int) $restaurant['prep_minutes'],
        'status'          => $restaurant['status'],
        'is_paused'       => (bool) $restaurant['is_paused'],
        'available_dishes'=> $availableDishes,
    ],
    'hours'    => $hours,
    'cuisines' => CUISINES,
]);