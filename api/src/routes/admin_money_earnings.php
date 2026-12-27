<?php
declare(strict_types=1);

// GET /api/admin/money/earnings?week=YYYY-MM-DD: the platform's commission per day for one week,
// with each order behind it. Commission counts on the day the order was delivered.

require_user(['admin']);

$start = week_start(requested_date('week'));
$end = $start->modify('+7 days');

$stmt = db()->prepare(
    "SELECT l.created_at, o.ref_code, o.commission_cents, r.name AS restaurant
     FROM ledger_entries l
     JOIN orders o ON o.id = l.order_id
     JOIN restaurants r ON r.id = o.restaurant_id
     WHERE l.kind = 'merchant_share' AND l.account_type = 'merchant' AND l.amount_cents > 0
       AND l.created_at >= ? AND l.created_at < ?
     ORDER BY l.created_at, l.id"
);
$stmt->execute([utc_string($start), utc_string($end)]);

$days = [];
for ($i = 0; $i < 7; $i++) {
    $days[$start->modify("+$i days")->format('Y-m-d')] = ['count' => 0, 'cents' => 0, 'entries' => []];
}
foreach ($stmt as $row) {
    $local = to_local($row['created_at']);
    $day = $local->format('Y-m-d');
    $days[$day]['count']++;
    $days[$day]['cents'] += (int) $row['commission_cents'];
    $days[$day]['entries'][] = [
        'time'  => $local->format('H:i'),
        'ref'   => $row['ref_code'],
        'kind'  => $row['restaurant'],
        'cents' => (int) $row['commission_cents'],
    ];
}

$first = db()->query("SELECT MIN(created_at) FROM ledger_entries WHERE kind = 'merchant_share'")->fetchColumn();
$thisWeek = week_start(new DateTimeImmutable('now', local_tz()));

json_response([
    'role'         => 'platform',
    'week_start'   => $start->format('Y-m-d'),
    'week_end'     => $end->modify('-1 day')->format('Y-m-d'),
    'total_cents'  => array_sum(array_column($days, 'cents')),
    'count'        => array_sum(array_column($days, 'count')),
    'days'         => array_map(fn(string $date, array $day): array => ['date' => $date] + $day, array_keys($days), $days),
    'has_previous' => $first !== false && $first !== null && week_start(to_local((string) $first)) < $start,
    'has_next'     => $start < $thisWeek,
]);