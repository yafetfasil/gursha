<?php
declare(strict_types=1);

// GET /api/admin/users?q=&role=&status=: search accounts by name or email (admin only), with each
// merchant's and rider's problem report count (BR-86, shown only, no automatic penalty).

require_user(['admin']);

const USER_ROLES = ['customer', 'merchant', 'rider', 'admin'];
const USER_STATUSES = ['active', 'suspended', 'pending', 'rejected'];
const USER_LIST_LIMIT = 100;

$where = [];
$args = [];

$role = $_GET['role'] ?? '';
if (is_string($role) && in_array($role, USER_ROLES, true)) {
    $where[] = 'u.role = ?';
    $args[] = $role;
}
$status = $_GET['status'] ?? '';
if (is_string($status) && in_array($status, USER_STATUSES, true)) {
    $where[] = 'u.status = ?';
    $args[] = $status;
}
$q = trim((string) ($_GET['q'] ?? ''));
if ($q !== '') {
    if (mb_strlen($q) > 100) {
        json_response(['error' => 'Search for up to 100 characters.'], 422);
    }
    // The search text is a bound value; % and _ inside it are matched literally.
    $like = '%' . addcslashes($q, '%_\\') . '%';
    $where[] = '(u.name LIKE ? OR u.email LIKE ?)';
    array_push($args, $like, $like);
}

$stmt = db()->prepare(
    "SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.status_reason,
            DATE_FORMAT(u.created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_iso,
            r.name AS restaurant,
            (SELECT COUNT(*) FROM orders o WHERE o.customer_id = u.id) AS orders_placed,
            (SELECT COUNT(*) FROM orders o WHERE o.rider_id = u.id AND o.status = 'delivered') AS deliveries,
            (SELECT COUNT(*) FROM problem_reports p JOIN orders o ON o.id = p.order_id
              WHERE (u.role = 'merchant' AND o.restaurant_id = r.id) OR (u.role = 'rider' AND o.rider_id = u.id)) AS reports
     FROM users u LEFT JOIN restaurants r ON r.owner_id = u.id"
    . ($where === [] ? '' : ' WHERE ' . implode(' AND ', $where)) .
    ' ORDER BY u.id DESC LIMIT ' . USER_LIST_LIMIT
);
$stmt->execute($args);

json_response([
    'users' => array_map(fn(array $row): array => [
        'id'            => (int) $row['id'],
        'name'          => $row['name'],
        'email'         => $row['email'],
        'phone'         => $row['phone'],
        'role'          => $row['role'],
        'status'        => $row['status'],
        'status_reason' => $row['status_reason'],
        'created_at'    => $row['created_iso'],
        'restaurant'    => $row['restaurant'],
        'orders_placed' => (int) $row['orders_placed'],
        'deliveries'    => (int) $row['deliveries'],
        'reports'       => (int) $row['reports'],
    ], $stmt->fetchAll()),
    'limit' => USER_LIST_LIMIT,
]);