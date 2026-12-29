<?php
declare(strict_types=1);

// POST /api/password-reset/confirm {token, password}: sets a new password from an emailed link.
// The link works once and for PASSWORD_RESET_MINUTES; every session of the account ends.

$token = input('token');
$password = input('password', false);
$invalid = 'This reset link has expired or was already used. Ask for a new one.';

if (preg_match('/^[a-f0-9]{64}$/', $token) !== 1) {
    json_response(['error' => $invalid], 400);
}
if (mb_strlen($password) < PASSWORD_MIN || mb_strlen($password) > PASSWORD_MAX) {
    json_response(['error' => password_problem($password)], 422);
}

$pdo = db();
$stmt = $pdo->prepare(
    'SELECT r.id, r.user_id, u.name, u.email, u.role, u.status
     FROM password_resets r JOIN users u ON u.id = r.user_id
     WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > NOW()'
);
$stmt->execute([hash('sha256', $token)]);
$reset = $stmt->fetch();
if ($reset === false || $reset['role'] === 'admin' || $reset['status'] === 'suspended') {
    json_response(['error' => $invalid], 400);
}
$problem = password_problem($password, [$reset['name'], $reset['email']]);
if ($problem !== null) {
    json_response(['error' => $problem], 422);
}
$userId = (int) $reset['user_id'];
$hash = password_hash($password, PASSWORD_ARGON2ID);

$pdo->beginTransaction();
// Claiming the link first makes a second use of the same link fail, even at the same moment.
$claim = $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE id = ? AND used_at IS NULL');
$claim->execute([(int) $reset['id']]);
if ($claim->rowCount() !== 1) {
    $pdo->rollBack();
    json_response(['error' => $invalid], 400);
}
$pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL')->execute([$userId]);
$pdo->prepare(
    'UPDATE users SET password_hash = ?, must_change_password = 0, temp_password_expires_at = NULL, session_epoch = session_epoch + 1 WHERE id = ?'
)->execute([$hash, $userId]);
log_activity($userId, $reset['role'], 'password_reset_completed', 'user', $userId);
$pdo->commit();

notify_password_changed($reset['email'], $reset['name']);

json_response(['ok' => true]);