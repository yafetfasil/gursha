<?php
declare(strict_types=1);

// POST /api/password-reset/request {email}: emails a one-time link to choose a new password.
// The answer is the same whether or not the email has an account, and every request takes at
// least RESET_MIN_SECONDS, so neither the text nor the timing shows who is registered.
// Admin accounts are never reset by email.

const RESET_MAX_PER_EMAIL = 3;
const RESET_MAX_PER_IP = 10;
const RESET_MIN_SECONDS = 3.0;

$started = microtime(true);

$email = mb_strtolower(input('email'));
if (mb_strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    json_response(['error' => 'Please enter a valid email address.'], 422);
}
$ip = client_ip() ?? '';
$emailHash = hash('sha256', $email);

$pdo = db();
$pdo->exec('DELETE FROM password_reset_requests WHERE requested_at < NOW() - INTERVAL 1 DAY');
$pdo->exec('DELETE FROM password_resets WHERE expires_at < NOW() - INTERVAL 1 DAY');

$stmt = $pdo->prepare(
    'SELECT COALESCE(SUM(email_hash = ?), 0) AS by_email, COALESCE(SUM(ip = ?), 0) AS by_ip
     FROM password_reset_requests
     WHERE requested_at > NOW() - INTERVAL 1 HOUR'
);
$stmt->execute([$emailHash, $ip]);
$recent = $stmt->fetch();
if ((int) $recent['by_email'] >= RESET_MAX_PER_EMAIL || (int) $recent['by_ip'] >= RESET_MAX_PER_IP) {
    json_response(['error' => 'Too many reset requests. Please wait an hour and try again.'], 429);
}
$pdo->prepare('INSERT INTO password_reset_requests (email_hash, ip) VALUES (?, ?)')->execute([$emailHash, $ip]);

$stmt = $pdo->prepare('SELECT id, name, role, status FROM users WHERE email = ?');
$stmt->execute([$email]);
$user = $stmt->fetch();

if ($user === false) {
    log_activity(null, null, 'password_reset_unknown_email');
} else {
    $userId = (int) $user['id'];
    $refusal = match (true) {
        $user['role'] === 'admin'        => 'admin',
        $user['status'] === 'suspended'  => 'suspended',
        !mail_deliverable($email)        => 'undeliverable',
        default                          => null,
    };
    if ($refusal !== null) {
        log_activity($userId, $user['role'], 'password_reset_refused', 'user', $userId, ['reason' => $refusal]);
    } else {
        // 32 random bytes; only the hash is stored. A new link replaces any older unused one.
        $token = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $token);
        $pdo->beginTransaction();
        $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL')->execute([$userId]);
        $pdo->prepare(
            'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL ' . PASSWORD_RESET_MINUTES . ' MINUTE)'
        )->execute([$userId, $tokenHash]);
        $pdo->commit();

        try {
            send_reset_email($email, $user['name'], $token);
            log_activity($userId, $user['role'], 'password_reset_requested', 'user', $userId);
        } catch (MailError $e) {
            error_log('Reset email failed: ' . $e->getMessage());
            $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE token_hash = ?')->execute([$tokenHash]);
            log_activity($userId, $user['role'], 'password_reset_email_failed', 'user', $userId);
        }
    }
}

$left = RESET_MIN_SECONDS - (microtime(true) - $started);
if ($left > 0) {
    usleep((int) round($left * 1000000));
}
json_response(['ok' => true]);