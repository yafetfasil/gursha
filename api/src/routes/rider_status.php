<?php
declare(strict_types=1);

// GET  /api/rider/status: the rider's profile, online state and position.
// POST /api/rider/status: online=1 with lat/lng goes online or moves the position; online=0 goes
// offline and deletes the position (BR-52). The position comes from the device's location when
// the rider goes online or taps locate; it is never tracked in the background.

$user = require_user(['rider']);

$riderProfile = function (int $userId): array {
    $stmt = db()->prepare('SELECT vehicle, is_online, lat, lng FROM rider_profiles WHERE user_id = ?');
    $stmt->execute([$userId]);
    $profile = $stmt->fetch();
    if ($profile === false) {
        json_response(['error' => 'No rider profile is linked to this account.'], 404);
    }
    return $profile;
};

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $online = input('online');
    if ($online === '1') {
        $lat = filter_var(input('lat'), FILTER_VALIDATE_FLOAT);
        $lng = filter_var(input('lng'), FILTER_VALIDATE_FLOAT);
        if ($lat === false || $lng === false || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
            json_response(['error' => 'Share your location to go online.'], 422);
        }
        db()->prepare('UPDATE rider_profiles SET is_online = 1, lat = ?, lng = ? WHERE user_id = ?')
            ->execute([round($lat, 6), round($lng, 6), $user['id']]);
    } elseif ($online === '0') {
        $stmt = db()->prepare("SELECT COUNT(*) FROM orders WHERE rider_id = ? AND status IN ('preparing', 'ready', 'picked_up')");
        $stmt->execute([$user['id']]);
        if ((int) $stmt->fetchColumn() > 0) {
            json_response(['error' => 'Finish or release your current delivery before going offline.'], 409);
        }
        db()->prepare('UPDATE rider_profiles SET is_online = 0, lat = NULL, lng = NULL WHERE user_id = ?')->execute([$user['id']]);
    } else {
        json_response(['error' => 'Invalid value.'], 422);
    }
}

$profile = $riderProfile($user['id']);
json_response([
    'name'      => $user['name'],
    'vehicle'   => $profile['vehicle'],
    'is_online' => (bool) $profile['is_online'],
    'lat'       => $profile['lat'] === null ? null : (float) $profile['lat'],
    'lng'       => $profile['lng'] === null ? null : (float) $profile['lng'],
]);