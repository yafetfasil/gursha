<?php
declare(strict_types=1);

// POST /api/merchant/categories/{id}/delete: remove an EMPTY menu section.
// A section that still holds dishes (even archived ones) is kept, so old orders stay readable.

[$user, $restaurant] = require_merchant();
$category = own_category($restaurant['id'], (int) $params[0]);

$stmt = db()->prepare('SELECT COUNT(*) FROM menu_items WHERE category_id = ?');
$stmt->execute([$category['id']]);
if ((int) $stmt->fetchColumn() > 0) {
    json_response(['error' => 'Only empty sections can be deleted. Move or remove its dishes first.'], 409);
}

db()->prepare('DELETE FROM menu_categories WHERE id = ?')->execute([$category['id']]);
log_activity($user['id'], 'merchant', 'category_deleted', 'category', $category['id'], ['name' => $category['name']]);

json_response(['ok' => true]);