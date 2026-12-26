<?php
declare(strict_types=1);

// POST /api/orders/{ref}/cancel: the customer cancels while the order is still Placed (BR-44),
// with a full refund in the same transaction (BR-45, BR-76, BR-78).

const CUSTOMER_CANCEL_REASON = 'Cancelled by you';

$user = require_user(['customer']);
$order = customer_order($user['id'], $params[0]);
$orderId = (int) $order['id'];

if ($order['status'] !== 'placed') {
    $messages = [
        'cancelled' => 'This order is already cancelled.',
        'rejected'  => 'The restaurant already declined this order, and it was refunded.',
    ];
    json_response(['error' => $messages[$order['status']] ?? 'The restaurant has already started on this order, so it can no longer be cancelled.'], 409);
}

$pdo = db();
$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare(
        "UPDATE orders SET status = 'cancelled', cancel_reason = ?, payment_status = 'refunded'
         WHERE id = ? AND status = 'placed'"
    );
    $stmt->execute([CUSTOMER_CANCEL_REASON, $orderId]);
    if ($stmt->rowCount() === 0) {
        $pdo->rollBack();
        json_response(['error' => 'The restaurant has already started on this order, so it can no longer be cancelled.'], 409);
    }
    record_status($pdo, $orderId, 'cancelled', $user['id'], 'customer', CUSTOMER_CANCEL_REASON);
    refund_order($pdo, $orderId, $user['id'], (int) $order['total_cents'], $user['id']);
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_response(['ok' => true]);