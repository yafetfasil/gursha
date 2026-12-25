<?php
declare(strict_types=1);

require __DIR__ . '/../src/bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

$routes = [
    'GET /api/health'      => 'health',
    'GET /api/csrf'        => 'csrf',
    'GET /api/me'          => 'me',
    'GET /api/restaurants' => 'restaurants',
    'POST /api/register'   => 'register',
    'POST /api/login'      => 'login',
    'POST /api/logout'     => 'logout',
    'POST /api/geocode'  => 'geocode',
    'POST /api/location' => 'location',
    'POST /api/applications/merchant' => 'apply_merchant',
    'GET /api/application' => 'application',
    'GET /api/admin/applications' => 'admin_applications',
    'GET /api/merchant/restaurant' => 'merchant_restaurant',
    'POST /api/merchant/restaurant' => 'merchant_profile',
    'POST /api/merchant/restaurant/pause' => 'merchant_pause',
    'POST /api/merchant/restaurant/hours' => 'merchant_hours',
];

$patternRoutes = [
    'GET #^/api/restaurants/([0-9]+)$#' => 'restaurant',
    'POST #^/api/admin/applications/([0-9]+)/approve$#' => 'admin_approve',
    'POST #^/api/admin/applications/([0-9]+)/reject$#' => 'admin_reject',
];

$route = $routes["$method $path"] ?? null;
$params = [];

if ($route === null) {
    foreach ($patternRoutes as $key => $name) {
        [$routeMethod, $regex] = explode(' ', $key, 2);
        if ($routeMethod === $method && preg_match($regex, $path, $matches) === 1) {
            $route = $name;
            $params = array_slice($matches, 1);
            break;
        }
    }
}

if ($route === null) {
    json_response(['error' => 'Not found'], 404);
}

if ($method === 'POST') {
    require_csrf();
}

require __DIR__ . '/../src/routes/' . $route . '.php';