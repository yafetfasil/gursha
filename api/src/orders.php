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

// Problems after delivery (BR-81 to BR-86).
const PROBLEM_KINDS = [
    'missing'     => 'Something was missing',
    'wrong'       => 'Wrong item',
    'damaged'     => 'Damaged or spilled',
    'not_arrived' => 'Never arrived',
];
const PROBLEM_WINDOW_HOURS = 24;

// BR-83/84: missing or wrong items were the restaurant's mistake; damage or loss after pickup is
// carried by the platform, never by the rider.
function problem_default_payer(string $kind): string
{
    return in_array($kind, ['missing', 'wrong'], true) ? 'merchant' : 'platform';
}

// BR-85: what can still be refunded on an order (paid minus every refund so far).
function refundable_cents(PDO $pdo, int $orderId, int $totalCents): int
{
    $stmt = $pdo->prepare("SELECT COALESCE(SUM(amount_cents), 0) FROM ledger_entries WHERE order_id = ? AND account_type = 'customer' AND kind = 'refund'");
    $stmt->execute([$orderId]);
    return max(0, $totalCents - (int) $stmt->fetchColumn());
}

function problem_report(int $orderId): ?array
{
    $stmt = db()->prepare(
        "SELECT kind, description, affected_items, status, refund_cents, paid_by, decision_note,
                DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_iso,
                DATE_FORMAT(resolved_at, '%Y-%m-%dT%H:%i:%sZ') AS resolved_iso
         FROM problem_reports WHERE order_id = ?"
    );
    $stmt->execute([$orderId]);
    $row = $stmt->fetch();
    if ($row === false) {
        return null;
    }
    $photos = db()->prepare(
        'SELECT p.file_name FROM problem_photos p JOIN problem_reports r ON r.id = p.report_id WHERE r.order_id = ? ORDER BY p.id'
    );
    $photos->execute([$orderId]);
    return [
        'photos'         => array_map(fn(string $name): string => '/api/problem-photos/' . $name, $photos->fetchAll(PDO::FETCH_COLUMN)),
        'kind'           => $row['kind'],
        'kind_text'      => PROBLEM_KINDS[$row['kind']],
        'description'    => $row['description'],
        'affected_items' => array_map('intval', json_decode((string) ($row['affected_items'] ?? '[]'), true) ?: []),
        'status'         => $row['status'],
        'refund_cents'   => $row['refund_cents'] === null ? null : (int) $row['refund_cents'],
        'paid_by'        => $row['paid_by'],
        'decision_note'  => $row['decision_note'],
        'created_at'     => $row['created_iso'],
        'resolved_at'    => $row['resolved_iso'],
    ];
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