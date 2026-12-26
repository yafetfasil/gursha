<?php
declare(strict_types=1);

// Earnings and statements for merchants and riders (BR-79). Everything is read from the ledger:
// a balance is the sum of the account's rows. Times are stored in UTC and shown in local time.

const LOCAL_TIMEZONE = 'Europe/Rome';
const EARNING_KINDS = ['merchant' => 'merchant_share', 'rider' => 'rider_fee'];

function local_tz(): DateTimeZone
{
    static $tz = null;
    return $tz ??= new DateTimeZone(LOCAL_TIMEZONE);
}

function utc_string(DateTimeImmutable $local): string
{
    return $local->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
}

function to_local(string $utc): DateTimeImmutable
{
    return (new DateTimeImmutable($utc, new DateTimeZone('UTC')))->setTimezone(local_tz());
}

function week_start(DateTimeImmutable $day): DateTimeImmutable
{
    return $day->setTime(0, 0)->modify('monday this week');
}

// Parses YYYY-MM-DD (or YYYY-MM with $month) from the query string; anything else means "now".
function requested_date(string $key, bool $month = false): DateTimeImmutable
{
    $value = $_GET[$key] ?? '';
    $pattern = $month ? '/^\d{4}-\d{2}$/' : '/^\d{4}-\d{2}-\d{2}$/';
    $now = new DateTimeImmutable('now', local_tz());
    if (!is_string($value) || preg_match($pattern, $value) !== 1) {
        return $now;
    }
    $date = DateTimeImmutable::createFromFormat($month ? '!Y-m' : '!Y-m-d', $value, local_tz());
    if ($date === false || $date > $now) {
        return $now;
    }
    return $date;
}

// The ledger account behind the logged-in merchant or rider: [type, id].
function earnings_account(array $user): array
{
    return [$user['role'], (int) $user['id']];
}

function first_entry(string $type, int $id): ?DateTimeImmutable
{
    $stmt = db()->prepare('SELECT MIN(created_at) FROM ledger_entries WHERE account_type = ? AND account_id = ?');
    $stmt->execute([$type, $id]);
    $first = $stmt->fetchColumn();
    return $first ? to_local((string) $first) : null;
}