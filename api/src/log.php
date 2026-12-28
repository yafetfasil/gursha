<?php
declare(strict_types=1);

function client_ip(): ?string
{
    $ip = $_SERVER['HTTP_X_REAL_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '';
    return filter_var($ip, FILTER_VALIDATE_IP) !== false ? $ip : null;
}

// The IP address is kept only where it helps against abuse: security events and applications
// (limited per network). Everything else is logged without it.
const LOG_IP_ACTIONS = [
    'login_locked', 'login_blocked', 'login_temp_password_expired',
    'password_reset_requested', 'password_reset_refused', 'password_reset_unknown_email',
    'password_reset_email_failed', 'password_reset_completed', 'password_changed',
    'application_submitted',
];

function log_activity(?int $actorId, ?string $actorRole, string $action, ?string $targetType = null, ?int $targetId = null, ?array $details = null): void
{
    $stmt = db()->prepare(
        'INSERT INTO activity_log (actor_id, actor_role, action, target_type, target_id, details, ip)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $actorId,
        $actorRole,
        $action,
        $targetType,
        $targetId,
        $details === null ? null : json_encode($details, JSON_THROW_ON_ERROR),
        in_array($action, LOG_IP_ACTIONS, true) ? client_ip() : null,
    ]);
}