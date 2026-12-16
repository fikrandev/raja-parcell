<?php
/**
 * Push - Send Test Notification API
 * POST /api/push/test.php
 * Auth: Any authenticated user
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../webpush.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = getAuthUser();
$db = getDB();
ensurePushSchema($db);

$targetUrl = $user['role'] === 'owner'
    ? (BASE_URL . '/owner/index.html#payments')
    : (BASE_URL . '/agen/index.html#deposit');

$payload = [
    'title' => 'Tes Push Notification - Raja Parcel',
    'body' => 'Notifikasi background aktif! Pesan ini dikirim langsung dari server ke perangkat Anda.',
    'icon' => BASE_URL . '/assets/icons/icon-192.png',
    'badge' => BASE_URL . '/assets/icons/icon-192.png',
    'tag' => 'raja-parcel-test-' . time(),
    'url' => $targetUrl
];

$res = rp_send_push_to_user($db, intval($user['id']), $payload);

if ($res['total'] === 0) {
    jsonResponse([
        'success' => false,
        'message' => 'Perangkat belum berlangganan push notification. Aktifkan izin notifikasi terlebih dahulu.'
    ], 400);
}

if ($res['sent'] > 0) {
    jsonResponse([
        'success' => true,
        'message' => 'Tes push notification berhasil dikirim ke ' . $res['sent'] . ' perangkat!',
        'data' => $res
    ]);
}

jsonResponse([
    'success' => false,
    'message' => 'Gagal mengirim push notification ke perangkat. Pastikan menggunakan HTTPS atau localhost dan izin notifikasi aktif.',
    'data' => $res
], 500);
