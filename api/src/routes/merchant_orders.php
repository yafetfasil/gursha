<?php
declare(strict_types=1);

// GET /api/merchant/orders: the restaurant's active orders (BR-39 to BR-41).
// BR-49: the merchant sees the customer's first name and the lines, never address, phone or location.

[$user, $restaurant] = require_merchant();

$stmt = db()->prepare(
    "SELECT o.id, o.ref_code, o.status, o.subtotal_cents, u.name, rider.name AS rider_name,
            TIMESTAMPDIFF(MINUTE, o.created_at, NOW()) AS minutes_ago
     FROM orders o JOIN users u ON u.id = o.customer_id
     LEFT JOIN users rider ON rider.id = o.rider_id
     WHERE o.restaurant_id = ? AND o.status IN ('placed', 'preparing', 'ready')
     ORDER BY o.created_at"
);
$stmt->execute([$restaurant['id']]);
$orders = [];
foreach ($stmt as $row) {
    $orders[(int) $row['id']] = [
        'ref'            => $row['ref_code'],
        'status'         => $row['status'],
        'first_name'     => explode(' ', trim($row['name']))[0],
        'rider'          => $row['rider_name'] === null ? null : explode(' ', trim($row['rider_name']))[0],
        'minutes_ago'    => (int) $row['minutes_ago'],
        'subtotal_cents' => (int) $row['subtotal_cents'],
        'lines'          => [],
    ];
}

if ($orders !== []) {
    $ids = array_keys($orders);
    $stmt = db()->prepare(
        'SELECT order_id, name_snapshot, quantity FROM order_items
         WHERE order_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ') ORDER BY id'
    );
    $stmt->execute($ids);
    foreach ($stmt as $row) {
        $orders[(int) $row['order_id']]['lines'][] = ['name' => $row['name_snapshot'], 'quantity' => (int) $row['quantity']];
    }
}

json_response(['orders' => array_values($orders)]);