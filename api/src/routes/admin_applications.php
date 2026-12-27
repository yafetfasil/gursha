<?php
declare(strict_types=1);

// GET /api/admin/applications: the queue of pending merchants and riders (admin only).

require_user(['admin']);

$stmt = db()->query(
    "SELECT u.id, u.name, u.email, u.phone, u.role, u.created_at,
            r.name AS restaurant, r.cuisine, r.description, r.image_path, r.address, r.lat, r.lng, p.vehicle
     FROM users u
     LEFT JOIN restaurants r ON r.owner_id = u.id
     LEFT JOIN rider_profiles p ON p.user_id = u.id
     WHERE u.status = 'pending' AND u.role IN ('merchant', 'rider')
     ORDER BY u.created_at"
);

$applications = [];
foreach ($stmt as $row) {
    $applications[] = [
        'id'           => (int) $row['id'],
        'role'         => $row['role'],
        'name'         => $row['name'],
        'email'        => $row['email'],
        'phone'        => $row['phone'],
        'submitted_at' => $row['created_at'],
        'restaurant'   => $row['restaurant'],
        'cuisine'      => $row['cuisine'],
        'description'  => $row['description'],
        'image'        => $row['image_path'],
        'address'      => $row['address'],
        'lat'          => $row['lat'] === null ? null : (float) $row['lat'],
        'lng'          => $row['lng'] === null ? null : (float) $row['lng'],
        'vehicle'      => $row['vehicle'],
    ];
}

json_response(['applications' => $applications]);