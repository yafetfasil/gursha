<?php
declare(strict_types=1);

const MAX_FAILS_PER_EMAIL = 5;
const MAX_FAILS_PER_IP = 20;

function record_attempt(string $email, ?string $ip, bool $success): void
{
    $stmt = db()->prepare('INSERT INTO login_attempts (email, ip, success) VALUES (?, ?, ?)');
    $stmt->execute([$email, $ip ?? '', $success ? 1 : 0]);
}

function login_failed(string $email, ?string $ip, ?int $userId): never
{
    record_attempt($email, $ip, false);
    log_activity($userId, null, 'login_failed', 'user', $userId, ['email' => $email]);
    json_response(['error' => 'Email or password is incorrect.'], 401);
}

$email    = mb_strtolower(input('email'));
$password = input('password', false);
$ip       = client_ip();

$stmt = db()->prepare(
    'SELECT COALESCE(SUM(email = ?), 0) AS by_email, COALESCE(SUM(ip = ?), 0) AS by_ip
     FROM login_attempts
     WHERE success = 0 AND attempted_at > NOW() - INTERVAL 15 MINUTE'
);
$stmt->execute([$email, $ip ?? '']);
$recent = $stmt->fetch();
if ((int) $recent['by_email'] >= MAX_FAILS_PER_EMAIL || (int) $recent['by_ip'] >= MAX_FAILS_PER_IP) {
    json_response(['error' => 'Too many attempts. Please wait 15 minutes and try again.'], 429);
}

$stmt = db()->prepare(
    'SELECT id, name, role, status, password_hash, must_change_password FROM users WHERE email = ?'
);
$stmt->execute([$email]);
$user = $stmt->fetch();

if ($user === false) {
    password_hash($password, PASSWORD_ARGON2ID);
    login_failed($email, $ip, null);
}
if (!password_verify($password, $user['password_hash'])) {
    login_failed($email, $ip, (int) $user['id']);
}
if ($user['status'] === 'suspended') {
    log_activity((int) $user['id'], $user['role'], 'login_blocked', 'user', (int) $user['id']);
    json_response(['error' => 'This account is not active. Please contact support.'], 403);
}

start_session();
session_regenerate_id(true);
unset($_SESSION['csrf']);
$_SESSION['user_id'] = (int) $user['id'];
$_SESSION['last_seen'] = time();

// A guest's freshly chosen address wins; otherwise the saved one is loaded (BR-62).
if ($user['role'] === 'customer') {
    $delivery = delivery_location();
    if ($delivery !== null) {
        save_customer_address((int) $user['id'], $delivery);
    } elseif (($saved = saved_address((int) $user['id'])) !== null) {
        $_SESSION['delivery'] = delivery_from_saved($saved);
    }
}

record_attempt($email, $ip, true);
log_activity((int) $user['id'], $user['role'], 'login', 'user', (int) $user['id']);

json_response([
    'ok' => true,
    'user' => ['name' => $user['name'], 'role' => $user['role'], 'status' => $user['status']],
    'must_change_password' => (bool) $user['must_change_password'],
    'redirect' => home_page_for($user['role'], $user['status']),
]);