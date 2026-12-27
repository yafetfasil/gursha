<?php
declare(strict_types=1);

// GET /api/admin/dashboard: today's orders by status, sales and commission, waiting applications
// and Placed orders not accepted within 10 minutes (BR-40). "Today" is the local day.

require_user(['admin']);

const LATE_AFTER_MINUTES = 10;

$dayStart = (new DateTimeImmutable('now', local_tz()))->setTime(0, 0);
$from = utc_string($dayStart);
$to = utc_string($dayStart->modify('+1 day'));

$statuses = array_fill_keys(['placed', 'preparing', 'ready', 'picked_up', 'delivered', 'rejected', 'cancelled'], 0);
$stmt = db()->prepare('SELECT status, COUNT(*) AS n FROM orders WHERE created_at >= ? AND created_at < ? GROUP BY status');
$stmt->execute([$from, $to]);
foreach ($stmt as $row) {
    $statuses[$row['status']] = (int) $row['n'];
}

// Sales: what customers paid for today's orders that were not declined or cancelled.
$stmt = db()->prepare(
    "SELECT COALESCE(SUM(total_cents), 0) FROM orders
     WHERE created_at >= ? AND created_at < ? AND status NOT IN ('rejected', 'cancelled')"
);
$stmt->execute([$from, $to]);
$sales = (int) $stmt->fetchColumn();

// Commission is earned when an order is delivered, so it is read from today's merchant payouts.
$stmt = db()->prepare(
    "SELECT COALESCE(SUM(o.commission_cents), 0) FROM ledger_entries l JOIN orders o ON o.id = l.order_id
     WHERE l.kind = 'merchant_share' AND l.amount_cents > 0 AND l.created_at >= ? AND l.created_at < ?"
);
$stmt->execute([$from, $to]);
$commission = (int) $stmt->fetchColumn();

$applications = ['merchant' => 0, 'rider' => 0];
$stmt = db()->query("SELECT role, COUNT(*) AS n FROM users WHERE status = 'pending' AND role IN ('merchant', 'rider') GROUP BY role");
foreach ($stmt as $row) {
    $applications[$row['role']] = (int) $row['n'];
}

$stmt = db()->prepare(
    "SELECT o.ref_code, r.name AS restaurant, TIMESTAMPDIFF(MINUTE, o.created_at, NOW()) AS minutes
     FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
     WHERE o.status = 'placed' AND o.created_at < NOW() - INTERVAL ? MINUTE
     ORDER BY o.created_at
     LIMIT 50"
);
$stmt->execute([LATE_AFTER_MINUTES]);
$late = array_map(fn(array $row): array => [
    'ref'        => $row['ref_code'],
    'restaurant' => $row['restaurant'],
    'minutes'    => (int) $row['minutes'],
], $stmt->fetchAll());

$openProblems = (int) db()->query("SELECT COUNT(*) FROM problem_reports WHERE status = 'open'")->fetchColumn();

json_response([
    'open_problems'    => $openProblems,
    'orders'           => $statuses,
    'orders_total'     => array_sum($statuses),
    'sales_cents'      => $sales,
    'commission_cents' => $commission,
    'applications'     => $applications,
    'late_orders'      => $late,
    'late_after'       => LATE_AFTER_MINUTES,
]);