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

// The restaurant profile fields from the form, validated (BR-20). Used by the merchant and the admin.
function restaurant_profile_from_input(): array
{
    $new = [
        'name'            => input('name'),
        'cuisine'         => input('cuisine'),
        'description'     => input('description'),
        'phone'           => input('phone'),
        'min_order_cents' => euros_to_cents(input('min_order')),
        'prep_minutes'    => filter_var(input('prep_minutes'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 5, 'max_range' => 90]]),
    ];
    if ($new['name'] === '' || mb_strlen($new['name']) > 100) {
        json_response(['error' => "Please enter the restaurant's name (up to 100 characters)."], 422);
    }
    if (!in_array($new['cuisine'], CUISINES, true)) {
        json_response(['error' => 'Please choose a cuisine from the list.'], 422);
    }
    if (mb_strlen($new['description']) < 10 || mb_strlen($new['description']) > 500) {
        json_response(['error' => 'Please describe the restaurant in 10 to 500 characters.'], 422);
    }
    if (preg_match('/^\+?[0-9 ]{6,20}$/', $new['phone']) !== 1) {
        json_response(['error' => 'Please enter a phone number the rider and support can call.'], 422);
    }
    if ($new['min_order_cents'] === null || $new['min_order_cents'] > 10000) {
        json_response(['error' => 'Minimum order must be between €0 and €100, for example 8.50.'], 422);
    }
    if ($new['prep_minutes'] === false) {
        json_response(['error' => 'Preparation time must be a whole number of minutes, from 5 to 90.'], 422);
    }
    return $new;
}

// Saves the fields that changed and returns them as [field => [from, to]] for the activity log.
function save_restaurant_profile(array $restaurant, array $new): array
{
    $changes = [];
    foreach ($new as $field => $value) {
        $old = in_array($field, ['min_order_cents', 'prep_minutes'], true) ? (int) $restaurant[$field] : (string) $restaurant[$field];
        if ($old !== $value) {
            $changes[$field] = ['from' => $old, 'to' => $value];
        }
    }
    if ($changes !== []) {
        db()->prepare(
            'UPDATE restaurants
             SET name = ?, cuisine = ?, description = ?, phone = ?, min_order_cents = ?, prep_minutes = ?
             WHERE id = ?'
        )->execute([
            $new['name'], $new['cuisine'], $new['description'], $new['phone'],
            $new['min_order_cents'], $new['prep_minutes'], (int) $restaurant['id'],
        ]);
    }
    return $changes;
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