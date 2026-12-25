<?php
declare(strict_types=1);

// Creates an admin account. Admins never sign up on the website: they exist only from this script.
//
// Run on vm-api, inside the API container:
//   sudo docker compose exec api php /var/www/api/bin/create-admin.php "Full Name" admin@example.com
//
// The password is generated here and printed ONCE. Store it in your password manager.
// This file lives outside api/public, so the web server can never run it.

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/../src/db.php';
require __DIR__ . '/../src/log.php';

$name  = trim($argv[1] ?? '');
$email = mb_strtolower(trim($argv[2] ?? ''));

if ($name === '' || mb_strlen($name) > 100 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    fwrite(STDERR, "Usage: php create-admin.php \"Full Name\" admin@example.com\n");
    exit(1);
}

// 18 random bytes -> 24 URL-safe characters (about 144 bits of randomness).
$password = rtrim(strtr(base64_encode(random_bytes(18)), '+/', '-_'), '=');

try {
    $stmt = db()->prepare(
        "INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')"
    );
    $stmt->execute([$name, $email, password_hash($password, PASSWORD_ARGON2ID)]);
} catch (PDOException $e) {
    if ((int) $e->errorInfo[1] === 1062) {
        fwrite(STDERR, "An account with that email already exists.\n");
        exit(1);
    }
    throw $e;
}
$id = (int) db()->lastInsertId();
log_activity(null, 'system', 'admin_created', 'user', $id);

echo "Admin #$id created for $email\n";
echo "Password (shown only now, store it in your password manager): $password\n";
