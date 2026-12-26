<?php
declare(strict_types=1);

// GET /api/checkout: cart, delivery address and form defaults for the checkout page.

$user = current_user();
$delivery = delivery_location();
$parts = $delivery['parts'] ?? empty_address_parts();
$address = $parts + ['rider_notes' => ''];
$phone = '';

if ($user !== null && $user['role'] === 'customer') {
    $saved = saved_address($user['id']);
    $samePin = $saved !== null && $delivery !== null
        && abs((float) $saved['lat'] - $delivery['lat']) < 0.000001
        && abs((float) $saved['lng'] - $delivery['lng']) < 0.000001;
    if ($samePin) {
        $address = [
            'address_line' => $saved['address_line'] !== '' ? $saved['address_line'] : $parts['address_line'],
            'city'         => $saved['city'] !== '' ? $saved['city'] : $parts['city'],
            'postcode'     => $saved['postcode'] !== '' ? $saved['postcode'] : $parts['postcode'],
            'rider_notes'  => (string) $saved['rider_notes'],
        ];
    }

    $stmt = db()->prepare(
        "SELECT COALESCE(NULLIF(u.phone, ''), (SELECT o.phone FROM orders o WHERE o.customer_id = u.id ORDER BY o.id DESC LIMIT 1))
         FROM users u WHERE u.id = ?"
    );
    $stmt->execute([$user['id']]);
    $phone = (string) $stmt->fetchColumn();
}

// Complete = something that looks like a street with a number, plus city and postcode.
$complete = preg_match('/\d/', $address['address_line']) === 1 && $address['city'] !== '' && $address['postcode'] !== '';

json_response([
    'user'     => $user === null ? null : ['name' => $user['name'], 'role' => $user['role']],
    'cart'     => cart_view(),
    'location' => $delivery['label'] ?? null,
    'address'  => $address,
    'complete' => $complete,
    'phone'    => $phone,
]);