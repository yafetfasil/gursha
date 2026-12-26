<?php
declare(strict_types=1);

// POST /api/orders: place and pay (simulated) for the session cart.
// BR-30/31/33/65: the cart is re-checked here. BR-34/68/77: fee, distance and commission are copied
// into the order. BR-36/78: order, lines, first status and ledger rows in one transaction.

const MAX_REF_ATTEMPTS = 5;

$user = require_user(['customer']);

$cart = cart_view();
if ($cart['lines'] === []) {
    json_response(['error' => 'Your cart is empty.'], 409);
}
if (!$cart['can_checkout']) {
    json_response(['error' => $cart['problems'][0]['message'], 'problems' => $cart['problems']], 409);
}

$addressLine = input('address_line');
$city        = input('city');
$postcode    = input('postcode');
$phone       = input('phone');
$notes       = input('rider_notes');

if (mb_strlen($addressLine) < 3 || mb_strlen($addressLine) > 120) {
    json_response(['error' => 'Please enter your street and number.'], 422);
}
if (mb_strlen($city) < 2 || mb_strlen($city) > 80) {
    json_response(['error' => 'Please enter your city.'], 422);
}
if (preg_match('/^[A-Za-z0-9 -]{3,10}$/', $postcode) !== 1) {
    json_response(['error' => 'Please enter a valid postcode.'], 422);
}
if (preg_match('/^\+?[0-9 ]{6,20}$/', $phone) !== 1) {
    json_response(['error' => 'Please enter a phone number we can reach you on.'], 422);
}
if (mb_strlen($notes) > 200) {
    json_response(['error' => 'Keep the notes for the rider under 200 characters.'], 422);
}

$location = delivery_location();
$restaurant = $cart['restaurant'];
$subtotal = $cart['subtotal_cents'];
$fee = $cart['fee_cents'];
$rate = setting('commission_rate');
$commission = (int) round($subtotal * (float) $rate);
$total = $subtotal + $fee;

$pdo = db();
$pdo->beginTransaction();
try {
    $insert = $pdo->prepare(
        "INSERT INTO orders (ref_code, customer_id, restaurant_id, status, address_line, city, postcode,
                             delivery_lat, delivery_lng, distance_m, phone, rider_notes,
                             subtotal_cents, delivery_fee_cents, commission_rate, commission_cents, total_cents, payment_status)
         VALUES (?, ?, ?, 'placed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid')"
    );
    $ref = null;
    for ($attempt = 1; $ref === null; $attempt++) {
        $candidate = new_order_ref();
        try {
            $insert->execute([
                $candidate, $user['id'], $restaurant['id'], $addressLine, $city, strtoupper($postcode),
                round($location['lat'], 6), round($location['lng'], 6), $restaurant['distance_m'], $phone,
                $notes === '' ? null : $notes, $subtotal, $fee, $rate, $commission, $total,
            ]);
            $ref = $candidate;
        } catch (PDOException $e) {
            if ((int) $e->errorInfo[1] !== 1062 || $attempt >= MAX_REF_ATTEMPTS) {
                throw $e;
            }
        }
    }
    $orderId = (int) $pdo->lastInsertId();

    $line = $pdo->prepare(
        'INSERT INTO order_items (order_id, menu_item_id, name_snapshot, unit_price_cents, quantity) VALUES (?, ?, ?, ?, ?)'
    );
    foreach ($cart['lines'] as $item) {
        $line->execute([$orderId, $item['item_id'], $item['name'], $item['price_cents'], $item['quantity']]);
    }

    record_status($pdo, $orderId, 'placed', $user['id'], 'customer');

    // BR-74: the payment is held by the platform until delivery.
    ledger_move($pdo, $orderId, 'payment_held', [
        ['customer', $user['id'], -$total],
        ['platform', null, $total],
    ], $user['id']);

    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
}

cart_put(null);

save_customer_address($user['id'], $location, [
    'address_line' => $addressLine,
    'city'         => $city,
    'postcode'     => strtoupper($postcode),
    'rider_notes'  => $notes === '' ? null : $notes,
]);
db()->prepare("UPDATE users SET phone = ? WHERE id = ? AND (phone IS NULL OR phone = '')")->execute([$phone, $user['id']]);

json_response([
    'ok'         => true,
    'ref'        => $ref,
    'restaurant' => $restaurant['name'],
    'total_cents'=> $total,
], 201);