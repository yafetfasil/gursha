<?php
declare(strict_types=1);

// GET /api/earnings?week=YYYY-MM-DD: one week (Monday to Sunday) of earnings per day, with every
// ledger row behind each day (BR-79). Merchants also see the week's declined and cancelled orders.

$user = require_user(['merchant', 'rider']);
[$type, $accountId] = earnings_account($user);

$start = week_start(requested_date('week'));
$end = $start->modify('+7 days');

$stmt = db()->prepare(
    "SELECT l.order_id, l.amount_cents, l.kind, l.created_at, o.ref_code
     FROM ledger_entries l LEFT JOIN orders o ON o.id = l.order_id
     WHERE l.account_type = ? AND l.account_id = ? AND l.kind <> 'payout' AND l.created_at >= ? AND l.created_at < ?
     ORDER BY l.created_at, l.id"
);
$stmt->execute([$type, $accountId, utc_string($start), utc_string($end)]);

$days = [];
for ($i = 0; $i < 7; $i++) {
    $days[$start->modify("+$i days")->format('Y-m-d')] = ['count' => 0, 'cents' => 0, 'entries' => []];
}
$earnedOrders = [];
foreach ($stmt as $row) {
    $local = to_local($row['created_at']);
    $day = $local->format('Y-m-d');
    $days[$day]['cents'] += (int) $row['amount_cents'];
    $days[$day]['entries'][] = [
        'time'  => $local->format('H:i'),
        'ref'   => $row['ref_code'],
        'kind'  => $row['kind'],
        'cents' => (int) $row['amount_cents'],
    ];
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
    $stmt = db()->prepare(
        "SELECT o.ref_code, o.status, o.created_at FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
         WHERE r.owner_id = ? AND o.status IN ('rejected', 'cancelled') AND o.created_at >= ? AND o.created_at < ?
         ORDER BY o.created_at"
    );
    $stmt->execute([$accountId, utc_string($start), utc_string($end)]);
    foreach ($stmt as $row) {
        $local = to_local($row['created_at']);
        $response['days'][(int) $local->format('N') - 1]['entries'][] = [
            'time'  => $local->format('H:i'),
            'ref'   => $row['ref_code'],
            'kind'  => $row['status'],
            'cents' => 0,
        ];
    }
    foreach ($response['days'] as &$day) {
        usort($day['entries'], fn(array $a, array $b): int => strcmp($a['time'], $b['time']));
    }
    unset($day);
    $response['sales_cents'] = $sales;
    $response['commission_cents'] = $commission;
    $response['adjustment_cents'] = $total - ($sales - $commission);
}

$first = first_entry($type, $accountId);
$thisWeek = week_start(new DateTimeImmutable('now', local_tz()));
$response['has_previous'] = $first !== null && week_start($first) < $start;
$response['has_next'] = $start < $thisWeek;

json_response($response);