<?php
declare(strict_types=1);

function client_ip(): ?string
{
    $ip = $_SERVER['HTTP_X_REAL_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '';
    return filter_var($ip, FILTER_VALIDATE_IP) !== false ? $ip : null;
}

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
        client_ip(),
    ]);
}