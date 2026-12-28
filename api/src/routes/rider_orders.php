<?php
declare(strict_types=1);

// GET /api/rider/orders: the rider's current delivery, or the orders they can claim.
// BR-50: customer details only for the rider's own active delivery, never the phone number.
// BR-52/72: available orders only while online, with areas (not exact addresses), distance and earnings;
// their map pins sit on the restaurant, never on the customer.

$user = require_user(['rider']);

$stmt = db()->prepare('SELECT is_online, lat, lng FROM rider_profiles WHERE user_id = ?');
$stmt->execute([$user['id']]);
$profile = $stmt->fetch() ?: ['is_online' => 0, 'lat' => null, 'lng' => null];

$stmt = db()->prepare(
    "SELECT o.id, o.ref_code, o.status, o.address_line, o.city, o.postcode, o.rider_notes,
            o.delivery_lat, o.delivery_lng, o.distance_m, o.delivery_fee_cents, u.name AS customer_name,
            r.name AS restaurant_name, r.address AS restaurant_address, r.lat AS restaurant_lat, r.lng AS restaurant_lng
     FROM orders o
     JOIN users u ON u.id = o.customer_id
     JOIN restaurants r ON r.id = o.restaurant_id
     WHERE o.rider_id = ? AND o.status IN ('preparing', 'ready', 'picked_up')
     LIMIT 1"
);
$stmt->execute([$user['id']]);
$row = $stmt->fetch();

$active = null;
if ($row !== false) {
    $stmt = db()->prepare('SELECT SUM(quantity) FROM order_items WHERE order_id = ?');
    $stmt->execute([$row['id']]);
    $active = [
        'ref'          => $row['ref_code'],
        'status'       => $row['status'],
        'earning_cents'=> (int) $row['delivery_fee_cents'],
        'distance_m'   => (int) $row['distance_m'],
        'items'        => (int) $stmt->fetchColumn(),
        'restaurant'   => [
            'name'    => $row['restaurant_name'],
            'address' => $row['restaurant_address'],
            'lat'     => (float) $row['restaurant_lat'],
            'lng'     => (float) $row['restaurant_lng'],
        ],
        'customer'     => [
            'first_name'   => explode(' ', trim($row['customer_name']))[0],
            'address_line' => $row['address_line'],
            'area'         => trim($row['postcode'] . ' ' . $row['city']),
            'notes'        => $row['rider_notes'],
            'lat'          => (float) $row['delivery_lat'],
            'lng'          => (float) $row['delivery_lng'],
        ],
    ];
}

$available = [];
if ($active === null && (bool) $profile['is_online'] && $profile['lat'] !== null) {
    $stmt = db()->query(
        "SELECT o.ref_code, o.status, o.city, o.postcode, o.distance_m, o.delivery_fee_cents,
                r.name AS restaurant_name, r.lat, r.lng,
                (SELECT SUM(i.quantity) FROM order_items i WHERE i.order_id = o.id) AS items
         FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
         WHERE o.rider_id IS NULL AND o.status IN ('preparing', 'ready')"
    );
    foreach ($stmt as $order) {
        $available[] = [
            'ref'            => $order['ref_code'],
            'status'         => $order['status'],
            'restaurant'     => $order['restaurant_name'],
            'dropoff_area'   => trim($order['postcode'] . ' ' . $order['city']),
            'distance_m'     => (int) $order['distance_m'],
            'pickup_m'       => (int) round(haversine_m((float) $profile['lat'], (float) $profile['lng'], (float) $order['lat'], (float) $order['lng'])),
            'lat'            => (float) $order['lat'],
            'lng'            => (float) $order['lng'],
            'earning_cents'  => (int) $order['delivery_fee_cents'],
            'items'          => (int) $order['items'],
        ];
    }
    usort($available, fn(array $a, array $b): int => $a['pickup_m'] <=> $b['pickup_m']);
}

json_response([
    'is_online' => (bool) $profile['is_online'],
    'active'    => $active,
    'available' => $available,
]);