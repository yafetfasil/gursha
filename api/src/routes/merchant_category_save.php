<?php
declare(strict_types=1);

// POST /api/merchant/categories       -> add a menu section
// POST /api/merchant/categories/{id}  -> rename one (BR-23: only in your own restaurant)

[$user, $restaurant] = require_merchant();

$name = input('name');
if ($name === '' || mb_strlen($name) > 60) {
    json_response(['error' => 'Please give the section a name (up to 60 characters), for example "Mains".'], 422);
}

if (isset($params[0])) {
    $category = own_category($restaurant['id'], (int) $params[0]);
    if ($category['name'] !== $name) {
        db()->prepare('UPDATE menu_categories SET name = ? WHERE id = ?')->execute([$name, $category['id']]);
        log_activity($user['id'], 'merchant', 'category_renamed', 'category', $category['id'], ['from' => $category['name'], 'to' => $name]);
    }
    json_response(['ok' => true, 'id' => $category['id']]);
}

// New sections go to the end of the menu.
$stmt = db()->prepare('SELECT COALESCE(MAX(position), 0) + 1 FROM menu_categories WHERE restaurant_id = ?');
$stmt->execute([$restaurant['id']]);
$position = (int) $stmt->fetchColumn();

$stmt = db()->prepare('INSERT INTO menu_categories (restaurant_id, name, position) VALUES (?, ?, ?)');
$stmt->execute([$restaurant['id'], $name, $position]);
$id = (int) db()->lastInsertId();
log_activity($user['id'], 'merchant', 'category_created', 'category', $id, ['name' => $name]);

json_response(['ok' => true, 'id' => $id], 201);