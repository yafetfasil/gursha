<?php
declare(strict_types=1);

// POST /api/merchant/items/{id}/archive: take a dish off the menu for good.
// It's a "soft delete": the row stays (is_archived = 1) so past orders can still show it.
// The database user isn't even allowed to DELETE dishes.

[$user, $restaurant] = require_merchant();
$item = own_item($restaurant['id'], (int) $params[0]);

db()->prepare('UPDATE menu_items SET is_archived = 1 WHERE id = ?')->execute([(int) $item['id']]);
log_activity($user['id'], 'merchant', 'item_archived', 'item', (int) $item['id'], ['name' => $item['name']]);

json_response(['ok' => true]);