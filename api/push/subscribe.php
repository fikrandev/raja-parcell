<?php
/**
 * Push - Subscribe Device API
 * POST /api/push/subscribe.php
 * Body: { endpoint, keys: { p256dh, auth } } (or flat { endpoint, p256dh, auth })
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
$p256dh = trim((string) ($input['keys']['p256dh'] ?? $input['p256dh'] ?? ''));
$auth = trim((string) ($input['keys']['auth'] ?? $input['auth'] ?? ''));

if ($endpoint === '' || $p256dh === '' || $auth === '') {
    jsonResponse(['success' => false, 'message' => 'Data langganan push tidak lengkap'], 400);
}

if (!preg_match('#^https?://#i', $endpoint)) {
    jsonResponse(['success' => false, 'message' => 'Endpoint push tidak valid'], 400);
}

$db = getDB();
ensurePushSchema($db);

$endpointHash = hash('sha256', $endpoint);
$userAgent = substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255);

$stmt = $db->prepare("
    INSERT INTO push_subscriptions (user_id, role, endpoint, endpoint_hash, p256dh, auth, user_agent)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
        user_id = VALUES(user_id),
        role = VALUES(role),
        endpoint = VALUES(endpoint),
        p256dh = VALUES(p256dh),
        auth = VALUES(auth),
        user_agent = VALUES(user_agent),
        updated_at = CURRENT_TIMESTAMP
");
$stmt->execute([
    intval($user['id']),
    $user['role'],
    $endpoint,
    $endpointHash,
    $p256dh,
    $auth,
    $userAgent
]);

jsonResponse([
    'success' => true,
    'message' => 'Perangkat berhasil terdaftar untuk push notification'
]);
