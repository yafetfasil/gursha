<?php
declare(strict_types=1);

// GET /api/admin/orders?status=&restaurant=&q=: every order, newest first, with filters (admin only).

require_user(['admin']);

const ORDER_FILTERS = [
    'active'    => ['placed', 'preparing', 'ready', 'picked_up'],
    'placed'    => ['placed'],
    'preparing' => ['preparing'],
    'ready'     => ['ready'],
    'picked_up' => ['picked_up'],
    'delivered' => ['delivered'],
    'ended'     => ['rejected', 'cancelled'],
];
const ORDER_LIST_LIMIT = 100;

$where = [];
$args = [];

$filter = $_GET['status'] ?? 'active';
if (is_string($filter) && isset(ORDER_FILTERS[$filter])) {
    $where[] = 'o.status IN (' . implode(',', array_fill(0, count(ORDER_FILTERS[$filter]), '?')) . ')';
    array_push($args, ...ORDER_FILTERS[$filter]);
}

$restaurantId = filter_var($_GET['restaurant'] ?? '', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
if ($restaurantId !== false) {
    $where[] = 'o.restaurant_id = ?';
    $args[] = $restaurantId;
}

$q = strtoupper(trim((string) ($_GET['q'] ?? '')));
if ($q !== '') {
    if (preg_match('/^[A-Z0-9]{1,5}$/', $q) !== 1) {
        json_response(['error' => 'Search by order reference: up to 5 letters and digits.'], 422);
    }
    $where[] = 'o.ref_code LIKE ?';
    $args[] = $q . '%';
}

$stmt = db()->prepare(
    "SELECT o.ref_code, o.status, o.total_cents, o.rider_id, r.name AS restaurant, u.name AS customer,
            DATE_FORMAT(o.created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_iso,
            TIMESTAMPDIFF(MINUTE, o.created_at, NOW()) AS minutes
     FROM orders o
     JOIN restaurants r ON r.id = o.restaurant_id
     JOIN users u ON u.id = o.customer_id"
    . ($where === [] ? '' : ' WHERE ' . implode(' AND ', $where)) .
    ' ORDER BY o.id DESC LIMIT ' . ORDER_LIST_LIMIT
);
$stmt->execute($args);

$orders = array_map(fn(array $row): array => [
    'ref'        => $row['ref_code'],
    'status'     => $row['status'],
    'total_cents'=> (int) $row['total_cents'],
    'restaurant' => $row['restaurant'],
    'customer'   => explode(' ', trim($row['customer']))[0],
    'has_rider'  => $row['rider_id'] !== null,
    'created_at' => $row['created_iso'],
    'minutes'    => (int) $row['minutes'],
], $stmt->fetchAll());

$restaurants = db()->query("SELECT id, name FROM restaurants WHERE status <> 'pending' ORDER BY name")->fetchAll();

json_response([
    'orders'      => $orders,
    'limit'       => ORDER_LIST_LIMIT,
    'restaurants' => array_map(fn(array $r): array => ['id' => (int) $r['id'], 'name' => $r['name']], $restaurants),
]);