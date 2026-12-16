<?php
/**
 * Deposits - Verify API
 * POST /api/deposits/verify.php
 * Body: { deposit_id, status (verified/rejected) }
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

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

    $stmt = $db->prepare("SELECT id, status FROM deposits WHERE id = ? LIMIT 1");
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

jsonResponse([
    'success' => true,
    'message' => "Setoran berhasil $statusText"
]);
