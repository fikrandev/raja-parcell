<?php
/**
 * Push - Unsubscribe Device API
 * POST /api/push/unsubscribe.php
 * Body: { endpoint }
 * Auth: Any authenticated user
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = getAuthUser();
$input = getInput();
$endpoint = trim((string) ($input['endpoint'] ?? ''));

if ($endpoint === '') {
    jsonResponse(['success' => false, 'message' => 'Endpoint diperlukan'], 400);
}

$db = getDB();
ensurePushSchema($db);

$endpointHash = hash('sha256', $endpoint);
$stmt = $db->prepare("DELETE FROM push_subscriptions WHERE endpoint_hash = ? AND user_id = ?");
$stmt->execute([$endpointHash, intval($user['id'])]);

jsonResponse([
    'success' => true,
    'message' => 'Langganan push notification berhasil dihapus'
]);
