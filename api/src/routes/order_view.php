<?php
declare(strict_types=1);

// GET /api/orders/{ref}: tracking data for the customer's own order (BR-46, BR-47, BR-48), and
// whether a problem can still be reported (BR-81).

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

$stmt = db()->prepare('SELECT id, name_snapshot, unit_price_cents, quantity FROM order_items WHERE order_id = ? ORDER BY id');
$stmt->execute([$orderId]);
$lines = array_map(fn(array $row): array => [
    'id'         => (int) $row['id'],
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

$report = problem_report($orderId);
$canReport = false;
if ($order['status'] === 'delivered' && $report === null) {
    $stmt = db()->prepare(
        "SELECT TIMESTAMPDIFF(MINUTE, changed_at, NOW()) FROM order_status_history
         WHERE order_id = ? AND status = 'delivered' ORDER BY id DESC LIMIT 1"
    );
    $stmt->execute([$orderId]);
    $minutes = $stmt->fetchColumn();
    $canReport = $minutes !== false && (int) $minutes < PROBLEM_WINDOW_HOURS * 60;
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
    'can_report'     => $canReport,
    'problem_kinds'  => $canReport ? PROBLEM_KINDS : null,
    // The customer sees the decision, not who carried the cost.
    'report'         => $report === null ? null : [
        'kind_text'     => $report['kind_text'],
        'status'        => $report['status'],
        'refund_cents'  => $report['refund_cents'],
        'decision_note' => $report['decision_note'],
        'photos'        => $report['photos'],
    ],
]);