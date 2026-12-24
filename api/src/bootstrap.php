<?php
declare(strict_types=1);

require __DIR__ . '/http.php';
require __DIR__ . '/db.php';
require __DIR__ . '/log.php';

set_exception_handler(function (Throwable $e): void {
    error_log((string) $e);
    json_response(['error' => 'Something went wrong'], 500);
});