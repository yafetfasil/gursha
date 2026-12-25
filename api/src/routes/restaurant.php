<?php
declare(strict_types=1);

$id = (int) $params[0];
$found = fetch_restaurants($id);

if ($found === []) {
    json_response(['error' => 'Restaurant not found'], 404);
}

$stmt = db()->prepare('SELECT id, name FROM menu_categories WHERE restaurant_id = ? ORDER BY position, id');
$stmt->execute([$id]);
$categories = [];
foreach ($stmt as $row) {
    $categories[(int) $row['id']] = ['name' => $row['name'], 'items' => []];
}

$stmt = db()->prepare(
    'SELECT id, category_id, name, description, price_cents, is_available
     FROM menu_items
     WHERE restaurant_id = ? AND is_archived = 0
     ORDER BY id'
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
    ];
}

json_response([
    'restaurant' => $found[0],
    'categories' => array_values($categories),
    'location'   => delivery_location()['label'] ?? null,
]);