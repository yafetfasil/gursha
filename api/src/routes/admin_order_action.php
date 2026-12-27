<?php
declare(strict_types=1);

// POST /api/admin/orders/{ref}/advance|cancel|release (BR-42 to BR-44).
// advance: one step forward from the status the admin saw (sent as "from"), race-safe like the
//   merchant and rider buttons. Delivered splits the payment exactly as a rider's delivery does.
// cancel: before delivery, with a reason; the customer is refunded in full (BR-45, BR-76).
// release: takes the order off a rider before pickup so another rider can claim it.

$admin = require_user(['admin']);
[$ref, $action] = $params;
$adminId = (int) $admin['id'];
$order = admin_order($ref);
$orderId = (int) $order['id'];

$pdo = db();
$pdo->beginTransaction();
try {
    if ($action === 'advance') {
        $from = input('from');
        $to = admin_next_status($from);
        if ($from !== $order['status'] || $to === null) {
            $pdo->rollBack();
            json_response(['error' => 'This order has moved on since you opened it. Refresh to see its current status.'], 409);
        }
        if ($to === 'picked_up' && $order['rider_id'] === null) {
            $pdo->rollBack();
            json_response(['error' => 'No rider has this order yet, so it cannot be picked up.'], 409);
        }
        $stmt = $pdo->prepare('UPDATE orders SET status = ? WHERE id = ? AND status = ?');
        $stmt->execute([$to, $orderId, $from]);
        if ($stmt->rowCount() === 0) {
            $pdo->rollBack();
            json_response(['error' => 'This order has moved on since you opened it. Refresh to see its current status.'], 409);
        }
        record_status($pdo, $orderId, $to, $adminId, 'admin', 'Moved on by support');
        if ($to === 'delivered') {
            settle_delivery($pdo, $order, $adminId);
        }
        log_activity($adminId, 'admin', 'order_advanced', 'order', $orderId, ['from' => $from, 'to' => $to]);
    } elseif ($action === 'cancel') {
        $reason = trim(input('reason'));
        if (mb_strlen($reason) < 5 || mb_strlen($reason) > 255) {
            $pdo->rollBack();
            json_response(['error' => 'Give a reason the customer will understand (5 to 255 characters).'], 422);
        }
        $stmt = $pdo->prepare(
            "UPDATE orders SET status = 'cancelled', cancel_reason = ?, payment_status = 'refunded'
             WHERE id = ? AND status IN ('placed', 'preparing', 'ready', 'picked_up')"
        );
        $stmt->execute([$reason, $orderId]);
        if ($stmt->rowCount() === 0) {
            $pdo->rollBack();
            json_response(['error' => 'Only an order that has not been delivered or ended can be cancelled.'], 409);
        }
        record_status($pdo, $orderId, 'cancelled', $adminId, 'admin', $reason);
        refund_order($pdo, $orderId, (int) $order['customer_id'], (int) $order['total_cents'], $adminId);
        log_activity($adminId, 'admin', 'order_cancelled', 'order', $orderId, ['reason' => $reason, 'was' => $order['status']]);
    } else {
        $stmt = $pdo->prepare(
            "UPDATE orders SET rider_id = NULL WHERE id = ? AND rider_id IS NOT NULL AND status IN ('preparing', 'ready')"
        );
        $stmt->execute([$orderId]);
        if ($stmt->rowCount() === 0) {
            $pdo->rollBack();
            json_response(['error' => 'Only a rider who has not picked the order up yet can be released.'], 409);
        }
        log_activity($adminId, 'admin', 'order_rider_released', 'order', $orderId, ['rider_id' => (int) $order['rider_id']]);
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_response(['ok' => true]);