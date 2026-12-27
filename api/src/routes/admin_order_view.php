<?php
declare(strict_types=1);

// GET /api/admin/orders/{ref}: one order with its lines, timeline, money and the actions allowed now.

require_user(['admin']);
$order = admin_order($params[0]);
$orderId = (int) $order['id'];

$stmt = db()->prepare('SELECT id, name_snapshot, unit_price_cents, quantity FROM order_items WHERE order_id = ? ORDER BY id');
$stmt->execute([$orderId]);
$lines = array_map(fn(array $row): array => [
    'id'         => (int) $row['id'],
    'name'       => $row['name_snapshot'],
    'quantity'   => (int) $row['quantity'],
    'line_cents' => (int) $row['unit_price_cents'] * (int) $row['quantity'],
], $stmt->fetchAll());

$stmt = db()->prepare(
    "SELECT h.status, h.changed_by_role, h.note, u.name, DATE_FORMAT(h.changed_at, '%Y-%m-%dT%H:%i:%sZ') AS at
     FROM order_status_history h LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.order_id = ? ORDER BY h.id"
);
$stmt->execute([$orderId]);
$history = array_map(fn(array $row): array => [
    'status' => $row['status'],
    'role'   => $row['changed_by_role'],
    'name'   => $row['name'],
    'note'   => $row['note'],
    'at'     => $row['at'],
], $stmt->fetchAll());

$stmt = db()->prepare(
    "SELECT kind, account_type, amount_cents, DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS at
     FROM ledger_entries WHERE order_id = ? ORDER BY id"
);
$stmt->execute([$orderId]);
$ledger = array_map(fn(array $row): array => [
    'kind'    => $row['kind'],
    'account' => $row['account_type'],
    'cents'   => (int) $row['amount_cents'],
    'at'      => $row['at'],
], $stmt->fetchAll());

// The order's entries in the activity log, so a report can be judged against what really happened.
$stmt = db()->prepare(
    "SELECT a.action, a.actor_role, u.name, a.details, DATE_FORMAT(a.created_at, '%Y-%m-%dT%H:%i:%sZ') AS at
     FROM activity_log a LEFT JOIN users u ON u.id = a.actor_id
     WHERE a.target_type = 'order' AND a.target_id = ? ORDER BY a.id"
);
$stmt->execute([$orderId]);
$activity = array_map(fn(array $row): array => [
    'action'  => $row['action'],
    'role'    => $row['actor_role'],
    'name'    => $row['name'],
    'details' => $row['details'] === null ? null : json_decode($row['details'], true),
    'at'      => $row['at'],
], $stmt->fetchAll());

$report = problem_report($orderId);

$status = $order['status'];
$next = admin_next_status($status);
// Picked up needs a rider who has the order; an admin never invents one.
if ($next === 'picked_up' && $order['rider_id'] === null) {
    $next = null;
}

json_response([
    'ref'              => $order['ref_code'],
    'status'           => $status,
    'created_at'       => $order['created_iso'],
    'restaurant'       => ['name' => $order['restaurant_name'], 'phone' => $order['restaurant_phone']],
    'customer'         => ['name' => $order['customer_name'], 'email' => $order['customer_email'], 'phone' => $order['phone']],
    'rider'            => $order['rider_name'],
    'address_line'     => trim($order['address_line'] . ', ' . $order['postcode'] . ' ' . $order['city']),
    'rider_notes'      => $order['rider_notes'],
    'lines'            => $lines,
    'subtotal_cents'   => (int) $order['subtotal_cents'],
    'fee_cents'        => (int) $order['delivery_fee_cents'],
    'commission_cents' => (int) $order['commission_cents'],
    'total_cents'      => (int) $order['total_cents'],
    'payment_status'   => $order['payment_status'],
    'reject_reason'    => $order['reject_reason'],
    'cancel_reason'    => $order['cancel_reason'],
    'history'          => $history,
    'ledger'           => $ledger,
    'activity'         => $activity,
    'report'           => $report,
    'report_payer'     => $report === null ? null : problem_default_payer($report['kind']),
    'refundable_cents' => refundable_cents(db(), $orderId, (int) $order['total_cents']),
    'actions'          => [
        'next'         => $next,
        'needs_rider'  => $status === 'ready' && $order['rider_id'] === null,
        'can_cancel'   => in_array($status, ['placed', 'preparing', 'ready', 'picked_up'], true),
        'can_release'  => in_array($status, ['preparing', 'ready'], true) && $order['rider_id'] !== null,
    ],
]);