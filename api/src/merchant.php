<?php
declare(strict_types=1);

// Helpers for the merchant area. A merchant only ever touches THEIR restaurant (BR-16, BR-23):
// the restaurant is always found from the logged-in user's id, never from an id the browser sends.

function require_merchant(): array
{
    $user = require_user(['merchant']);
    $stmt = db()->prepare(
        'SELECT id, name, description, cuisine, image_path, address, lat, lng, phone,
                min_order_cents, prep_minutes, status, is_paused
         FROM restaurants WHERE owner_id = ?'
    );
    $stmt->execute([$user['id']]);
    $restaurant = $stmt->fetch();
    if ($restaurant === false) {
        json_response(['error' => 'No restaurant is linked to this account.'], 404);
    }
    $restaurant['id'] = (int) $restaurant['id'];
    return [$user, $restaurant];
}

// "8", "8.5", "8,50" -> 850. Money is turned into whole cents with string maths, never floats.
function euros_to_cents(string $value): ?int
{
    $value = str_replace(',', '.', trim($value));
    if (preg_match('/^(\d{1,4})(?:\.(\d{1,2}))?$/', $value, $m) !== 1) {
        return null;
    }
    return (int) $m[1] * 100 + (int) str_pad($m[2] ?? '0', 2, '0');
}

// Ids that arrive from the browser (a category, a dish) are only used together with the
// merchant's own restaurant id. Someone else's id simply isn't found: 404, never their data.
function own_category(int $restaurantId, int $categoryId): array
{
    $stmt = db()->prepare('SELECT id, name FROM menu_categories WHERE id = ? AND restaurant_id = ?');
    $stmt->execute([$categoryId, $restaurantId]);
    $row = $stmt->fetch();
    if ($row === false) {
        json_response(['error' => 'That menu section was not found.'], 404);
    }
    $row['id'] = (int) $row['id'];
    return $row;
}

function own_item(int $restaurantId, int $itemId): array
{
    $stmt = db()->prepare(
        'SELECT id, category_id, name, description, price_cents, is_available
         FROM menu_items WHERE id = ? AND restaurant_id = ? AND is_archived = 0'
    );
    $stmt->execute([$itemId, $restaurantId]);
    $row = $stmt->fetch();
    if ($row === false) {
        json_response(['error' => 'That dish was not found.'], 404);
    }
    return $row;
}