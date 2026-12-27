<?php
declare(strict_types=1);

// GET/POST /api/admin/settings: delivery fee rules and commission (BR-66), in everyday units.
// New values apply to new orders only: every order keeps its own fee and commission rate.
// Each change is logged with the old and new value.

$admin = require_user(['admin']);

$fields = [
    // form name => [setting, minimum, maximum, from form to stored, from stored to form]
    'base_fee'         => ['base_fee_cents', 0, 10, fn($v) => (string) (int) round($v * 100), fn($v) => (int) $v / 100],
    'per_km'           => ['per_km_cents', 0, 5, fn($v) => (string) (int) round($v * 100), fn($v) => (int) $v / 100],
    'road_factor'      => ['road_factor', 1, 2, fn($v) => (string) round($v, 2), fn($v) => (float) $v],
    'max_distance_km'  => ['max_distance_m', 1, 30, fn($v) => (string) (int) round($v * 1000), fn($v) => (int) $v / 1000],
    'commission_percent' => ['commission_rate', 0, 50, fn($v) => (string) round($v / 100, 4), fn($v) => round((float) $v * 100, 2)],
];

$current = [];
foreach ($fields as $form => [$name, , , , $toForm]) {
    $current[$form] = $toForm(setting($name));
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $labels = [
        'base_fee' => 'Base fee', 'per_km' => 'Price per km', 'road_factor' => 'Road factor',
        'max_distance_km' => 'Maximum distance', 'commission_percent' => 'Commission',
    ];
    $changes = [];
    $stmt = db()->prepare('UPDATE settings SET value = ? WHERE name = ?');
    foreach ($fields as $form => [$name, $min, $max, $toStored, ]) {
        $value = filter_var(str_replace(',', '.', input($form)), FILTER_VALIDATE_FLOAT);
        if ($value === false || $value < $min || $value > $max) {
            json_response(['error' => $labels[$form] . " must be between $min and $max."], 422);
        }
        $stored = $toStored($value);
        if ($stored !== setting($name)) {
            $changes[$name] = ['from' => setting($name), 'to' => $stored];
        }
    }
    foreach ($changes as $name => $change) {
        $stmt->execute([$change['to'], $name]);
    }
    if ($changes !== []) {
        log_activity($admin['id'], 'admin', 'settings_changed', null, null, $changes);
    }
    json_response(['ok' => true, 'changed' => array_keys($changes)]);
}

json_response(['settings' => $current]);