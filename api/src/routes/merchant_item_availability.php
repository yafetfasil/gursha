<?php
declare(strict_types=1);

// POST /api/merchant/items/{id}/availability: sold out or back (BR-26).
// A sold-out dish stays on the menu, greyed out, and can't go in the cart.

[$user, $restaurant] = require_merchant();
$item = own_item($restaurant['id'], (int) $params[0]);

$available = input('available');
if ($available !== '0' && $available !== '1') {
    json_response(['error' => 'Invalid value.'], 422);
}

if ((int) $item['is_available'] !== (int) $available) {
    db()->prepare('UPDATE menu_items SET is_available = ? WHERE id = ?')->execute([(int) $available, (int) $item['id']]);
    log_activity($user['id'], 'merchant', $available === '1' ? 'item_available' : 'item_sold_out', 'item', (int) $item['id']);
}

json_response(['ok' => true, 'is_available' => $available === '1']);