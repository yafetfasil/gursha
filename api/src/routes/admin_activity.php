<?php
declare(strict_types=1);

// GET /api/admin/activity?role=&action=&q=&from=&to=&before=: the activity log, newest first,
// 50 entries at a time ("before" is the id of the last entry already shown).

require_user(['admin']);

const ACTIVITY_PAGE = 50;

$where = [];
$args = [];

$role = $_GET['role'] ?? '';
if (is_string($role) && in_array($role, ['customer', 'merchant', 'rider', 'admin', 'system'], true)) {
    $where[] = 'a.actor_role = ?';
    $args[] = $role;
}
$action = $_GET['action'] ?? '';
if (is_string($action) && preg_match('/^[a-z_]{1,50}$/', $action) === 1) {
    $where[] = 'a.action = ?';
    $args[] = $action;
}
$q = trim((string) ($_GET['q'] ?? ''));
if ($q !== '') {
    if (mb_strlen($q) > 100) {
        json_response(['error' => 'Search for up to 100 characters.'], 422);
    }
    $like = '%' . addcslashes($q, '%_\\') . '%';
    $where[] = '(u.name LIKE ? OR u.email LIKE ?)';
    array_push($args, $like, $like);
}
// Dates are local days; the log is stored in UTC.
foreach (['from' => '>=', 'to' => '<'] as $key => $op) {
    $value = $_GET[$key] ?? '';
    if (is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1) {
        $day = DateTimeImmutable::createFromFormat('!Y-m-d', $value, local_tz());
        if ($day !== false) {
            $where[] = "a.created_at $op ?";
            $args[] = utc_string($key === 'to' ? $day->modify('+1 day') : $day);
        }
    }
}
$before = filter_var($_GET['before'] ?? '', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
if ($before !== false) {
    $where[] = 'a.id < ?';
    $args[] = $before;
}

$stmt = db()->prepare(
    "SELECT a.id, a.actor_role, a.action, a.target_type, a.target_id, a.details, a.ip,
            DATE_FORMAT(a.created_at, '%Y-%m-%dT%H:%i:%sZ') AS at,
            u.name AS actor_name, u.email AS actor_email,
            o.ref_code, tu.email AS target_email, tr.name AS target_restaurant
     FROM activity_log a
     LEFT JOIN users u ON u.id = a.actor_id
     LEFT JOIN orders o ON a.target_type = 'order' AND o.id = a.target_id
     LEFT JOIN users tu ON a.target_type = 'user' AND tu.id = a.target_id
     LEFT JOIN restaurants tr ON a.target_type = 'restaurant' AND tr.id = a.target_id"
    . ($where === [] ? '' : ' WHERE ' . implode(' AND ', $where)) .
    ' ORDER BY a.id DESC LIMIT ' . (ACTIVITY_PAGE + 1)
);
$stmt->execute($args);
$rows = $stmt->fetchAll();
$more = count($rows) > ACTIVITY_PAGE;
$rows = array_slice($rows, 0, ACTIVITY_PAGE);

// What the entry is about, as a label and (where there is one) an admin page.
$target = function (array $row): ?array {
    return match ($row['target_type']) {
        'order'      => $row['ref_code'] ? ['label' => 'Order ' . $row['ref_code'], 'href' => 'admin-order.html?ref=' . $row['ref_code']] : null,
        'user'       => $row['target_email'] ? ['label' => $row['target_email'], 'href' => 'admin-users.html?q=' . rawurlencode($row['target_email'])] : null,
        'restaurant' => $row['target_restaurant'] ? ['label' => $row['target_restaurant'], 'href' => 'admin-restaurant.html?id=' . $row['target_id']] : null,
        default      => $row['target_type'] ? ['label' => $row['target_type'] . ' #' . $row['target_id'], 'href' => null] : null,
    };
};

$actions = db()->query('SELECT DISTINCT action FROM activity_log ORDER BY action')->fetchAll(PDO::FETCH_COLUMN);

json_response([
    'entries' => array_map(fn(array $row): array => [
        'id'      => (int) $row['id'],
        'at'      => $row['at'],
        'role'    => $row['actor_role'],
        'actor'   => $row['actor_name'] === null ? null : ['name' => $row['actor_name'], 'email' => $row['actor_email']],
        'action'  => $row['action'],
        'target'  => $target($row),
        'details' => $row['details'] === null ? null : json_decode($row['details'], true),
        'ip'      => $row['ip'],
    ], $rows),
    'more'    => $more,
    'actions' => $actions,
]);