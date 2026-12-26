<?php
declare(strict_types=1);

// Structured address parts (from Nominatim's addressdetails) and the customer's saved address (BR-62).

function empty_address_parts(): array
{
    return ['address_line' => '', 'city' => '', 'postcode' => ''];
}

function address_parts(array $address): array
{
    $road = $address['road'] ?? $address['pedestrian'] ?? $address['square'] ?? $address['footway'] ?? $address['residential'] ?? '';
    return [
        'address_line' => mb_substr(trim($road . ' ' . ($address['house_number'] ?? '')), 0, 120),
        'city'         => mb_substr($address['city'] ?? $address['town'] ?? $address['village'] ?? $address['municipality'] ?? '', 0, 80),
        'postcode'     => mb_substr($address['postcode'] ?? '', 0, 10),
    ];
}

function saved_address(int $userId): ?array
{
    $stmt = db()->prepare(
        'SELECT label, lat, lng, address_line, city, postcode, rider_notes FROM customer_addresses WHERE user_id = ?'
    );
    $stmt->execute([$userId]);
    return $stmt->fetch() ?: null;
}

// Saves the session's delivery location; $details (from checkout) replace the address parts and notes.
// A new pin without details clears the rider notes, which belonged to the old place.
function save_customer_address(int $userId, array $delivery, ?array $details = null): void
{
    $parts = $details ?? ($delivery['parts'] ?? empty_address_parts());
    $stmt = db()->prepare(
        'INSERT INTO customer_addresses (user_id, label, lat, lng, address_line, city, postcode, rider_notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) AS new
         ON DUPLICATE KEY UPDATE label = new.label, lat = new.lat, lng = new.lng, address_line = new.address_line,
                                 city = new.city, postcode = new.postcode, rider_notes = new.rider_notes'
    );
    $stmt->execute([
        $userId, mb_substr($delivery['label'], 0, 255), round($delivery['lat'], 6), round($delivery['lng'], 6),
        $parts['address_line'], $parts['city'], $parts['postcode'], $details['rider_notes'] ?? null,
    ]);
}

function delivery_from_saved(array $row): array
{
    return [
        'label'   => $row['label'],
        'lat'     => (float) $row['lat'],
        'lng'     => (float) $row['lng'],
        'geo_lat' => (float) $row['lat'],
        'geo_lng' => (float) $row['lng'],
        'parts'   => ['address_line' => $row['address_line'], 'city' => $row['city'], 'postcode' => $row['postcode']],
    ];
}