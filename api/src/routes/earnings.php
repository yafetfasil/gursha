<?php
declare(strict_types=1);

// GET /api/earnings?week=YYYY-MM-DD: one week (Monday to Sunday) of earnings, per day.

$user = require_user(['merchant', 'rider']);
[$type, $accountId] = earnings_account($user);

$start = week_start(requested_date('week'));
$end = $start->modify('+7 days');

$stmt = db()->prepare(
    "SELECT order_id, amount_cents, kind, created_at FROM ledger_entries
     WHERE account_type = ? AND account_id = ? AND kind <> 'payout' AND created_at >= ? AND created_at < ?"
);
$stmt->execute([$type, $accountId, utc_string($start), utc_string($end)]);

$days = [];
for ($i = 0; $i < 7; $i++) {
    $days[$start->modify("+$i days")->format('Y-m-d')] = ['count' => 0, 'cents' => 0];
}
$earnedOrders = [];
foreach ($stmt as $row) {
    $day = to_local($row['created_at'])->format('Y-m-d');
    $days[$day]['cents'] += (int) $row['amount_cents'];
    if ($row['kind'] === EARNING_KINDS[$type] && (int) $row['amount_cents'] > 0) {
        $days[$day]['count']++;
        $earnedOrders[] = (int) $row['order_id'];
    }
}

$total = array_sum(array_column($days, 'cents'));
$response = [
    'role'        => $type,
    'week_start'  => $start->format('Y-m-d'),
    'week_end'    => $end->modify('-1 day')->format('Y-m-d'),
    'total_cents' => $total,
    'count'       => count($earnedOrders),
    'days'        => array_map(fn(string $date, array $day): array => ['date' => $date] + $day, array_keys($days), $days),
];

// Merchants see where their share comes from: food sales minus the platform's commission (BR-75).
if ($type === 'merchant') {
    $sales = 0;
    $commission = 0;
    if ($earnedOrders !== []) {
        $stmt = db()->prepare(
            'SELECT COALESCE(SUM(subtotal_cents), 0), COALESCE(SUM(commission_cents), 0) FROM orders
             WHERE id IN (' . implode(',', array_fill(0, count($earnedOrders), '?')) . ')'
        );
        $stmt->execute($earnedOrders);
        [$sales, $commission] = array_map('intval', $stmt->fetch(PDO::FETCH_NUM));
    }
    $response['sales_cents'] = $sales;
    $response['commission_cents'] = $commission;
    $response['adjustment_cents'] = $total - ($sales - $commission);
}

$first = first_entry($type, $accountId);
$thisWeek = week_start(new DateTimeImmutable('now', local_tz()));
$response['has_previous'] = $first !== null && week_start($first) < $start;
$response['has_next'] = $start < $thisWeek;

json_response($response);