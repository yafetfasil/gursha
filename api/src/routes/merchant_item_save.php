<?php
declare(strict_types=1);

// POST /api/merchant/items       -> add a dish
// POST /api/merchant/items/{id}  -> edit a dish
// Price arrives in euros ("7.50") and is stored in whole cents (750).

[$user, $restaurant] = require_merchant();

$new = [
    'category_id' => filter_var(input('category_id'), FILTER_VALIDATE_INT),
    'name'        => input('name'),
    'description' => input('description'),
    'price_cents' => euros_to_cents(input('price')),
];

if ($new['category_id'] === false) {
    json_response(['error' => 'Please choose a menu section.'], 422);
}
own_category($restaurant['id'], $new['category_id']);   // the section must be yours too
if ($new['name'] === '' || mb_strlen($new['name']) > 100) {
    json_response(['error' => 'Please name the dish (up to 100 characters).'], 422);
}
if (mb_strlen($new['description']) > 300) {
    json_response(['error' => 'Keep the description under 300 characters.'], 422);
}
if ($new['price_cents'] === null || $new['price_cents'] < 10 || $new['price_cents'] > 50000) {
    json_response(['error' => 'Price must be between €0.10 and €500, for example 7.50.'], 422);
}
$description = $new['description'] === '' ? null : $new['description'];

if (isset($params[0])) {
    $item = own_item($restaurant['id'], (int) $params[0]);
    $changes = [];
    $old = [
        'category_id' => (int) $item['category_id'],
        'name'        => $item['name'],
        'description' => (string) $item['description'],
        'price_cents' => (int) $item['price_cents'],
    ];
    foreach ($old as $field => $value) {
        if ($value !== $new[$field]) {
            $changes[$field] = ['from' => $value, 'to' => $new[$field]];
        }
    }
    if ($changes !== []) {
        $stmt = db()->prepare('UPDATE menu_items SET category_id = ?, name = ?, description = ?, price_cents = ? WHERE id = ?');
        $stmt->execute([$new['category_id'], $new['name'], $description, $new['price_cents'], (int) $item['id']]);
        log_activity($user['id'], 'merchant', 'item_updated', 'item', (int) $item['id'], $changes);
    }
    json_response(['ok' => true, 'id' => (int) $item['id']]);
}

$stmt = db()->prepare(
    'INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES (?, ?, ?, ?, ?)'
);
$stmt->execute([$restaurant['id'], $new['category_id'], $new['name'], $description, $new['price_cents']]);
$id = (int) db()->lastInsertId();
log_activity($user['id'], 'merchant', 'item_created', 'item', $id, ['name' => $new['name'], 'price_cents' => $new['price_cents']]);

json_response(['ok' => true, 'id' => $id], 201);