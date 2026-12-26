<?php
declare(strict_types=1);

// POST /api/applications/rider: a rider applies to join (BR-6). The account starts Pending.

const MAX_APPLICATIONS_PER_IP_PER_HOUR = 5;
const VEHICLES = ['bicycle', 'scooter', 'car'];

$stmt = db()->prepare(
    "SELECT COUNT(*) FROM activity_log
     WHERE action = 'application_submitted' AND ip = ? AND created_at > NOW() - INTERVAL 1 HOUR"
);
$stmt->execute([client_ip()]);
if ((int) $stmt->fetchColumn() >= MAX_APPLICATIONS_PER_IP_PER_HOUR) {
    json_response(['error' => 'Too many applications from this network. Please try again later.'], 429);
}

$name     = input('name');
$email    = mb_strtolower(input('email'));
$phone    = input('phone');
$password = input('password', false);
$vehicle  = input('vehicle');

if ($name === '' || mb_strlen($name) > 100) {
    json_response(['error' => 'Please enter your name (up to 100 characters).'], 422);
}
if (mb_strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    json_response(['error' => 'Please enter a valid email address.'], 422);
}
if (preg_match('/^\+?[0-9 ]{6,20}$/', $phone) !== 1) {
    json_response(['error' => 'Please enter a phone number we can reach you on.'], 422);
}
if (mb_strlen($password) < 10 || mb_strlen($password) > 256) {
    json_response(['error' => 'Your password needs at least 10 characters.'], 422);
}
if (!in_array($vehicle, VEHICLES, true)) {
    json_response(['error' => 'Choose how you will deliver: bicycle, scooter or car.'], 422);
}

$pdo = db();
$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare(
        "INSERT INTO users (name, email, phone, password_hash, role, status) VALUES (?, ?, ?, ?, 'rider', 'pending')"
    );
    $stmt->execute([$name, $email, $phone, password_hash($password, PASSWORD_ARGON2ID)]);
    $userId = (int) $pdo->lastInsertId();

    $pdo->prepare('INSERT INTO rider_profiles (user_id, vehicle) VALUES (?, ?)')->execute([$userId, $vehicle]);
    log_activity($userId, 'rider', 'application_submitted', 'user', $userId, ['vehicle' => $vehicle]);
    $pdo->commit();
} catch (PDOException $e) {
    $pdo->rollBack();
    if ((int) $e->errorInfo[1] === 1062) {
        json_response(['error' => "This email can't be used. Try another, or log in."], 409);
    }
    throw $e;
}

json_response(['ok' => true], 201);