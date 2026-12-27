<?php
declare(strict_types=1);

// POST /api/admin/payouts {week_start}: runs the weekly payout (BR-80, simulated bank transfers).
// The page sends the week it showed, so an out-of-date page cannot pay a different week. The
// unique week in payout_runs makes a second run for the same week fail, even from two admins at once.
// Each payment is a balanced movement: the account goes down, the "bank" (money leaving) goes up.

$admin = require_user(['admin']);
$due = payout_due_week();
$weekStart = $due['week_start']->format('Y-m-d');

if (input('week_start') !== $weekStart) {
    json_response(['error' => 'This page is out of date. Refresh to see the payout that is due now.'], 409);
}

$cutoffUtc = utc_string($due['cutoff']);
$pdo = db();
$pdo->beginTransaction();
try {
    $amounts = payout_amounts($pdo, $cutoffUtc);
    $total = array_sum(array_column($amounts, 'cents'));
    try {
        $pdo->prepare(
            'INSERT INTO payout_runs (week_start, cutoff_at, accounts_paid, total_cents, created_by) VALUES (?, ?, ?, ?, ?)'
        )->execute([$weekStart, $cutoffUtc, count($amounts), $total, $admin['id']]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            $pdo->rollBack();
            json_response(['error' => 'The payout for this week has already been run.'], 409);
        }
        throw $e;
    }
    $runId = (int) $pdo->lastInsertId();
    foreach ($amounts as $account) {
        ledger_move($pdo, null, 'payout', [
            [$account['type'], $account['id'], -$account['cents']],
            ['bank', null, $account['cents']],
        ], $admin['id'], $runId);
    }
    log_activity($admin['id'], 'admin', 'payout_run', 'payout_run', $runId, [
        'week_start' => $weekStart, 'accounts' => count($amounts), 'total_cents' => $total,
    ]);
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_response(['ok' => true, 'accounts_paid' => count($amounts), 'total_cents' => $total]);