<?php
/**
 * Deposits - Verify API
 * POST /api/deposits/verify.php
 * Body: { deposit_id, status (verified/rejected) }
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';
require_once __DIR__ . '/../webpush.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$input = getInput();
validateRequired($input, ['deposit_id', 'status']);

if (!in_array($input['status'], ['verified', 'rejected'])) {
    jsonResponse(['success' => false, 'message' => 'Status tidak valid'], 400);
}

$db = getDB();
ensureAgentMemberSchema($db);
ensureDepositSchema($db);

try {
    $db->beginTransaction();

    $stmt = $db->prepare("
        SELECT d.id, d.agent_id, d.amount, d.status, pp.name AS package_name
        FROM deposits d
        LEFT JOIN parcel_packages pp ON pp.id = d.package_id
        WHERE d.id = ?
        LIMIT 1
    ");
    $stmt->execute([intval($input['deposit_id'])]);
    $deposit = $stmt->fetch();

    if (!$deposit) {
        throw new RuntimeException('Setoran tidak ditemukan');
    }

    $stmt = $db->prepare("UPDATE deposits SET status = ? WHERE id = ?");
    $stmt->execute([$input['status'], intval($input['deposit_id'])]);

    if ($input['status'] === 'rejected') {
        $stmt = $db->prepare("UPDATE member_payments SET deposit_id = NULL WHERE deposit_id = ?");
        $stmt->execute([intval($input['deposit_id'])]);
    }

    $db->commit();
} catch (Throwable $e) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }
    jsonResponse(['success' => false, 'message' => $e instanceof RuntimeException ? $e->getMessage() : 'Gagal memproses setoran'], 400);
}

$statusText = $input['status'] === 'verified' ? 'diverifikasi' : 'ditolak';

// Kirim real Web Push ke perangkat Agen terkait (muncul meski aplikasi ditutup)
try {
    $formattedAmount = 'Rp ' . number_format(round(floatval($deposit['amount'] ?? 0)), 0, ',', '.');
    $pkgName = trim((string) ($deposit['package_name'] ?? 'Paket Parsel'));
    $isVerified = $input['status'] === 'verified';
    rp_send_push_to_user($db, intval($deposit['agent_id']), [
        'title' => $isVerified ? 'Setoran Diverifikasi' : 'Setoran Ditolak',
        'body' => $isVerified
            ? "Setoran {$pkgName} sebesar {$formattedAmount} telah diverifikasi oleh Owner."
            : "Setoran {$pkgName} sebesar {$formattedAmount} ditolak oleh Owner. Silakan periksa dan kirim ulang.",
        'icon' => BASE_URL . '/assets/icons/icon-192.png',
        'badge' => BASE_URL . '/assets/icons/icon-192.png',
        'tag' => 'agen-deposit-verify-' . intval($deposit['id']),
        'requireInteraction' => !$isVerified,
        'url' => BASE_URL . ($isVerified ? '/agen/index.html#depositReceived' : '/agen/index.html#depositRejected')
    ]);
} catch (Throwable $ignored) {
}

jsonResponse([
    'success' => true,
    'message' => "Setoran berhasil $statusText"
]);
