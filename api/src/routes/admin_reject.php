<?php
declare(strict_types=1);

// POST /api/admin/applications/{userId}/reject (BR-8: a rejection needs a reason).
// The applicant can still log in and reads the reason on the status page (BR-7).
// A rejected restaurant's uploaded cover photo is deleted: it will never be shown.

$admin = require_user(['admin']);
$userId = (int) $params[0];
$reason = input('reason');

if (mb_strlen($reason) < 5 || mb_strlen($reason) > 255) {
    json_response(['error' => 'Please give a reason the applicant will understand (5 to 255 characters).'], 422);
}

$pdo = db();
$pdo->beginTransaction();

$stmt = $pdo->prepare(
    "UPDATE users SET status = 'rejected', status_reason = ?, reviewed_by = ?, reviewed_at = NOW()
     WHERE id = ? AND status = 'pending' AND role IN ('merchant', 'rider')"
);
$stmt->execute([$reason, $admin['id'], $userId]);
if ($stmt->rowCount() === 0) {
    $pdo->rollBack();
    json_response(['error' => 'This application was already reviewed, or does not exist.'], 409);
}

$stmt = $pdo->prepare('SELECT id, image_path FROM restaurants WHERE owner_id = ?');
$stmt->execute([$userId]);
$restaurant = $stmt->fetch();
$oldCover = $restaurant !== false ? (string) $restaurant['image_path'] : '';
if (str_starts_with($oldCover, '/api/covers/')) {
    $pdo->prepare('UPDATE restaurants SET image_path = NULL WHERE id = ?')->execute([(int) $restaurant['id']]);
}

log_activity($admin['id'], 'admin', 'application_rejected', 'user', $userId, ['reason' => $reason]);
$pdo->commit();

if (str_starts_with($oldCover, '/api/covers/')) {
    delete_photo('covers', substr($oldCover, strlen('/api/covers/')));
}

json_response(['ok' => true]);