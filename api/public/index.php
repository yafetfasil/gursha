<?php
declare(strict_types=1);

require __DIR__ . '/../src/bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

$routes = [
    'GET /api/health'    => 'health',
    'GET /api/csrf'      => 'csrf',
    'GET /api/me'        => 'me',
    'POST /api/register' => 'register',
    'POST /api/login'    => 'login',
    'POST /api/logout'   => 'logout',
];

$route = $routes["$method $path"] ?? null;

if ($route === null) {
    json_response(['error' => 'Not found'], 404);
}

if ($method === 'POST') {
    require_csrf();
}

require __DIR__ . '/../src/routes/' . $route . '.php';