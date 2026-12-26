<?php
declare(strict_types=1);

// GET /api/checkout: cart, delivery pin and form defaults for the checkout page.

$user = current_user();
$prefill = null;

if ($user !== null && $user['role'] === 'customer') {
    $stmt = db()->prepare(
        'SELECT address_line, city, postcode, phone, rider_notes FROM orders
         WHERE customer_id = ? ORDER BY id DESC LIMIT 1'
    );
    $stmt->execute([$user['id']]);
    $prefill = $stmt->fetch() ?: null;
    if ($prefill === null) {
        $stmt = db()->prepare('SELECT phone FROM users WHERE id = ?');
        $stmt->execute([$user['id']]);
        $prefill = ['phone' => $stmt->fetchColumn() ?: ''];
    }
}

json_response([
    'user'     => $user === null ? null : ['name' => $user['name'], 'role' => $user['role']],
    'cart'     => cart_view(),
    'location' => delivery_location()['label'] ?? null,
    'prefill'  => $prefill,
]);