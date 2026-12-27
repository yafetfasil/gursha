<?php
declare(strict_types=1);

// POST /api/admin/users/{id}/suspend|reactivate (BR-9).
// A suspended account cannot log in and its sessions end on their next request (current_user()
// checks the status every time). A suspended merchant's restaurant disappears from the site,
// because the catalog only lists restaurants whose owner is active. Admin accounts are never
// suspended here. A rider loses any order not yet picked up, and cannot be suspended mid-delivery.

$admin = require_user(['admin']);
[$userId, $action] = [(int) $params[0], $params[1]];

$stmt = db()->prepare('SELECT id, name, role, status FROM users WHERE id = ?');
$stmt->execute([$userId]);
$target = $stmt->fetch();
if ($target === false) {
    json_response(['error' => 'Account not found.'], 404);
}
if ($target['role'] === 'admin') {
    json_response(['error' => 'Admin accounts cannot be suspended here.'], 403);
}

$notice = null;
$pdo = db();
$pdo->beginTransaction();
try {
    if ($action === 'suspend') {
        $reason = admin_reason();
        if ($target['role'] === 'rider') {
            $stmt = $pdo->prepare("SELECT ref_code FROM orders WHERE rider_id = ? AND status = 'picked_up' LIMIT 1");
            $stmt->execute([$userId]);
            $onTheWay = $stmt->fetchColumn();
            if ($onTheWay !== false) {
                $pdo->rollBack();
                json_response(['error' => "This rider is delivering order $onTheWay right now. Wait until it is delivered, or cancel it in Orders first."], 409);
            }
        }
        $stmt = $pdo->prepare("UPDATE users SET status = 'suspended', status_reason = ? WHERE id = ? AND status = 'active'");
        $stmt->execute([$reason, $userId]);
        if ($stmt->rowCount() === 0) {
            $pdo->rollBack();
            json_response(['error' => 'Only an active account can be suspended.'], 409);
        }
        if ($target['role'] === 'rider') {
            $stmt = $pdo->prepare("UPDATE orders SET rider_id = NULL WHERE rider_id = ? AND status IN ('preparing', 'ready')");
            $stmt->execute([$userId]);
            if ($stmt->rowCount() > 0) {
                $notice = 'Their order went back on the list for other riders.';
            }
            $pdo->prepare('UPDATE rider_profiles SET is_online = 0, lat = NULL, lng = NULL WHERE user_id = ?')->execute([$userId]);
        }
        if ($target['role'] === 'merchant') {
            $stmt = $pdo->prepare(
                "SELECT COUNT(*) FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
                 WHERE r.owner_id = ? AND o.status IN ('placed', 'preparing', 'ready')"
            );
            $stmt->execute([$userId]);
            $open = (int) $stmt->fetchColumn();
            if ($open > 0) {
                $notice = $open . ($open === 1 ? ' order is' : ' orders are') . ' still open at their restaurant. Handle them in Orders.';
            }
        }
        log_activity($admin['id'], 'admin', 'user_suspended', 'user', $userId, ['reason' => $reason]);
    } else {
        $stmt = $pdo->prepare("UPDATE users SET status = 'active', status_reason = NULL WHERE id = ? AND status = 'suspended'");
        $stmt->execute([$userId]);
        if ($stmt->rowCount() === 0) {
            $pdo->rollBack();
            json_response(['error' => 'Only a suspended account can be reactivated.'], 409);
        }
        log_activity($admin['id'], 'admin', 'user_reactivated', 'user', $userId);
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_response(['ok' => true, 'notice' => $notice]);