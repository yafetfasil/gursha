<?php
declare(strict_types=1);

// GET /api/orders: the customer's order history, newest first, with whether a problem can still
// be reported (delivered less than 24 hours ago and no report yet, BR-81).

$user = require_user(['customer']);

$stmt = db()->prepare(
    "SELECT o.ref_code, o.status, o.total_cents, r.name AS restaurant_name,
            DATE_FORMAT(o.created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_iso,
            (SELECT SUM(i.quantity) FROM order_items i WHERE i.order_id = o.id) AS items,
            (o.status = 'delivered'
             AND NOT EXISTS (SELECT 1 FROM problem_reports p WHERE p.order_id = o.id)
             AND EXISTS (SELECT 1 FROM order_status_history h WHERE h.order_id = o.id AND h.status = 'delivered'
                         AND h.changed_at > NOW() - INTERVAL 24 HOUR)) AS can_report
     FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
     WHERE o.customer_id = ?
     ORDER BY o.id DESC
     LIMIT 50"
);
$stmt->execute([$user['id']]);

$orders = array_map(fn(array $row): array => [
    'ref'         => $row['ref_code'],
    'status'      => $row['status'],
    'restaurant'  => $row['restaurant_name'],
    'total_cents' => (int) $row['total_cents'],
    'items'       => (int) $row['items'],
    'created_at'  => $row['created_iso'],
    'can_report'  => (bool) $row['can_report'],
], $stmt->fetchAll());

json_response(['orders' => $orders]);