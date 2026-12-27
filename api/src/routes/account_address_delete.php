<?php
declare(strict_types=1);

// POST /api/account/address/delete: removes the customer's saved delivery address, and the address
// this session is browsing with (the home page pill). Addresses on past orders stay with those orders.

$user = require_user(['customer']);

$stmt = db()->prepare('DELETE FROM customer_addresses WHERE user_id = ?');
$stmt->execute([$user['id']]);
unset($_SESSION['delivery']);
if ($stmt->rowCount() > 0) {
    log_activity($user['id'], 'customer', 'saved_address_removed', 'user', $user['id']);
}

json_response(['ok' => true]);