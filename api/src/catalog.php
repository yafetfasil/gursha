<?php
declare(strict_types=1);

const PLATFORM_TIMEZONE = 'Europe/Rome';
const RIDER_MINUTES_PER_KM = 3;
const PICKUP_BUFFER_MINUTES = 5;
// The cuisines a restaurant can choose: an allow-list, the one source for every form (GET /api/cuisines).
// The home page only shows chips for cuisines that restaurants near the customer actually have.
const CUISINES = [
    'African', 'American', 'Bakery', 'Breakfast & brunch', 'Burgers', 'Chicken', 'Chinese', 'Coffee & tea',
    'Desserts', 'Ethiopian', 'Gelato', 'Greek', 'Healthy', 'Indian', 'Italian', 'Japanese',
    'Kebab', 'Korean', 'Lebanese', 'Mexican', 'Middle Eastern', 'Pasta', 'Pizza', 'Poke', 'Salads',
    'Sandwiches', 'Seafood', 'Sicilian', 'Street food', 'Sushi', 'Thai', 'Turkish', 'Vegan', 'Vegetarian',
    'Vietnamese', 'Other',
];

function platform_now(): DateTimeImmutable
{
    return new DateTimeImmutable('now', new DateTimeZone(PLATFORM_TIMEZONE));
}

// Estimated minutes from order to door: preparation, the ride at 3 min/km (spec), and the pickup.
function eta_minutes(int $prepMinutes, int $distanceM): int
{
    return $prepMinutes + (int) ceil($distanceM * RIDER_MINUTES_PER_KM / 1000) + PICKUP_BUFFER_MINUTES;
}

function remember_delivery(array $place): void
{
    start_session();
    $_SESSION['delivery'] = [
        'label'   => $place['label'],
        'lat'     => (float) $place['lat'],
        'lng'     => (float) $place['lng'],
        'geo_lat' => (float) $place['lat'],
        'geo_lng' => (float) $place['lng'],
        'parts'   => $place['parts'] ?? empty_address_parts(),
    ];
}

function delivery_location(): ?array
{
    start_session();
    return $_SESSION['delivery'] ?? null;
}

function fetch_restaurants(?int $onlyId = null): array
{
    $now = platform_now();
    $weekday = (int) $now->format('N');
    $time = $now->format('H:i:s');
    $location = delivery_location();

    $sql = "SELECT r.id, r.name, r.description, r.cuisine, r.image_path, r.hero_image_path, r.address,
                   r.lat, r.lng, r.min_order_cents, r.prep_minutes, r.is_paused,
                   EXISTS (SELECT 1 FROM opening_hours h
                           WHERE h.restaurant_id = r.id AND h.weekday = ?
                             AND h.opens_at <= ? AND h.closes_at > ?) AS is_open,
                   (SELECT MIN(h.opens_at) FROM opening_hours h
                     WHERE h.restaurant_id = r.id AND h.weekday = ? AND h.opens_at > ?) AS opens_next
            FROM restaurants r
            WHERE r.status = 'live'
              AND EXISTS (SELECT 1 FROM users o WHERE o.id = r.owner_id AND o.status = 'active')
              AND EXISTS (SELECT 1 FROM menu_items m
                          WHERE m.restaurant_id = r.id AND m.is_available = 1 AND m.is_archived = 0)";
    $values = [$weekday, $time, $time, $weekday, $time];

    if ($onlyId !== null) {
        $sql .= ' AND r.id = ?';
        $values[] = $onlyId;
    }
    $sql .= ' ORDER BY r.name';

    $stmt = db()->prepare($sql);
    $stmt->execute($values);

    $list = [];
    foreach ($stmt as $row) {
        $item = [
            'id'              => (int) $row['id'],
            'name'            => $row['name'],
            'description'     => $row['description'],
            'cuisine'         => $row['cuisine'],
            'image'           => $row['image_path'],
            'hero_image'      => $row['hero_image_path'],
            'address'         => $row['address'],
            'min_order_cents' => (int) $row['min_order_cents'],
            'prep_minutes'    => (int) $row['prep_minutes'],
            'is_open'         => (bool) $row['is_open'],
            'is_paused'       => (bool) $row['is_paused'],
            'opens_next'      => $row['opens_next'] === null ? null : substr($row['opens_next'], 0, 5),
        ];

        if ($location !== null) {
            $quote = delivery_quote((float) $row['lat'], (float) $row['lng'], $location['lat'], $location['lng']);
            $item['distance_m']  = $quote['distance_m'];
            $item['fee_cents']   = $quote['fee_cents'];
            $item['in_range']    = $quote['in_range'];
            $item['eta_minutes'] = eta_minutes($item['prep_minutes'], $quote['distance_m']);
        }

        $list[] = $item;
    }
    return $list;
}