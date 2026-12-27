<?php
declare(strict_types=1);

// POST /api/admin/restaurants/{id}/items/{itemId}/hide|restore|sold-out|available
// Menu moderation: the dish id is only used together with the restaurant id in the address.
// "hide" archives the dish (the merchant's own soft delete), "restore" brings it back.

$admin = require_user(['admin']);
[$restaurantId, $itemId, $action] = [(int) $params[0], (int) $params[1], $params[2]];

$stmt = db()->prepare('SELECT id, name FROM menu_items WHERE id = ? AND restaurant_id = ?');
$stmt->execute([$itemId, $restaurantId]);
$item = $stmt->fetch();
if ($item === false) {
    json_response(['error' => 'That dish was not found.'], 404);
}

$changes = [
    'hide'      => ['is_archived = 1', 'item_hidden_by_admin'],
    'restore'   => ['is_archived = 0', 'item_restored_by_admin'],
    'sold-out'  => ['is_available = 0', 'item_sold_out'],
    'available' => ['is_available = 1', 'item_available'],
];
[$set, $logAction] = $changes[$action];

db()->prepare("UPDATE menu_items SET $set WHERE id = ?")->execute([$itemId]);
log_activity($admin['id'], 'admin', $logAction, 'item', $itemId, ['name' => $item['name'], 'restaurant_id' => $restaurantId]);

json_response(['ok' => true]);