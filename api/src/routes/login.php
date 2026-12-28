<?php
declare(strict_types=1);

const MAX_FAILS_PER_EMAIL = 5;
const MAX_FAILS_PER_IP = 20;

function record_attempt(string $email, ?string $ip, bool $success): void
{
    $stmt = db()->prepare('INSERT INTO login_attempts (email, ip, success) VALUES (?, ?, ?)');
    $stmt->execute([$email, $ip ?? '', $success ? 1 : 0]);
}

// Wrong passwords are only counted; the log gets one entry when an email or a network is locked out.
function login_failed(string $email, ?string $ip, ?int $userId): never
{
    record_attempt($email, $ip, false);
    $stmt = db()->prepare(
        'SELECT COALESCE(SUM(email = ?), 0) AS by_email, COALESCE(SUM(ip = ?), 0) AS by_ip
         FROM login_attempts
         WHERE success = 0 AND attempted_at > NOW() - INTERVAL 15 MINUTE'
    );
    $stmt->execute([$email, $ip ?? '']);
    $fails = $stmt->fetch();
    if ((int) $fails['by_email'] === MAX_FAILS_PER_EMAIL || (int) $fails['by_ip'] === MAX_FAILS_PER_IP) {
        log_activity(null, 'system', 'login_locked', $userId === null ? null : 'user', $userId,
            ['by' => (int) $fails['by_email'] === MAX_FAILS_PER_EMAIL ? 'email' : 'network']);
    }
    json_response(['error' => 'Email or password is incorrect.'], 401);
}

$email    = mb_strtolower(input('email'));
$password = input('password', false);
$ip       = client_ip();

// Security records are kept 30 days (privacy page).
db()->exec('DELETE FROM login_attempts WHERE attempted_at < NOW() - INTERVAL 30 DAY');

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
    'SELECT id, name, role, status, password_hash, must_change_password, session_epoch,
            temp_password_expires_at IS NOT NULL AND temp_password_expires_at < NOW() AS temp_expired
     FROM users WHERE email = ?'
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

// BR-93: a temporary password from a reset works for 24 hours only.
if ((bool) $user['must_change_password'] && (bool) $user['temp_expired']) {
    log_activity((int) $user['id'], $user['role'], 'login_temp_password_expired', 'user', (int) $user['id']);
    json_response(['error' => 'This temporary password has expired. Contact support for a new one.'], 403);
}

begin_user_session((int) $user['id'], (int) $user['session_epoch']);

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

json_response([
    'ok' => true,
    'user' => ['name' => $user['name'], 'role' => $user['role'], 'status' => $user['status']],
    'must_change_password' => (bool) $user['must_change_password'],
    'redirect' => (bool) $user['must_change_password'] ? 'change-password.html' : home_page_for($user['role'], $user['status']),
]);