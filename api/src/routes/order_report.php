<?php
declare(strict_types=1);

// POST /api/orders/{ref}/report: the customer reports one problem per order, within 24 hours of
// delivery (BR-81): the kind, a description, the affected lines unless nothing arrived, and up to
// three photos as proof (multipart field photos[]).

$user = require_user(['customer']);
$order = customer_order($user['id'], $params[0]);
$orderId = (int) $order['id'];

if ($order['status'] !== 'delivered') {
    json_response(['error' => 'You can report a problem once the order has been delivered.'], 409);
}
$stmt = db()->prepare(
    "SELECT TIMESTAMPDIFF(MINUTE, changed_at, NOW()) FROM order_status_history
     WHERE order_id = ? AND status = 'delivered' ORDER BY id DESC LIMIT 1"
);
$stmt->execute([$orderId]);
$minutes = $stmt->fetchColumn();
if ($minutes === false || (int) $minutes >= PROBLEM_WINDOW_HOURS * 60) {
    json_response(['error' => 'Problems can be reported up to 24 hours after delivery.'], 409);
}

$kind = input('kind');
if (!isset(PROBLEM_KINDS[$kind])) {
    json_response(['error' => 'Choose what went wrong.'], 422);
}
$description = input('description');
if (mb_strlen($description) < 10 || mb_strlen($description) > 1000) {
    json_response(['error' => 'Tell us what happened in 10 to 1000 characters.'], 422);
}

// Affected lines: ids from the browser count only if they belong to this order.
$items = null;
if ($kind !== 'not_arrived') {
    $sent = array_values(array_unique(array_filter(array_map('intval', explode(',', input('items'))))));
    $stmt = db()->prepare('SELECT id FROM order_items WHERE order_id = ?');
    $stmt->execute([$orderId]);
    $own = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
    $items = array_values(array_intersect($sent, $own));
    if ($items === [] || count($items) !== count($sent)) {
        json_response(['error' => 'Choose the items that had a problem.'], 422);
    }
}

$files = uploaded_files('photos');
if (count($files) > 3) {
    json_response(['error' => 'Add up to 3 photos.'], 422);
}
$stored = [];
try {
    foreach ($files as $file) {
        $stored[] = store_photo($file, 'problems', 1600);
    }
} catch (UploadError $e) {
    array_walk($stored, fn(string $name) => delete_photo('problems', $name));
    json_response(['error' => $e->getMessage()], 422);
}

$pdo = db();
$pdo->beginTransaction();
try {
    $pdo->prepare(
        'INSERT INTO problem_reports (order_id, customer_id, kind, description, affected_items) VALUES (?, ?, ?, ?, ?)'
    )->execute([$orderId, $user['id'], $kind, $description, $items === null ? null : json_encode($items)]);
    $reportId = (int) $pdo->lastInsertId();
    $stmt = $pdo->prepare('INSERT INTO problem_photos (report_id, file_name) VALUES (?, ?)');
    foreach ($stored as $name) {
        $stmt->execute([$reportId, $name]);
    }
    log_activity($user['id'], 'customer', 'problem_reported', 'order', $orderId, ['kind' => $kind, 'photos' => count($stored)]);
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    // The files only exist together with their report.
    array_walk($stored, fn(string $name) => delete_photo('problems', $name));
    if ($e instanceof PDOException && $e->getCode() === '23000') {
        json_response(['error' => 'A problem has already been reported for this order.'], 409);
    }
    throw $e;
}

json_response(['ok' => true]);