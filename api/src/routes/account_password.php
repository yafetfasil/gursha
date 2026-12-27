<?php
declare(strict_types=1);

// POST /api/account/password {current, new}: the logged-in user chooses a new password. Also the
// only thing that works after a reset, until the temporary password is replaced (BR-94).
// Every other session of the account ends; this one continues with a fresh session id.

$user = current_user();
if ($user === null) {
    json_response(['error' => 'Please log in first.'], 401);
}

$current = input('current', false);
$new = input('new', false);

$stmt = db()->prepare('SELECT password_hash, session_epoch FROM users WHERE id = ?');
$stmt->execute([$user['id']]);
$row = $stmt->fetch();
if (!password_verify($current, $row['password_hash'])) {
    log_activity($user['id'], $user['role'], 'password_change_failed', 'user', $user['id']);
    json_response(['error' => 'Your current password is not right.'], 422);
}
if (mb_strlen($new) < 10 || mb_strlen($new) > 256) {
    json_response(['error' => 'Your new password needs at least 10 characters.'], 422);
}
if (hash_equals($current, $new)) {
    json_response(['error' => 'Choose a password different from the current one.'], 422);
}

$epoch = (int) $row['session_epoch'] + 1;
db()->prepare(
    'UPDATE users SET password_hash = ?, must_change_password = 0, temp_password_expires_at = NULL, session_epoch = ? WHERE id = ?'
)->execute([password_hash($new, PASSWORD_ARGON2ID), $epoch, $user['id']]);
begin_user_session($user['id'], $epoch);
log_activity($user['id'], $user['role'], 'password_changed', 'user', $user['id']);
notify_password_changed($user['email'], $user['name']);

json_response(['ok' => true, 'redirect' => home_page_for($user['role'], $user['status'])]);