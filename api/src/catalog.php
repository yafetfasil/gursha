<?php
declare(strict_types=1);

const PLATFORM_TIMEZONE = 'Europe/Rome';

function platform_now(): DateTimeImmutable
{
    return new DateTimeImmutable('now', new DateTimeZone(PLATFORM_TIMEZONE));
}

function fetch_restaurants(?int $onlyId = null): array
{
    $now = platform_now();
    $weekday = (int) $now->format('N');
    $time = $now->format('H:i:s');

    $sql = "SELECT r.id, r.name, r.description, r.cuisine, r.image_path, r.address,
                   r.min_order_cents, r.prep_minutes, r.is_paused,
                   EXISTS (SELECT 1 FROM opening_hours h
                           WHERE h.restaurant_id = r.id AND h.weekday = ?
                             AND h.opens_at <= ? AND h.closes_at > ?) AS is_open,
                   (SELECT MIN(h.opens_at) FROM opening_hours h
                     WHERE h.restaurant_id = r.id AND h.weekday = ? AND h.opens_at > ?) AS opens_next
            FROM restaurants r
            WHERE r.status = 'live'";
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
        $list[] = [
            'id'              => (int) $row['id'],
            'name'            => $row['name'],
            'description'     => $row['description'],
            'cuisine'         => $row['cuisine'],
            'image'           => $row['image_path'],
            'address'         => $row['address'],
            'min_order_cents' => (int) $row['min_order_cents'],
            'prep_minutes'    => (int) $row['prep_minutes'],
            'is_open'         => (bool) $row['is_open'],
            'is_paused'       => (bool) $row['is_paused'],
            'opens_next'      => $row['opens_next'] === null ? null : substr($row['opens_next'], 0, 5),
        ];
    }
    return $list;
}