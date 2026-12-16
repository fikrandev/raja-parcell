<?php
/**
 * Push - Get VAPID Public Key API
 * GET /api/push/vapid-key.php
 * Auth: Any authenticated user
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../webpush.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = getAuthUser();
$db = getDB();
ensurePushSchema($db);

try {
    $vapid = rp_get_vapid_keys($db);
    jsonResponse([
        'success' => true,
        'data' => [
            'public_key' => $vapid['public_key']
        ]
    ]);
} catch (Throwable $e) {
    jsonResponse([
        'success' => false,
        'message' => 'Gagal menyiapkan kunci push notification: ' . $e->getMessage()
    ], 500);
}
