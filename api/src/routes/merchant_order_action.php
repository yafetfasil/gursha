<?php
declare(strict_types=1);

// POST /api/merchant/orders/{ref}/accept|reject|ready
// BR-39: accept (placed -> preparing) or reject with a reason (placed -> rejected, full refund, BR-45/76).
// BR-41: mark ready (preparing -> ready). BR-43: one step at a time, anything else is 409.

const REJECT_REASONS = [
    'sold_out'     => 'A dish is sold out',
    'too_busy'     => 'The restaurant is too busy',
    'closing_soon' => 'The restaurant is closing soon',
];
const TRANSITIONS = [
    'accept' => ['from' => 'placed', 'to' => 'preparing', 'log' => 'order_accepted'],
    'reject' => ['from' => 'placed', 'to' => 'rejected', 'log' => 'order_rejected'],
    'ready'  => ['from' => 'preparing', 'to' => 'ready', 'log' => 'order_ready'],
];

[$user, $restaurant] = require_merchant();
[$ref, $action] = $params;
$step = TRANSITIONS[$action];

$reason = null;
if ($action === 'reject') {
    $code = input('reason');
    if (!isset(REJECT_REASONS[$code])) {
        json_response(['error' => 'Choose why you are rejecting the order.'], 422);
    }
    $reason = REJECT_REASONS[$code];
}

$pdo = db();
$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare('SELECT id, customer_id, total_cents FROM orders WHERE ref_code = ? AND restaurant_id = ?');
    $stmt->execute([$ref, $restaurant['id']]);
    $order = $stmt->fetch();
    if ($order === false) {
        $pdo->rollBack();
        json_response(['error' => 'Order not found.'], 404);
    }
    $orderId = (int) $order['id'];

    $stmt = $pdo->prepare(
        $action === 'reject'
            ? "UPDATE orders SET status = 'rejected', reject_reason = ?, payment_status = 'refunded' WHERE id = ? AND status = 'placed'"
            : 'UPDATE orders SET status = ? WHERE id = ? AND status = ?'
    );
    $stmt->execute($action === 'reject' ? [$reason, $orderId] : [$step['to'], $orderId, $step['from']]);
    if ($stmt->rowCount() === 0) {
        $pdo->rollBack();
        json_response(['error' => 'This order has already moved on. Refresh to see its current status.'], 409);
    }

    record_status($pdo, $orderId, $step['to'], $user['id'], 'merchant', $reason);

    if ($action === 'reject') {
        $total = (int) $order['total_cents'];
        ledger_move($pdo, $orderId, 'refund', [
            ['platform', null, -$total],
            ['customer', (int) $order['customer_id'], $total],
        ], $user['id']);
    }

    log_activity($user['id'], 'merchant', $step['log'], 'order', $orderId, $reason === null ? null : ['reason' => $reason]);
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_response(['ok' => true, 'status' => $step['to']]);