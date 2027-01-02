<?php
declare(strict_types=1);

// POST /api/admin/users/{id}/reopen: a rejected application goes back to the review queue
// (a second chance after a support contact). The old reason is cleared.

$admin = require_user(['admin']);
$userId = (int) $params[0];

$stmt = db()->prepare(
    "UPDATE users SET status = 'pending', status_reason = NULL, reviewed_by = NULL, reviewed_at = NULL
     WHERE id = ? AND status = 'rejected' AND role IN ('merchant', 'rider')"
);
$stmt->execute([$userId]);
if ($stmt->rowCount() === 0) {
    json_response(['error' => 'Only a rejected application can be reopened.'], 409);
}

log_activity($admin['id'], 'admin', 'application_reopened', 'user', $userId);

json_response(['ok' => true]);
