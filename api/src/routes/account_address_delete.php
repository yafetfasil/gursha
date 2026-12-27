<?php
declare(strict_types=1);

// POST /api/account/address/delete: removes the customer's saved delivery address. Addresses on
// past orders stay with those orders.

$user = require_user(['customer']);

$stmt = db()->prepare('DELETE FROM customer_addresses WHERE user_id = ?');
$stmt->execute([$user['id']]);
if ($stmt->rowCount() > 0) {
    log_activity($user['id'], 'customer', 'saved_address_removed', 'user', $user['id']);
}

json_response(['ok' => true]);