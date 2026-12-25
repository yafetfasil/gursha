<?php
declare(strict_types=1);

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_AGENT = 'Gursha/1.0 (student project; +https://github.com/yafetfasil/gursha)';

function nominatim_throttle(): void
{
    $fp = fopen(sys_get_temp_dir() . '/gursha-nominatim.lock', 'c+');
    flock($fp, LOCK_EX);
    $last = (float) stream_get_contents($fp);
    $wait = $last + 1.0 - microtime(true);
    if ($wait > 0) {
        usleep((int) ($wait * 1000000));
    }
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, (string) microtime(true));
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
}

function nominatim_search(string $query): ?array
{
    nominatim_throttle();

    $url = NOMINATIM_URL . '?' . http_build_query([
        'q'      => $query,
        'format' => 'jsonv2',
        'limit'  => 1,
    ]);
    $context = stream_context_create(['http' => [
        'header'  => 'User-Agent: ' . NOMINATIM_AGENT . "\r\nAccept-Language: en\r\n",
        'timeout' => 5,
    ]]);

    $body = @file_get_contents($url, false, $context);
    if ($body === false) {
        throw new RuntimeException('Nominatim unreachable');
    }
    $results = json_decode($body, true);
    if (!is_array($results) || $results === []) {
        return null;
    }
    return [
        'lat'   => (float) $results[0]['lat'],
        'lng'   => (float) $results[0]['lon'],
        'label' => (string) $results[0]['display_name'],
    ];
}