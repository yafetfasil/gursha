<?php
declare(strict_types=1);

// POST /api/merchant/restaurant/pause: the pause switch (BR-19). paused=1 stops new orders,
// paused=0 resumes. Customers see "Not taking orders right now" while paused.

[$user, $restaurant] = require_merchant();

$paused = input('paused');
if ($paused !== '0' && $paused !== '1') {
    json_response(['error' => 'Invalid value.'], 422);
}
$paused = $paused === '1';

if ($paused !== (bool) $restaurant['is_paused']) {
    $stmt = db()->prepare('UPDATE restaurants SET is_paused = ? WHERE id = ?');
    $stmt->execute([$paused ? 1 : 0, $restaurant['id']]);
    log_activity($user['id'], 'merchant', $paused ? 'restaurant_paused' : 'restaurant_resumed', 'restaurant', $restaurant['id']);
}

json_response(['ok' => true, 'is_paused' => $paused]);