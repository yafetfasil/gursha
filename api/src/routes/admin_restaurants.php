<?php
declare(strict_types=1);

// GET /api/admin/restaurants?q=&status=: every restaurant with its owner (admin only).

require_user(['admin']);

$where = [];
$args = [];
$status = $_GET['status'] ?? '';
if (is_string($status) && in_array($status, ['live', 'suspended', 'pending'], true)) {
    $where[] = 'r.status = ?';
    $args[] = $status;
}
$q = trim((string) ($_GET['q'] ?? ''));
if ($q !== '') {
    if (mb_strlen($q) > 100) {
        json_response(['error' => 'Search for up to 100 characters.'], 422);
    }
    $like = '%' . addcslashes($q, '%_\\') . '%';
    $where[] = '(r.name LIKE ? OR u.name LIKE ? OR u.email LIKE ?)';
    array_push($args, $like, $like, $like);
}

$stmt = db()->prepare(
    "SELECT r.id, r.name, r.cuisine, r.status, r.is_paused, u.name AS owner_name, u.status AS owner_status,
            (SELECT COUNT(*) FROM menu_items m WHERE m.restaurant_id = r.id AND m.is_archived = 0) AS dishes,
            (SELECT COUNT(*) FROM orders o WHERE o.restaurant_id = r.id AND o.status IN ('placed', 'preparing', 'ready')) AS open_orders
     FROM restaurants r JOIN users u ON u.id = r.owner_id"
    . ($where === [] ? '' : ' WHERE ' . implode(' AND ', $where)) .
    ' ORDER BY r.name LIMIT 200'
);
$stmt->execute($args);

json_response(['restaurants' => array_map(fn(array $row): array => [
    'id'           => (int) $row['id'],
    'name'         => $row['name'],
    'cuisine'      => $row['cuisine'],
    'status'       => $row['status'],
    'is_paused'    => (bool) $row['is_paused'],
    'owner'        => $row['owner_name'],
    'owner_status' => $row['owner_status'],
    'dishes'       => (int) $row['dishes'],
    'open_orders'  => (int) $row['open_orders'],
], $stmt->fetchAll())]);