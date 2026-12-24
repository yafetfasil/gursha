<?php
declare(strict_types=1);

try {
    db()->query('SELECT 1');
    json_response(['ok' => true, 'database' => 'reachable']);
} catch (PDOException $e) {
    error_log('Database check failed: ' . $e->getMessage());
    json_response(['ok' => false, 'database' => 'unreachable'], 503);
}