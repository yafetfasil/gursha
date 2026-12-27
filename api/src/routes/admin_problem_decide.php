<?php
declare(strict_types=1);

// POST /api/admin/orders/{ref}/problem: the admin decides an open report (BR-82 to BR-85).
// decision=refund: mode=full, or mode=partial with items (order line ids) and/or include_fee=1;
//   paid_by=platform|merchant (BR-83/84). The amount is worked out here from the order, never sent
//   by the browser, and can never exceed what is still refundable (BR-85).
// decision=decline: with a reason the customer will see.

$admin = require_user(['admin']);
$order = admin_order($params[0]);
$orderId = (int) $order['id'];

$decision = input('decision');
if (!in_array($decision, ['refund', 'decline'], true)) {
    json_response(['error' => 'Choose refund or decline.'], 422);
}
$note = input('note');
if (mb_strlen($note) > 255 || ($decision === 'decline' && mb_strlen($note) < 5)) {
    json_response(['error' => $decision === 'decline'
        ? 'Give the customer a reason for declining (5 to 255 characters).'
        : 'The note can be up to 255 characters.'], 422);
}

$pdo = db();
$pdo->beginTransaction();
try {
    $refund = null;
    $paidBy = null;
    if ($decision === 'refund') {
        $paidBy = input('paid_by');
        if (!in_array($paidBy, ['platform', 'merchant'], true)) {
            $pdo->rollBack();
            json_response(['error' => 'Choose who pays the refund.'], 422);
        }
        $remaining = refundable_cents($pdo, $orderId, (int) $order['total_cents']);
        if (input('mode') === 'full') {
            $refund = $remaining;
        } else {
            $refund = 0;
            $ids = array_values(array_unique(array_filter(array_map('intval', explode(',', input('items'))))));
            if ($ids !== []) {
                $stmt = $pdo->prepare(
                    'SELECT COALESCE(SUM(unit_price_cents * quantity), 0), COUNT(*) FROM order_items
                     WHERE order_id = ? AND id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')'
                );
                $stmt->execute([$orderId, ...$ids]);
                [$sum, $found] = array_map('intval', $stmt->fetch(PDO::FETCH_NUM));
                if ($found !== count($ids)) {
                    $pdo->rollBack();
                    json_response(['error' => 'One of the chosen items is not on this order.'], 422);
                }
                $refund += $sum;
            }
            if (input('include_fee') === '1') {
                $refund += (int) $order['delivery_fee_cents'];
            }
            if ($refund === 0) {
                $pdo->rollBack();
                json_response(['error' => 'Choose the items and/or the delivery fee to refund.'], 422);
            }
        }
        if ($refund === 0 || $refund > $remaining) {
            $pdo->rollBack();
            json_response(['error' => 'That is more than can still be refunded on this order (' . number_format($remaining / 100, 2) . ' euros).'], 422);
        }
    }

    $stmt = $pdo->prepare(
        "UPDATE problem_reports SET status = ?, refund_cents = ?, paid_by = ?, decision_note = ?, resolved_by = ?, resolved_at = NOW()
         WHERE order_id = ? AND status = 'open'"
    );
    $stmt->execute([$decision === 'refund' ? 'refunded' : 'declined', $refund, $paidBy, $note === '' ? null : $note, $admin['id'], $orderId]);
    if ($stmt->rowCount() === 0) {
        $pdo->rollBack();
        json_response(['error' => 'There is no open report on this order. Refresh to see the decision.'], 409);
    }

    if ($decision === 'refund') {
        $payer = $paidBy === 'merchant' ? ['merchant', (int) $order['owner_id']] : ['platform', null];
        ledger_move($pdo, $orderId, 'refund', [
            [$payer[0], $payer[1], -$refund],
            ['customer', (int) $order['customer_id'], $refund],
        ], $admin['id']);
        $left = refundable_cents($pdo, $orderId, (int) $order['total_cents']);
        $pdo->prepare('UPDATE orders SET payment_status = ? WHERE id = ?')
            ->execute([$left === 0 ? 'refunded' : 'partly_refunded', $orderId]);
    }
    log_activity($admin['id'], 'admin', $decision === 'refund' ? 'problem_refunded' : 'problem_declined', 'order', $orderId,
        array_filter(['refund_cents' => $refund, 'paid_by' => $paidBy, 'note' => $note]));
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_response(['ok' => true, 'refund_cents' => $refund]);