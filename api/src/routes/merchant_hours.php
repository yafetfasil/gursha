<?php
declare(strict_types=1);

// POST /api/merchant/restaurant/hours: the merchant's weekly opening hours (BR-17, BR-19).
// The browser sends the whole week as JSON: [{"weekday":1,"opens":"11:00","closes":"15:00"}, ...].
// A day with no periods is closed. Up to 2 periods a day (lunch and dinner). Times are Europe/Rome.

const DAY_NAMES = [1 => 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MAX_PERIODS_PER_DAY = 2;

[$user, $restaurant] = require_merchant();

$periods = json_decode(input('hours', false), true);
if (!is_array($periods) || count($periods) > 7 * MAX_PERIODS_PER_DAY) {
    json_response(['error' => 'The opening hours could not be read. Reload the page and try again.'], 422);
}

// 1. Check every period and group them by day.
$byDay = [];
foreach ($periods as $period) {
    $day = filter_var($period['weekday'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 7]]);
    $opens = $period['opens'] ?? null;
    $closes = $period['closes'] ?? null;
    $time = '/^([01][0-9]|2[0-3]):[0-5][0-9]$/';
    if ($day === false || !is_string($opens) || !is_string($closes)
        || preg_match($time, $opens) !== 1 || preg_match($time, $closes) !== 1) {
        json_response(['error' => 'Please use times like 11:00 or 19:30.'], 422);
    }
    // "HH:MM" strings compare correctly as text: "09:30" < "18:00".
    if ($closes <= $opens) {
        json_response(['error' => 'On ' . DAY_NAMES[$day] . ', closing time must be after opening time. To stay open past midnight, close at 23:59.'], 422);
    }
    $byDay[$day][] = ['opens' => $opens, 'closes' => $closes];
}

// 2. Per day: at most 2 periods, and they must not overlap.
foreach ($byDay as $day => &$list) {
    if (count($list) > MAX_PERIODS_PER_DAY) {
        json_response(['error' => 'On ' . DAY_NAMES[$day] . ', use at most two opening periods.'], 422);
    }
    usort($list, fn(array $a, array $b): int => strcmp($a['opens'], $b['opens']));
    for ($i = 1; $i < count($list); $i++) {
        if ($list[$i]['opens'] < $list[$i - 1]['closes']) {
            json_response(['error' => 'On ' . DAY_NAMES[$day] . ', the two periods overlap.'], 422);
        }
    }
}
unset($list);
ksort($byDay);

// A short readable summary for the activity log, e.g. "Mon 11:00-15:00 19:00-23:00; Tue closed".
function hours_summary(array $byDay): string
{
    $parts = [];
    foreach (DAY_NAMES as $day => $name) {
        $times = array_map(fn(array $p): string => $p['opens'] . '-' . $p['closes'], $byDay[$day] ?? []);
        $parts[] = substr($name, 0, 3) . ' ' . ($times === [] ? 'closed' : implode(' ', $times));
    }
    return implode('; ', $parts);
}

// 3. The current hours, for the log.
$stmt = db()->prepare(
    "SELECT weekday, TIME_FORMAT(opens_at, '%H:%i') AS opens, TIME_FORMAT(closes_at, '%H:%i') AS closes
     FROM opening_hours WHERE restaurant_id = ? ORDER BY weekday, opens_at"
);
$stmt->execute([$restaurant['id']]);
$old = [];
foreach ($stmt as $row) {
    $old[(int) $row['weekday']][] = ['opens' => $row['opens'], 'closes' => $row['closes']];
}

$before = hours_summary($old);
$after = hours_summary($byDay);
if ($before === $after) {
    json_response(['ok' => true, 'changed' => false]);
}

// 4. Replace the week in one transaction: never half old, half new.
$pdo = db();
$pdo->beginTransaction();
$pdo->prepare('DELETE FROM opening_hours WHERE restaurant_id = ?')->execute([$restaurant['id']]);
$insert = $pdo->prepare('INSERT INTO opening_hours (restaurant_id, weekday, opens_at, closes_at) VALUES (?, ?, ?, ?)');
foreach ($byDay as $day => $list) {
    foreach ($list as $period) {
        $insert->execute([$restaurant['id'], $day, $period['opens'], $period['closes']]);
    }
}
log_activity($user['id'], 'merchant', 'hours_updated', 'restaurant', $restaurant['id'], ['from' => $before, 'to' => $after]);
$pdo->commit();

json_response(['ok' => true, 'changed' => true]);