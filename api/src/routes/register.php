<?php
declare(strict_types=1);

$name     = input('name');
$email    = mb_strtolower(input('email'));
$phone    = input('phone');
$password = input('password', false);

if ($name === '' || mb_strlen($name) > 100) {
    json_response(['error' => 'Please enter your name (up to 100 characters).'], 422);
}
if (mb_strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    json_response(['error' => 'Please enter a valid email address.'], 422);
}
if ($phone !== '') {
    $phone = italian_phone($phone) ?? json_response(['error' => PHONE_HELP . ' Or leave it empty.'], 422);
}
$problem = password_problem($password, [$name, $email]);
if ($problem !== null) {
    json_response(['error' => $problem], 422);
}

$hash = password_hash($password, PASSWORD_ARGON2ID);

$pdo = db();
$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare(
        'INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)'
    );
    $stmt->execute([$name, $email, $phone === '' ? null : $phone, $hash]);
    $userId = (int) $pdo->lastInsertId();

    $pdo->commit();
} catch (PDOException $e) {
    $pdo->rollBack();
    if ((int) $e->errorInfo[1] === 1062) {
        json_response(['error' => "This email can't be used. Try another, or log in."], 409);
    }
    throw $e;
}

json_response(['ok' => true], 201);