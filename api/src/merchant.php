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