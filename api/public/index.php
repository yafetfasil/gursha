<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

if ($path === '/api/health') {
    try {
        $pdo = new PDO(
            'mysql:host=' . getenv('DB_HOST') . ';dbname=' . getenv('DB_NAME') . ';charset=utf8mb4',
            getenv('DB_USER'),
            getenv('DB_PASS'),
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
        );
        $pdo->query('SELECT 1');
        echo json_encode(['ok' => true, 'database' => 'reachable']);
    } catch (PDOException $e) {
        error_log('Database check failed: ' . $e->getMessage());
        http_response_code(503);
        echo json_encode(['ok' => false, 'database' => 'unreachable']);
    }
    exit;
}

http_response_code(404);
echo json_encode(['error' => 'Not found']);