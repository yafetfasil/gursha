<?php
declare(strict_types=1);

require __DIR__ . '/../src/bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

$routes = [
    'GET /api/health' => 'health',
    'POST /api/register' => 'register',
];

$route = $routes["$method $path"] ?? null;

if ($route === null) {
    json_response(['error' => 'Not found'], 404);
}

require __DIR__ . '/../src/routes/' . $route . '.php';