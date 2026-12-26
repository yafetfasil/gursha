<?php
declare(strict_types=1);

// GET /api/statement?month=YYYY-MM: balance waiting for the weekly payout (BR-80), what was paid
// in the month, and the month's weeks and payouts. Payouts pay the whole balance, so everything
// earned before the latest payout is paid and everything after it is pending.

$user = require_user(['merchant', 'rider']);
[$type, $accountId] = earnings_account($user);

$monthStart = requested_date('month', true)->modify('first day of this month')->setTime(0, 0);
$monthEnd = $monthStart->modify('first day of next month');

$stmt = db()->prepare('SELECT COALESCE(SUM(amount_cents), 0) FROM ledger_entries WHERE account_type = ? AND account_id = ?');
$stmt->execute([$type, $accountId]);
$balance = (int) $stmt->fetchColumn();

$stmt = db()->prepare("SELECT MAX(created_at) FROM ledger_entries WHERE account_type = ? AND account_id = ? AND kind = 'payout'");
$stmt->execute([$type, $accountId]);
$lastPayout = $stmt->fetchColumn() ?: null;

$stmt = db()->prepare(
    'SELECT amount_cents, kind, created_at FROM ledger_entries
     WHERE account_type = ? AND account_id = ? AND created_at >= ? AND created_at < ?
     ORDER BY created_at, id'
);
$stmt->execute([$type, $accountId, utc_string($monthStart), utc_string($monthEnd)]);

$weeks = [];
$payouts = [];
$paidInMonth = 0;
foreach ($stmt as $row) {
    $amount = (int) $row['amount_cents'];
    $local = to_local($row['created_at']);
    if ($row['kind'] === 'payout') {
        $paidInMonth -= $amount;
        $payouts[] = ['type' => 'payout', 'date' => $local->format('Y-m-d'), 'cents' => $amount, 'sort' => $local->format('c')];
        continue;
    }
    $key = week_start($local)->format('Y-m-d');
    $weeks[$key] ??= ['type' => 'week', 'week_start' => $key, 'cents' => 0, 'pending' => false, 'sort' => $key . 'T00:00:00'];
    $weeks[$key]['cents'] += $amount;
    if ($lastPayout === null || $row['created_at'] > $lastPayout) {
        $weeks[$key]['pending'] = true;
    }
}

$entries = array_merge(array_values($weeks), $payouts);
usort($entries, fn(array $a, array $b): int => strcmp($b['sort'], $a['sort']));
$entries = array_map(function (array $entry): array {
    unset($entry['sort']);
    return $entry;
}, $entries);

$first = first_entry($type, $accountId);
$thisMonth = (new DateTimeImmutable('now', local_tz()))->modify('first day of this month')->setTime(0, 0);

json_response([
    'role'           => $type,
    'month'          => $monthStart->format('Y-m'),
    'balance_cents'  => $balance,
    'paid_cents'     => $paidInMonth,
    'entries'        => $entries,
    'has_previous'   => $first !== null && $first < $monthStart,
    'has_next'       => $monthStart < $thisMonth,
]);