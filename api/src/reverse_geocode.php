<?php
declare(strict_types=1);

// Reverse geocoding: map pin -> address label and parts. Same throttle, User-Agent and cache as geocode.php.

function nominatim_reverse(float $lat, float $lng): ?array
{
    nominatim_throttle();

    $url = 'https://nominatim.openstreetmap.org/reverse?' . http_build_query([
        'format'         => 'jsonv2',
        'lat'            => sprintf('%.6F', $lat),
        'lon'            => sprintf('%.6F', $lng),
        'zoom'           => 18,
        'addressdetails' => 1,
    ]);
    $context = stream_context_create(['http' => [
        'method'        => 'GET',
        'header'        => 'User-Agent: ' . NOMINATIM_AGENT . "\r\nAccept-Language: en\r\n",
        'timeout'       => 5,
        'ignore_errors' => true,
    ]]);

    $body = @file_get_contents($url, false, $context);
    $status = isset($http_response_header[0]) ? (int) explode(' ', $http_response_header[0])[1] : 0;
    if ($body === false || $status !== 200) {
        throw new RuntimeException('Nominatim reverse answered HTTP ' . $status);
    }

    $data = json_decode($body, true);
    if (!is_array($data) || isset($data['error']) || empty($data['display_name'])) {
        return null;
    }
    return [
        'label' => (string) $data['display_name'],
        'parts' => address_parts($data['address'] ?? []),
    ];
}

// Cached by the pin rounded to 4 decimals (about 10 m).
function reverse_place(float $lat, float $lng): ?array
{
    $key = sprintf('reverse:%.4F,%.4F', $lat, $lng);
    $hash = hash('sha256', $key);

    $stmt = db()->prepare('SELECT display_name, address_json FROM geocode_cache WHERE query_hash = ?');
    $stmt->execute([$hash]);
    $cached = $stmt->fetch();
    if ($cached !== false) {
        return [
            'label' => (string) $cached['display_name'],
            'parts' => json_decode((string) $cached['address_json'], true) ?: empty_address_parts(),
        ];
    }

    $place = nominatim_reverse($lat, $lng);
    if ($place !== null) {
        $stmt = db()->prepare(
            'INSERT IGNORE INTO geocode_cache (query_hash, query_text, lat, lng, display_name, address_json) VALUES (?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $hash, $key, round($lat, 6), round($lng, 6),
            mb_substr($place['label'], 0, 255), json_encode($place['parts'], JSON_UNESCAPED_UNICODE),
        ]);
    }
    return $place;
}