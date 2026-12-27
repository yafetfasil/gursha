<?php
declare(strict_types=1);

// GET /api/admin/restaurants/{id}: profile, owner and the whole menu, archived dishes included.

require_user(['admin']);
$restaurant = admin_restaurant((int) $params[0]);
$id = (int) $restaurant['id'];

$stmt = db()->prepare('SELECT id, name FROM menu_categories WHERE restaurant_id = ? ORDER BY position, id');
$stmt->execute([$id]);
$categories = [];
foreach ($stmt as $row) {
    $categories[(int) $row['id']] = ['id' => (int) $row['id'], 'name' => $row['name'], 'items' => []];
}

$stmt = db()->prepare(
    'SELECT id, category_id, name, description, price_cents, is_available, is_archived
     FROM menu_items WHERE restaurant_id = ? ORDER BY is_archived, name'
);
$stmt->execute([$id]);
foreach ($stmt as $row) {
    $categoryId = (int) $row['category_id'];
    if (!isset($categories[$categoryId])) {
        continue;
    }
    $categories[$categoryId]['items'][] = [
        'id'           => (int) $row['id'],
        'name'         => $row['name'],
        'description'  => $row['description'],
        'price_cents'  => (int) $row['price_cents'],
        'is_available' => (bool) $row['is_available'],
        'is_archived'  => (bool) $row['is_archived'],
    ];
}

json_response([
    'restaurant' => [
        'id'              => $id,
        'name'            => $restaurant['name'],
        'cuisine'         => $restaurant['cuisine'],
        'description'     => $restaurant['description'],
        'phone'           => $restaurant['phone'],
        'address'         => $restaurant['address'],
        'min_order_cents' => (int) $restaurant['min_order_cents'],
        'prep_minutes'    => (int) $restaurant['prep_minutes'],
        'status'          => $restaurant['status'],
        'is_paused'       => (bool) $restaurant['is_paused'],
        'owner'           => ['id' => (int) $restaurant['owner_id'], 'name' => $restaurant['owner_name'], 'email' => $restaurant['owner_email'], 'status' => $restaurant['owner_status']],
    ],
    'categories' => array_values($categories),
    'cuisines'   => CUISINES,
]);