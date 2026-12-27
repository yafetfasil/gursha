<?php
declare(strict_types=1);

// GET  /api/account: the logged-in user's own details, and their saved address (customers).
// POST /api/account {name, phone}: changes name and phone. The email is the login and is changed
// through support only.

$user = require_user(['customer', 'merchant', 'rider', 'admin']);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = db()->prepare("SELECT name, email, phone, role, DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_iso FROM users WHERE id = ?");
    $stmt->execute([$user['id']]);
    $account = $stmt->fetch();
    $saved = $user['role'] === 'customer' ? saved_address($user['id']) : null;
    json_response([
        'account' => [
            'name'           => $account['name'],
            'email'          => $account['email'],
            'phone'          => $account['phone'] ?? '',
            'role'           => $account['role'],
            'phone_required' => in_array($account['role'], ['merchant', 'rider'], true),
            'member_since'   => $account['created_iso'],
        ],
        'saved_address' => $saved === null ? null : $saved['label'],
    ]);
}

$name  = input('name');
$phone = input('phone');
$phoneRequired = in_array($user['role'], ['merchant', 'rider'], true);

if ($name === '' || mb_strlen($name) > 100) {
    json_response(['error' => 'Please enter your name (up to 100 characters).'], 422);
}
if ($phone === '' && $phoneRequired) {
    json_response(['error' => 'Partners and riders need a phone number support can reach.'], 422);
}
if ($phone !== '' && preg_match('/^\+?[0-9 ]{6,20}$/', $phone) !== 1) {
    json_response(['error' => 'Please enter a valid phone number' . ($phoneRequired ? '.' : ', or leave it empty.')], 422);
}

$stmt = db()->prepare('SELECT name, phone FROM users WHERE id = ?');
$stmt->execute([$user['id']]);
$before = $stmt->fetch();
$changed = [];
if ($before['name'] !== $name) {
    $changed[] = 'name';
}
if (($before['phone'] ?? '') !== $phone) {
    $changed[] = 'phone';
}
if ($changed === []) {
    json_response(['ok' => true, 'changed' => []]);
}

db()->prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?')
    ->execute([$name, $phone === '' ? null : $phone, $user['id']]);
// Which fields changed, not their values: the log keeps no copy of personal details.
log_activity($user['id'], $user['role'], 'account_updated', 'user', $user['id'], ['fields' => $changed]);

json_response(['ok' => true, 'changed' => $changed]);