<?php
declare(strict_types=1);

// GET /api/merchant/menu: the merchant's own menu, sections with their dishes (archived ones left out).

[$user, $restaurant] = require_merchant();

$stmt = db()->prepare('SELECT id, name FROM menu_categories WHERE restaurant_id = ? ORDER BY position, id');
$stmt->execute([$restaurant['id']]);
$categories = [];
foreach ($stmt as $row) {
    $categories[(int) $row['id']] = ['id' => (int) $row['id'], 'name' => $row['name'], 'items' => []];
}

$stmt = db()->prepare(
    'SELECT id, category_id, name, description, price_cents, is_available
     FROM menu_items WHERE restaurant_id = ? AND is_archived = 0 ORDER BY id'
);
$stmt->execute([$restaurant['id']]);
foreach ($stmt as $row) {
    $categoryId = (int) $row['category_id'];
    if (isset($categories[$categoryId])) {
        $categories[$categoryId]['items'][] = [
            'id'           => (int) $row['id'],
            'name'         => $row['name'],
            'description'  => $row['description'],
            'price_cents'  => (int) $row['price_cents'],
            'is_available' => (bool) $row['is_available'],
        ];
    }
}

json_response(['categories' => array_values($categories)]);