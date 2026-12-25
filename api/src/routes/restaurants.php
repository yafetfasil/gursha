<?php
declare(strict_types=1);

// GET /api/restaurants: the restaurant list for the home page.
// Each restaurant also carries the names of its dishes, so the page can search
// restaurants, cuisines and dishes instantly in the browser (round 41).

$list = fetch_restaurants();
$location = delivery_location();

if ($location !== null) {
    $list = array_values(array_filter($list, function (array $restaurant): bool {
        return $restaurant['in_range'];
    }));
    usort($list, function (array $a, array $b): int {
        return $a['distance_m'] <=> $b['distance_m'];
    });
}

// One query for all dish names (not one per restaurant: that would be the "N+1 queries" mistake).
$dishes = [];
$stmt = db()->query('SELECT restaurant_id, name FROM menu_items WHERE is_archived = 0 ORDER BY id');
foreach ($stmt as $row) {
    $dishes[(int) $row['restaurant_id']][] = $row['name'];
}
foreach ($list as &$restaurant) {
    $restaurant['dishes'] = $dishes[$restaurant['id']] ?? [];
}
unset($restaurant);   // break the reference left by foreach (&) so it can't be overwritten by accident

json_response([
    'restaurants' => $list,
    'location'    => $location['label'] ?? null,
]);