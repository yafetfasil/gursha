<?php
declare(strict_types=1);

// GET /api/problem-photos/{name}.jpg: a report photo, only for the customer who sent it and for
// admins. Anyone else gets the same 404 as for a photo that does not exist (no IDOR, no probing).

$user = current_user();
if ($user === null) {
    json_response(['error' => 'Please log in first.'], 401);
}
$name = $params[0];

$stmt = db()->prepare(
    'SELECT r.customer_id FROM problem_photos p JOIN problem_reports r ON r.id = p.report_id WHERE p.file_name = ?'
);
$stmt->execute([$name]);
$owner = $stmt->fetchColumn();

$isAdmin = $user['role'] === 'admin' && $user['status'] === 'active';
if ($owner === false || (!$isAdmin && (int) $owner !== $user['id'])) {
    json_response(['error' => 'Not found'], 404);
}

send_photo('problems', $name, false);