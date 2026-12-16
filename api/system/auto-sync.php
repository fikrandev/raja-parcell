<?php
/**
 * System - Auto Sync & Migration API
 * GET /api/system/auto-sync.php
 * Automatically runs pending schema migrations once per APP_RELEASE_VERSION
 * and returns the current app release version for client cache invalidation.
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../auto-migrate.php';

header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$sync = rp_run_auto_migrate(false);

jsonResponse([
    'success' => true,
    'data' => [
        'version' => $sync['version'],
        'migrated' => (bool) $sync['migrated'],
        'opcache_cleared' => (bool) $sync['opcache_cleared']
    ]
]);
