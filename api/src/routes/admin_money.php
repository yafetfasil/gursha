<?php
declare(strict_types=1);

// GET /api/admin/money: where the money is now, the payout that is due, and past runs.

require_user(['admin']);
$pdo = db();

$held = (int) $pdo->query(
    "SELECT COALESCE(SUM(total_cents), 0) FROM orders
     WHERE status IN ('placed', 'preparing', 'ready', 'picked_up') AND payment_status = 'paid'"
)->fetchColumn();

$balances = ['merchant' => 0, 'rider' => 0];
$stmt = $pdo->query(
    "SELECT account_type, SUM(owed) FROM (
        SELECT account_type, account_id, SUM(amount_cents) AS owed FROM ledger_entries
        WHERE account_type IN ('merchant', 'rider') GROUP BY account_type, account_id
     ) b WHERE owed > 0 GROUP BY account_type"
);
foreach ($stmt->fetchAll(PDO::FETCH_NUM) as [$type, $sum]) {
    $balances[$type] = (int) $sum;
}

$platform = (int) $pdo->query("SELECT COALESCE(SUM(amount_cents), 0) FROM ledger_entries WHERE account_type = 'platform'")->fetchColumn();
$paidOut = (int) $pdo->query("SELECT COALESCE(SUM(amount_cents), 0) FROM ledger_entries WHERE account_type = 'bank'")->fetchColumn();

$due = payout_due_week();
$weekStart = $due['week_start']->format('Y-m-d');
$stmt = $pdo->prepare(
    "SELECT r.accounts_paid, r.total_cents, u.name, DATE_FORMAT(r.created_at, '%Y-%m-%dT%H:%i:%sZ') AS at
     FROM payout_runs r JOIN users u ON u.id = r.created_by WHERE r.week_start = ?"
);
$stmt->execute([$weekStart]);
$done = $stmt->fetch();

$runs = $pdo->query(
    "SELECT r.week_start, r.accounts_paid, r.total_cents, u.name, DATE_FORMAT(r.created_at, '%Y-%m-%dT%H:%i:%sZ') AS at
     FROM payout_runs r JOIN users u ON u.id = r.created_by ORDER BY r.week_start DESC LIMIT 12"
)->fetchAll();

json_response([
    'held_cents'       => $held,
    'owed_merchants'   => $balances['merchant'],
    'owed_riders'      => $balances['rider'],
    'commission_cents' => $platform - $held,
    'paid_out_cents'   => $paidOut,
    'due' => [
        'week_start' => $weekStart,
        'week_end'   => $due['cutoff']->modify('-1 day')->format('Y-m-d'),
        'done'       => $done === false ? null : [
            'accounts_paid' => (int) $done['accounts_paid'],
            'total_cents'   => (int) $done['total_cents'],
            'by'            => $done['name'],
            'at'            => $done['at'],
        ],
        'accounts'   => $done === false ? payout_amounts($pdo, utc_string($due['cutoff'])) : [],
    ],
    'runs' => array_map(fn(array $run): array => [
        'week_start'    => $run['week_start'],
        'accounts_paid' => (int) $run['accounts_paid'],
        'total_cents'   => (int) $run['total_cents'],
        'by'            => $run['name'],
        'at'            => $run['at'],
    ], $runs),
]);