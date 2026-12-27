<?php
declare(strict_types=1);

// Weekly payouts (BR-80). A run pays each merchant and rider what they earned before the cut-off
// (Monday 00:00 local time, so the click time never changes the amounts) minus what earlier runs
// already paid them. Only positive amounts are paid.

const PAYOUT_ROLES = ['merchant', 'rider'];

// The week that can be paid now: last Monday to Sunday, cut off at this week's Monday 00:00.
function payout_due_week(): array
{
    $cutoff = week_start(new DateTimeImmutable('now', local_tz()));
    return ['week_start' => $cutoff->modify('-7 days'), 'cutoff' => $cutoff];
}

// [[account_type, account_id, name, cents], ...] owed for everything earned before $cutoffUtc.
function payout_amounts(PDO $pdo, string $cutoffUtc): array
{
    $stmt = $pdo->prepare(
        "SELECT l.account_type, l.account_id, u.name, r.name AS restaurant,
                SUM(CASE WHEN l.kind = 'payout' OR l.created_at < ? THEN l.amount_cents ELSE 0 END) AS owed
         FROM ledger_entries l
         JOIN users u ON u.id = l.account_id
         LEFT JOIN restaurants r ON r.owner_id = u.id
         WHERE l.account_type IN ('merchant', 'rider')
         GROUP BY l.account_type, l.account_id, u.name, r.name
         HAVING owed > 0
         ORDER BY l.account_type, u.name"
    );
    $stmt->execute([$cutoffUtc]);
    return array_map(fn(array $row): array => [
        'type'  => $row['account_type'],
        'id'    => (int) $row['account_id'],
        'name'  => $row['account_type'] === 'merchant' && $row['restaurant'] ? $row['restaurant'] : $row['name'],
        'cents' => (int) $row['owed'],
    ], $stmt->fetchAll());
}

// The cut-off of the latest run (UTC string), or null before the first run.
function latest_payout_cutoff(): ?string
{
    $cutoff = db()->query('SELECT MAX(cutoff_at) FROM payout_runs')->fetchColumn();
    return $cutoff ?: null;
}