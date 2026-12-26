<?php
declare(strict_types=1);

// GET  /api/rider/status: the rider's profile and online state.
// POST /api/rider/status: go online or offline (BR-52). Only online riders see available orders.

$user = require_user(['rider']);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $online = input('online');
    if ($online !== '0' && $online !== '1') {
        json_response(['error' => 'Invalid value.'], 422);
    }
    $stmt = db()->prepare('UPDATE rider_profiles SET is_online = ? WHERE user_id = ? AND is_online <> ?');
    $stmt->execute([(int) $online, $user['id'], (int) $online]);
    if ($stmt->rowCount() > 0) {
        log_activity($user['id'], 'rider', $online === '1' ? 'rider_online' : 'rider_offline', 'user', $user['id']);
    }
}

$stmt = db()->prepare('SELECT vehicle, is_online FROM rider_profiles WHERE user_id = ?');
$stmt->execute([$user['id']]);
$profile = $stmt->fetch();
if ($profile === false) {
    json_response(['error' => 'No rider profile is linked to this account.'], 404);
}

json_response([
    'name'      => $user['name'],
    'vehicle'   => $profile['vehicle'],
    'is_online' => (bool) $profile['is_online'],
]);