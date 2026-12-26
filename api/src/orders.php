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
function ledger_move(PDO $pdo, ?int $orderId, string $kind, array $rows, ?int $createdBy): void
{
    if (array_sum(array_column($rows, 2)) !== 0) {
        throw new LogicException('Ledger movement does not balance');
    }
    $stmt = $pdo->prepare(
        'INSERT INTO ledger_entries (order_id, account_type, account_id, amount_cents, kind, created_by) VALUES (?, ?, ?, ?, ?, ?)'
    );
    foreach ($rows as [$type, $accountId, $amount]) {
        $stmt->execute([$orderId, $type, $accountId, $amount, $kind, $createdBy]);
    }
}