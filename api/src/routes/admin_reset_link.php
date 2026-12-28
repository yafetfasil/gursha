<?php
declare(strict_types=1);

// POST /api/admin/users/{id}/reset-link: support emails the person a one-time link to choose a new
// password, the same link as "Forgot password" (30 minutes, works once). The admin never sees it.

$admin = require_user(['admin']);
$userId = (int) $params[0];

$stmt = db()->prepare('SELECT id, name, email, role, status FROM users WHERE id = ?');
$stmt->execute([$userId]);
$target = $stmt->fetch();
if ($target === false) {
    json_response(['error' => 'Account not found.'], 404);
}
if ($target['role'] === 'admin') {
    json_response(['error' => 'Admin passwords are not reset here; use the server script.'], 403);
}
if ($target['status'] === 'suspended') {
    json_response(['error' => 'Reactivate the account before resetting its password.'], 409);
}
if (!mail_deliverable($target['email'])) {
    json_response(['error' => 'Email cannot reach this address. Use a temporary password instead.'], 422);
}

try {
    issue_reset_link($userId, $target['email'], $target['name']);
} catch (MailError $e) {
    error_log('Admin reset email failed: ' . $e->getMessage());
    json_response(['error' => 'The email could not be sent. Try again, or use a temporary password.'], 502);
}
log_activity($admin['id'], 'admin', 'password_reset_link_sent', 'user', $userId);

json_response(['ok' => true, 'email' => $target['email'], 'minutes' => PASSWORD_RESET_MINUTES]);