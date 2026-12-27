<?php
declare(strict_types=1);

// Helpers for the admin area.

// One order by reference with everything the admin pages need; 404 if it does not exist.
function admin_order(string $ref): array
{
    $stmt = db()->prepare(
        "SELECT o.*, r.name AS restaurant_name, r.phone AS restaurant_phone, r.owner_id,
                c.name AS customer_name, c.email AS customer_email, rider.name AS rider_name,
                DATE_FORMAT(o.created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_iso
         FROM orders o
         JOIN restaurants r ON r.id = o.restaurant_id
         JOIN users c ON c.id = o.customer_id
         LEFT JOIN users rider ON rider.id = o.rider_id
         WHERE o.ref_code = ?"
    );
    $stmt->execute([$ref]);
    $order = $stmt->fetch();
    if ($order === false) {
        json_response(['error' => 'Order not found.'], 404);
    }
    return $order;
}

// The one step forward an admin may take from a status (BR-42, BR-43), or null.
function admin_next_status(string $status): ?string
{
    $index = array_search($status, ORDER_STEPS, true);
    return ($index === false || $index === count(ORDER_STEPS) - 1) ? null : ORDER_STEPS[$index + 1];
}