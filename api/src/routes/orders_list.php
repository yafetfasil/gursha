<?php
declare(strict_types=1);

// GET /api/orders: the customer's order history, newest first.

$user = require_user(['customer']);

$stmt = db()->prepare(
    "SELECT o.ref_code, o.status, o.total_cents, r.name AS restaurant_name, r.image_path AS restaurant_image,
            DATE_FORMAT(o.created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_iso,
            (SELECT SUM(i.quantity) FROM order_items i WHERE i.order_id = o.id) AS items
     FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
     WHERE o.customer_id = ?
     ORDER BY o.id DESC
     LIMIT 50"
);
$stmt->execute([$user['id']]);

$orders = array_map(fn(array $row): array => [
    'ref'              => $row['ref_code'],
    'status'           => $row['status'],
    'restaurant'       => $row['restaurant_name'],
    'restaurant_image' => $row['restaurant_image'],
    'total_cents'      => (int) $row['total_cents'],
    'items'            => (int) $row['items'],
    'created_at'       => $row['created_iso'],
], $stmt->fetchAll());

json_response(['orders' => $orders]);