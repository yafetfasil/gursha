<?php
declare(strict_types=1);

// POST /api/admin/restaurants/{id}            edit the profile (same rules as the merchant, BR-20)
// POST /api/admin/restaurants/{id}/suspend    hide it from the site, with a reason
// POST /api/admin/restaurants/{id}/reactivate show it again
// Suspending the restaurant leaves the owner's account alone, so they can still log in and see why.

$admin = require_user(['admin']);
$restaurant = admin_restaurant((int) $params[0]);
$id = (int) $restaurant['id'];
$action = $params[1] ?? 'edit';

if ($action === 'edit') {
    $changes = save_restaurant_profile($restaurant, restaurant_profile_from_input());
    if ($changes !== []) {
        log_activity($admin['id'], 'admin', 'restaurant_updated', 'restaurant', $id, $changes);
    }
    json_response(['ok' => true, 'changed' => array_keys($changes)]);
}

if ($action === 'suspend') {
    $reason = admin_reason();
    $stmt = db()->prepare("UPDATE restaurants SET status = 'suspended' WHERE id = ? AND status = 'live'");
    $stmt->execute([$id]);
    if ($stmt->rowCount() === 0) {
        json_response(['error' => 'Only a live restaurant can be suspended.'], 409);
    }
    log_activity($admin['id'], 'admin', 'restaurant_suspended', 'restaurant', $id, ['reason' => $reason]);
    json_response(['ok' => true]);
}

$stmt = db()->prepare("UPDATE restaurants SET status = 'live' WHERE id = ? AND status = 'suspended'");
$stmt->execute([$id]);
if ($stmt->rowCount() === 0) {
    json_response(['error' => 'Only a suspended restaurant can be reactivated.'], 409);
}
log_activity($admin['id'], 'admin', 'restaurant_reactivated', 'restaurant', $id);
json_response(['ok' => true]);