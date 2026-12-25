<?php
declare(strict_types=1);

// POST /api/admin/applications/{userId}/approve (BR-8, BR-18).
// The account becomes active; a merchant's restaurant becomes Live.

$admin = require_user(['admin']);
$userId = (int) $params[0];

$pdo = db();
$pdo->beginTransaction();

// "AND status = 'pending'" makes this safe against double clicks and two admins at once:
// only the first request changes a row; any later one finds nothing to change.
$stmt = $pdo->prepare(
    "UPDATE users SET status = 'active', status_reason = NULL, reviewed_by = ?, reviewed_at = NOW()
     WHERE id = ? AND status = 'pending' AND role IN ('merchant', 'rider')"
);
$stmt->execute([$admin['id'], $userId]);
if ($stmt->rowCount() === 0) {
    $pdo->rollBack();
    json_response(['error' => 'This application was already reviewed, or does not exist.'], 409);
}

$stmt = $pdo->prepare("UPDATE restaurants SET status = 'live' WHERE owner_id = ? AND status = 'pending'");
$stmt->execute([$userId]);

log_activity($admin['id'], 'admin', 'application_approved', 'user', $userId);
$pdo->commit();

json_response(['ok' => true]);