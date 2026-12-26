<?php
declare(strict_types=1);

// POST /api/cart/items: set a dish's quantity (0 removes it). Only dish id and quantity are accepted.

$itemId = filter_var(input('item_id'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$quantity = filter_var(input('quantity'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => CART_MAX_QUANTITY]]);
if ($itemId === false || $quantity === false) {
    json_response(['error' => 'Choose a quantity from 0 to ' . CART_MAX_QUANTITY . '.'], 422);
}

$stmt = db()->prepare(
    "SELECT m.restaurant_id, m.is_available, r.name AS restaurant_name
     FROM menu_items m JOIN restaurants r ON r.id = m.restaurant_id
     WHERE m.id = ? AND m.is_archived = 0 AND r.status = 'live'"
);
$stmt->execute([$itemId]);
$item = $stmt->fetch();
if ($item === false) {
    json_response(['error' => "That dish isn't available."], 404);
}
$restaurantId = (int) $item['restaurant_id'];

$cart = cart_get() ?? ['restaurant_id' => $restaurantId, 'items' => []];

if ($cart['restaurant_id'] !== $restaurantId) {
    if ($quantity === 0) {
        json_response(cart_view());
    }
    $stmt = db()->prepare('SELECT name FROM restaurants WHERE id = ?');
    $stmt->execute([$cart['restaurant_id']]);
    json_response([
        'error'      => 'Your cart has dishes from ' . ($stmt->fetchColumn() ?: 'another restaurant') . '.',
        'code'       => 'other_restaurant',
        'restaurant' => $item['restaurant_name'],
    ], 409);
}

if ($quantity > 0 && !(bool) $item['is_available']) {
    json_response(['error' => 'This dish is sold out.'], 409);
}
if ($quantity > 0 && !isset($cart['items'][$itemId]) && count($cart['items']) >= CART_MAX_LINES) {
    json_response(['error' => 'Your cart is full.'], 422);
}

if ($quantity === 0) {
    unset($cart['items'][$itemId]);
} else {
    $cart['items'][$itemId] = $quantity;
}
cart_put($cart);

json_response(cart_view());