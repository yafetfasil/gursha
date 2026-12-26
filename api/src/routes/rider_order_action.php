<?php
declare(strict_types=1);

// POST /api/rider/orders/{ref}/claim|release|picked-up|delivered
// BR-53: claiming is one atomic update. BR-54: one active delivery per rider. BR-55: release before pickup.
// BR-42: picked up only once Ready, then delivered. BR-75/78: on delivery the held payment is split in
// the same transaction: merchant gets food total minus commission, rider gets the fee, platform keeps
// the commission.

$user = require_user(['rider']);
[$ref, $action] = $params;
$riderId = (int) $user['id'];

$orderIdByRef = function (string $ref): ?int {
    $stmt = db()->prepare('SELECT id FROM orders WHERE ref_code = ?');
    $stmt->execute([$ref]);
    $id = $stmt->fetchColumn();
    return $id === false ? null : (int) $id;
};

if ($action === 'claim') {
    $pdo = db();
    $pdo->beginTransaction();
    try {
        // Locks the rider's own row so two claims sent at once by the same rider run one after the other.
        $pdo->prepare('UPDATE rider_profiles SET is_online = is_online WHERE user_id = ?')->execute([$riderId]);
        $stmt = $pdo->prepare('SELECT is_online FROM rider_profiles WHERE user_id = ?');
        $stmt->execute([$riderId]);
        if (!(bool) $stmt->fetchColumn()) {
            $pdo->rollBack();
            json_response(['error' => 'Go online to take orders.'], 409);
        }
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM orders WHERE rider_id = ? AND status IN ('preparing', 'ready', 'picked_up')");
        $stmt->execute([$riderId]);
        if ((int) $stmt->fetchColumn() > 0) {
            $pdo->rollBack();
            json_response(['error' => 'Finish your current delivery first.'], 409);
        }
        $stmt = $pdo->prepare(
            "UPDATE orders SET rider_id = ? WHERE ref_code = ? AND rider_id IS NULL AND status IN ('preparing', 'ready')"
        );
        $stmt->execute([$riderId, $ref]);
        if ($stmt->rowCount() === 0) {
            $pdo->rollBack();
            json_response(['error' => 'Another rider has just taken this order, or it is no longer available.'], 409);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
    log_activity($riderId, 'rider', 'order_claimed', 'order', $orderIdByRef($ref));
    json_response(['ok' => true]);
}

if ($action === 'release') {
    $stmt = db()->prepare(
        "UPDATE orders SET rider_id = NULL WHERE ref_code = ? AND rider_id = ? AND status IN ('preparing', 'ready')"
    );
    $stmt->execute([$ref, $riderId]);
    if ($stmt->rowCount() === 0) {
        json_response(['error' => 'Only an order you have not picked up yet can be released.'], 409);
    }
    log_activity($riderId, 'rider', 'order_released', 'order', $orderIdByRef($ref));
    json_response(['ok' => true]);
}

$steps = [
    'picked-up' => ['from' => 'ready', 'to' => 'picked_up', 'log' => 'order_picked_up',
                    'refused' => 'You can pick up the order once the restaurant marks it ready.'],
    'delivered' => ['from' => 'picked_up', 'to' => 'delivered', 'log' => 'order_delivered',
                    'refused' => 'Mark the order as picked up first.'],
];
$step = $steps[$action];

$stmt = db()->prepare(
    'SELECT o.id, o.subtotal_cents, o.commission_cents, o.delivery_fee_cents, r.owner_id
     FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
     WHERE o.ref_code = ? AND o.rider_id = ?'
);
$stmt->execute([$ref, $riderId]);
$order = $stmt->fetch();
if ($order === false) {
    json_response(['error' => 'Order not found.'], 404);
}
$orderId = (int) $order['id'];

$pdo = db();
$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare('UPDATE orders SET status = ? WHERE id = ? AND rider_id = ? AND status = ?');
    $stmt->execute([$step['to'], $orderId, $riderId, $step['from']]);
    if ($stmt->rowCount() === 0) {
        $pdo->rollBack();
        json_response(['error' => $step['refused']], 409);
    }
    record_status($pdo, $orderId, $step['to'], $riderId, 'rider');

    $earning = null;
    if ($action === 'delivered') {
        $merchantShare = (int) $order['subtotal_cents'] - (int) $order['commission_cents'];
        $earning = (int) $order['delivery_fee_cents'];
        ledger_move($pdo, $orderId, 'merchant_share', [
            ['platform', null, -$merchantShare],
            ['merchant', (int) $order['owner_id'], $merchantShare],
        ], $riderId);
        ledger_move($pdo, $orderId, 'rider_fee', [
            ['platform', null, -$earning],
            ['rider', $riderId, $earning],
        ], $riderId);
    }

    log_activity($riderId, 'rider', $step['log'], 'order', $orderId);
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_response(['ok' => true, 'status' => $step['to'], 'earning_cents' => $earning]);