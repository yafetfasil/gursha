<?php
declare(strict_types=1);

// GET /api/application: the logged-in merchant's or rider's application status (BR-7).
// The rejection reason is shown only to its owner.

$user = current_user();
if ($user === null) {
    json_response(['error' => 'Please log in first.'], 401);
}
if (!in_array($user['role'], ['merchant', 'rider'], true)) {
    json_response(['error' => 'Only partner and rider accounts have an application.'], 404);
}

$stmt = db()->prepare('SELECT status_reason, created_at FROM users WHERE id = ?');
$stmt->execute([$user['id']]);
$row = $stmt->fetch();

$restaurant = null;
if ($user['role'] === 'merchant') {
    $stmt = db()->prepare('SELECT name FROM restaurants WHERE owner_id = ?');
    $stmt->execute([$user['id']]);
    $restaurant = $stmt->fetchColumn() ?: null;
}

json_response([
    'name'         => $user['name'],
    'role'         => $user['role'],
    'status'       => $user['status'],
    'reason'       => $user['status'] === 'rejected' ? $row['status_reason'] : null,
    'restaurant'   => $restaurant,
    'submitted_on' => substr((string) $row['created_at'], 0, 10),
    'next_page'    => home_page_for($user['role'], $user['status']),
]);