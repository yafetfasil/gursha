<?php
declare(strict_types=1);

// GET /api/orders/{ref}: tracking data for the customer's own order (BR-46, BR-47, BR-48).

$user = require_user(['customer']);
$order = customer_order($user['id'], $params[0]);
$orderId = (int) $order['id'];

$stmt = db()->prepare(
    "SELECT status, DATE_FORMAT(changed_at, '%Y-%m-%dT%H:%i:%sZ') AS at
     FROM order_status_history WHERE order_id = ? ORDER BY id"
);
$stmt->execute([$orderId]);
$steps = [];
foreach ($stmt as $row) {
    $steps[$row['status']] = $row['at'];
}

$stmt = db()->prepare('SELECT name_snapshot, unit_price_cents, quantity FROM order_items WHERE order_id = ? ORDER BY id');
$stmt->execute([$orderId]);
$lines = array_map(fn(array $row): array => [
    'name'       => $row['name_snapshot'],
    'quantity'   => (int) $row['quantity'],
    'line_cents' => (int) $row['unit_price_cents'] * (int) $row['quantity'],
], $stmt->fetchAll());

$rider = null;
if ($order['rider_id'] !== null && in_array($order['status'], ['picked_up', 'delivered'], true)) {
    $stmt = db()->prepare('SELECT name FROM users WHERE id = ?');
    $stmt->execute([$order['rider_id']]);
    $rider = explode(' ', trim((string) $stmt->fetchColumn()))[0] ?: null;
}

$etaMinutes = (int) $order['prep_minutes']
    + (int) ceil((int) $order['distance_m'] / RIDER_METRES_PER_MINUTE)
    + PICKUP_BUFFER_MINUTES;

json_response([
    'ref'            => $order['ref_code'],
    'status'         => $order['status'],
    'restaurant'     => ['id' => (int) $order['restaurant_id'], 'name' => $order['restaurant_name']],
    'created_at'     => $order['created_iso'],
    'eta_minutes'    => $etaMinutes,
    'steps'          => $steps,
    'lines'          => $lines,
    'subtotal_cents' => (int) $order['subtotal_cents'],
    'fee_cents'      => (int) $order['delivery_fee_cents'],
    'total_cents'    => (int) $order['total_cents'],
    'distance_m'     => (int) $order['distance_m'],
    'address_line'   => $order['address_line'],
    'payment_status' => $order['payment_status'],
    'reject_reason'  => $order['reject_reason'],
    'cancel_reason'  => $order['cancel_reason'],
    'rider'          => $rider,
    'can_cancel'     => $order['status'] === 'placed',
]);