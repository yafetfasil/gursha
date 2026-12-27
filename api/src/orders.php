<?php
declare(strict_types=1);

// Order references, status history and ledger rows.

const ORDER_REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ORDER_REF_LENGTH = 5;

// Public reference without look-alike characters (no 0/O, 1/I).
function new_order_ref(): string
{
    $ref = '';
    for ($i = 0; $i < ORDER_REF_LENGTH; $i++) {
        $ref .= ORDER_REF_ALPHABET[random_int(0, strlen(ORDER_REF_ALPHABET) - 1)];
    }
    return $ref;
}

function record_status(PDO $pdo, int $orderId, string $status, ?int $userId, string $role, ?string $note = null): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO order_status_history (order_id, status, changed_by, changed_by_role, note) VALUES (?, ?, ?, ?, ?)'
    );
    $stmt->execute([$orderId, $status, $userId, $role, $note]);
}

// One money movement = rows that sum to zero. $rows: [[account_type, account_id, amount_cents], ...]
function ledger_move(PDO $pdo, ?int $orderId, string $kind, array $rows, ?int $createdBy, ?int $payoutRunId = null): void
{
    if (array_sum(array_column($rows, 2)) !== 0) {
        throw new LogicException('Ledger movement does not balance');
    }
    $stmt = $pdo->prepare(
        'INSERT INTO ledger_entries (order_id, account_type, account_id, amount_cents, kind, payout_run_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    foreach ($rows as [$type, $accountId, $amount]) {
        $stmt->execute([$orderId, $type, $accountId, $amount, $kind, $payoutRunId, $createdBy]);
    }
}

const ORDER_STEPS = ['placed', 'preparing', 'ready', 'picked_up', 'delivered'];

// BR-45/76: the held payment goes back to the customer in full.
function refund_order(PDO $pdo, int $orderId, int $customerId, int $totalCents, ?int $by): void
{
    ledger_move($pdo, $orderId, 'refund', [
        ['platform', null, -$totalCents],
        ['customer', $customerId, $totalCents],
    ], $by);
}

// BR-75/78: on delivery the held payment is split in the caller's transaction: the merchant gets
// the food total minus commission, the rider the delivery fee, the platform keeps the commission.
function settle_delivery(PDO $pdo, array $order, ?int $by): int
{
    $merchantShare = (int) $order['subtotal_cents'] - (int) $order['commission_cents'];
    $fee = (int) $order['delivery_fee_cents'];
    ledger_move($pdo, (int) $order['id'], 'merchant_share', [
        ['platform', null, -$merchantShare],
        ['merchant', (int) $order['owner_id'], $merchantShare],
    ], $by);
    ledger_move($pdo, (int) $order['id'], 'rider_fee', [
        ['platform', null, -$fee],
        ['rider', (int) $order['rider_id'], $fee],
    ], $by);
    return $fee;
}

// The logged-in customer's own order by reference; anyone else's is simply not found.
function customer_order(int $customerId, string $ref): array
{
    $stmt = db()->prepare(
        "SELECT o.*, r.name AS restaurant_name, r.prep_minutes,
                DATE_FORMAT(o.created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_iso
         FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
         WHERE o.ref_code = ? AND o.customer_id = ?"
    );
    $stmt->execute([$ref, $customerId]);
    $order = $stmt->fetch();
    if ($order === false) {
        json_response(['error' => 'Order not found.'], 404);
    }
    return $order;
}