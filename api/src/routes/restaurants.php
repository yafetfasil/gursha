<?php
declare(strict_types=1);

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

json_response([
    'restaurants' => $list,
    'location'    => $location['label'] ?? null,
]);