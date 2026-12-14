<?php

declare(strict_types=1);

$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: {$origin}");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Headers: Content-Type, X-User-Id');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

require_once __DIR__ . '/loadEnv.php';
require_once __DIR__ . '/response.php';

use Lib\Router;

$envPath = dirname(__DIR__) . '/.env';
if (is_file($envPath)) {
    \Lib\loadEnv($envPath);
}

spl_autoload_register(static function (string $class): void {
    $prefixes = [
        'Controllers\\' => dirname(__DIR__) . '/Controllers/',
        'Lib\\' => dirname(__DIR__) . '/lib/',
        'Models\\' => dirname(__DIR__) . '/models/',
    ];

    foreach ($prefixes as $prefix => $directory) {
        if (strncmp($class, $prefix, strlen($prefix)) !== 0) {
            continue;
        }

        $relative = str_replace('\\', '/', substr($class, strlen($prefix))) . '.php';
        $file = $directory . $relative;
        if (!is_file($file)) {
            $file = dirname(__DIR__) . '/' . strtolower(rtrim($prefix, '\\')) . '/' . $relative;
        }
        if (is_file($file)) {
            require $file;
        }

        return;
    }
});

$router = new Router();
$registerRoutes = require dirname(__DIR__) . '/routes/api.php';
$registerRoutes($router);

return $router;