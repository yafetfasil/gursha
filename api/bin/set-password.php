<?php
declare(strict_types=1);

// Gives an existing account a new random password, used for the seeded restaurant owners after a
// database rebuild. Every session of that account ends.
//
// Run on vm-api, inside the API container:
//   sudo docker compose exec api php /var/www/api/bin/set-password.php merchant.habesha@example.com
//
// The password is generated here and printed ONCE. Store it in your password manager.
// This file lives outside api/public, so the web server can never run it.

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/../src/db.php';
require __DIR__ . '/../src/log.php';

$email = mb_strtolower(trim($argv[1] ?? ''));
if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    fwrite(STDERR, "Usage: php set-password.php name@example.com\n");
    exit(1);
}

$stmt = db()->prepare('SELECT id FROM users WHERE email = ?');
$stmt->execute([$email]);
$id = $stmt->fetchColumn();
if ($id === false) {
    fwrite(STDERR, "No account with the email $email.\n");
    exit(1);
}
$id = (int) $id;

// 18 random bytes -> 24 URL-safe characters (about 144 bits of randomness).
$password = rtrim(strtr(base64_encode(random_bytes(18)), '+/', '-_'), '=');

db()->prepare(
    'UPDATE users SET password_hash = ?, must_change_password = FALSE, temp_password_expires_at = NULL,
     session_epoch = session_epoch + 1 WHERE id = ?'
)->execute([password_hash($password, PASSWORD_ARGON2ID), $id]);
log_activity(null, 'system', 'password_set_by_script', 'user', $id);

echo "New password for $email (shown only now, store it in your password manager): $password\n";