<?php
declare(strict_types=1);

// Reverse geocoding: turn a map pin (lat, lng) into a readable address label.
// Same rules as the forward lookup in geocode.php: server-side only, one request per second
// app-wide (nominatim_throttle), an identifying User-Agent, and answers cached in geocode_cache.

function nominatim_reverse(float $lat, float $lng): ?string
{
    nominatim_throttle();

    $url = 'https://nominatim.openstreetmap.org/reverse?' . http_build_query([
        'format' => 'jsonv2',
        'lat'    => sprintf('%.6F', $lat),
        'lon'    => sprintf('%.6F', $lng),
        'zoom'   => 18,          // 18 = building level
        'addressdetails' => 0,
    ]);
    $context = stream_context_create(['http' => [
        'method'        => 'GET',
        'header'        => "User-Agent: Gursha/1.0 (student project; +https://github.com/yafetfasil/gursha)\r\n"
                         . "Accept-Language: en\r\n",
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
        return null;   // open sea, or nothing mapped there
    }
    return (string) $data['display_name'];
}

// Cached wrapper. Pins are rounded to 4 decimals (about 10 m) for the cache key,
// so dragging the pin a few metres does not cost a new request.
function reverse_label(float $lat, float $lng): ?string
{
    $key = sprintf('reverse:%.4F,%.4F', $lat, $lng);
    $hash = hash('sha256', $key);

    $stmt = db()->prepare('SELECT display_name FROM geocode_cache WHERE query_hash = ?');
    $stmt->execute([$hash]);
    $cached = $stmt->fetchColumn();
    if ($cached !== false) {
        return (string) $cached;
    }

    $label = nominatim_reverse($lat, $lng);
    if ($label !== null) {
        $stmt = db()->prepare(
            'INSERT IGNORE INTO geocode_cache (query_hash, query_text, lat, lng, display_name) VALUES (?, ?, ?, ?, ?)'
        );
        $stmt->execute([$hash, $key, round($lat, 6), round($lng, 6), mb_substr($label, 0, 255)]);
    }
    return $label;
}