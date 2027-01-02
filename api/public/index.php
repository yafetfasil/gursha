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
    'GET /api/cuisines'    => 'cuisines',
    'POST /api/register'   => 'register',
    'POST /api/login'      => 'login',
    'POST /api/logout'     => 'logout',
    'POST /api/geocode'  => 'geocode',
    'POST /api/location' => 'location',
    'POST /api/applications/merchant' => 'apply_merchant',
    'POST /api/applications/rider' => 'apply_rider',
    'GET /api/rider/status' => 'rider_status',
    'POST /api/rider/status' => 'rider_status',
    'GET /api/rider/orders' => 'rider_orders',
    'GET /api/earnings' => 'earnings',
    'GET /api/statement' => 'statement',
    'GET /api/application' => 'application',
    'GET /api/admin/applications' => 'admin_applications',
    'GET /api/admin/dashboard' => 'admin_dashboard',
    'GET /api/admin/orders' => 'admin_orders',
    'GET /api/admin/users' => 'admin_users',
    'GET /api/admin/restaurants' => 'admin_restaurants',
    'GET /api/admin/money' => 'admin_money',
    'GET /api/admin/problems' => 'admin_problems',
    'GET /api/admin/activity' => 'admin_activity',
    'GET /api/admin/settings' => 'admin_settings',
    'POST /api/admin/settings' => 'admin_settings',
    'GET /api/account' => 'account',
    'POST /api/account' => 'account',
    'POST /api/account/address/delete' => 'account_address_delete',
    'POST /api/account/password' => 'account_password',
    'POST /api/password-reset/request' => 'password_reset_request',
    'POST /api/password-reset/confirm' => 'password_reset_confirm',
    'GET /api/admin/money/earnings' => 'admin_money_earnings',
    'POST /api/admin/payouts' => 'admin_payout_run',
    'GET /api/merchant/restaurant' => 'merchant_restaurant',
    'POST /api/merchant/restaurant' => 'merchant_profile',
    'POST /api/merchant/restaurant/photo' => 'merchant_cover',
    'POST /api/merchant/restaurant/pause' => 'merchant_pause',
    'POST /api/merchant/restaurant/hours' => 'merchant_hours',
    'GET /api/merchant/menu' => 'merchant_menu',
    'GET /api/merchant/orders' => 'merchant_orders',
    'GET /api/cart' => 'cart',
    'POST /api/cart/items' => 'cart_item',
    'POST /api/cart/clear' => 'cart_clear',
    'GET /api/checkout' => 'checkout',
    'POST /api/orders' => 'order_place',
    'GET /api/orders' => 'orders_list',
    'POST /api/merchant/categories' => 'merchant_category_save',
    'POST /api/merchant/items' => 'merchant_item_save',
];

$patternRoutes = [
    'GET #^/api/restaurants/([0-9]+)$#' => 'restaurant',
    'POST #^/api/admin/applications/([0-9]+)/approve$#' => 'admin_approve',
    'POST #^/api/admin/applications/([0-9]+)/reject$#' => 'admin_reject',
    'POST #^/api/merchant/categories/([0-9]+)$#' => 'merchant_category_save',
    'POST #^/api/merchant/categories/([0-9]+)/delete$#' => 'merchant_category_delete',
    'POST #^/api/merchant/items/([0-9]+)$#' => 'merchant_item_save',
    'POST #^/api/merchant/items/([0-9]+)/availability$#' => 'merchant_item_availability',
    'POST #^/api/merchant/items/([0-9]+)/archive$#' => 'merchant_item_archive',
    'POST #^/api/merchant/orders/([A-Z0-9]{5})/(accept|reject|ready)$#' => 'merchant_order_action',
    'GET #^/api/orders/([A-Z0-9]{5})$#' => 'order_view',
    'POST #^/api/orders/([A-Z0-9]{5})/cancel$#' => 'order_cancel',
    'POST #^/api/orders/([A-Z0-9]{5})/report$#' => 'order_report',
    'GET #^/api/problem-photos/([a-f0-9]{32}\.jpg)$#' => 'problem_photo',
    'GET #^/api/covers/([a-f0-9]{32}\.jpg)$#' => 'cover_photo',
    'POST #^/api/admin/orders/([A-Z0-9]{5})/problem$#' => 'admin_problem_decide',
    'GET #^/api/admin/orders/([A-Z0-9]{5})$#' => 'admin_order_view',
    'POST #^/api/admin/users/([0-9]+)/(suspend|reactivate)$#' => 'admin_user_action',
    'POST #^/api/admin/users/([0-9]+)/reset-password$#' => 'admin_password_reset',
    'POST #^/api/admin/users/([0-9]+)/reset-link$#' => 'admin_reset_link',
    'POST #^/api/admin/users/([0-9]+)/reopen$#' => 'admin_reopen',
    'GET #^/api/admin/restaurants/([0-9]+)$#' => 'admin_restaurant_view',
    'POST #^/api/admin/restaurants/([0-9]+)$#' => 'admin_restaurant_action',
    'POST #^/api/admin/restaurants/([0-9]+)/(suspend|reactivate)$#' => 'admin_restaurant_action',
    'POST #^/api/admin/restaurants/([0-9]+)/items/([0-9]+)/(hide|restore|sold-out|available)$#' => 'admin_item_action',
    'POST #^/api/admin/orders/([A-Z0-9]{5})/(advance|cancel|release)$#' => 'admin_order_action',
    'POST #^/api/rider/orders/([A-Z0-9]{5})/(claim|release|picked-up|delivered)$#' => 'rider_order_action',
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