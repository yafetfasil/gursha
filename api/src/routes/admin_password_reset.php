<?php
declare(strict_types=1);

// POST /api/admin/users/{id}/reset-password (BR-92 to BR-94): the fallback for someone who can no
// longer open their email (the normal way is the emailed link, admin_reset_link.php).
// The admin first confirms the person through the phone number already on the account. The
// temporary password is random, shown once, valid for 24 hours and must be replaced at the
// next login. Every session of that account ends at once (session_epoch + 1), and the reset is
// logged. The admin never chooses or learns the user's own password.

$admin = require_user(['admin']);
$userId = (int) $params[0];

$stmt = db()->prepare('SELECT id, name, role, status FROM users WHERE id = ?');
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

$temporary = random_password();
db()->prepare(
    'UPDATE users SET password_hash = ?, must_change_password = 1, temp_password_expires_at = NOW() + INTERVAL 24 HOUR,
                      session_epoch = session_epoch + 1
     WHERE id = ?'
)->execute([password_hash($temporary, PASSWORD_ARGON2ID), $userId]);
log_activity($admin['id'], 'admin', 'password_reset', 'user', $userId);

json_response(['ok' => true, 'temporary_password' => $temporary, 'expires_hours' => 24]);