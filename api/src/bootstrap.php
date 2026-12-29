<?php
declare(strict_types=1);

require __DIR__ . '/http.php';
require __DIR__ . '/checks.php';
require __DIR__ . '/db.php';
require __DIR__ . '/log.php';
require __DIR__ . '/session.php';
require __DIR__ . '/catalog.php';
require __DIR__ . '/fees.php';
require __DIR__ . '/geocode.php';
require __DIR__ . '/reverse_geocode.php';
require __DIR__ . '/addresses.php';
require __DIR__ . '/merchant.php';
require __DIR__ . '/cart.php';
require __DIR__ . '/orders.php';
require __DIR__ . '/earnings.php';
require __DIR__ . '/admin.php';
require __DIR__ . '/payouts.php';
require __DIR__ . '/uploads.php';
require __DIR__ . '/mailer.php';
set_exception_handler(function (Throwable $e): void {
    error_log((string) $e);
    json_response(['error' => 'Something went wrong'], 500);
});