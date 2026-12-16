<?php
/**
 * Agents - Delete API
 * POST /api/agents/delete.php
 * Body: { agent_id } (or { id })
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';
require_once __DIR__ . '/../upload.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$input = getInput();
$agentId = intval($input['agent_id'] ?? $input['id'] ?? 0);

if ($agentId <= 0) {
    jsonResponse(['success' => false, 'message' => 'ID agen tidak valid'], 400);
}

$db = getDB();
ensureAgentMemberSchema($db);
ensureDepositSchema($db);

$stmt = $db->prepare("SELECT id, name, username, photo FROM users WHERE id = ? AND role = 'agen' LIMIT 1");
$stmt->execute([$agentId]);
$agent = $stmt->fetch();

if (!$agent) {
    jsonResponse(['success' => false, 'message' => 'Agen tidak ditemukan'], 404);
}

// Collect files to delete after commit
$filesToDelete = [];
if (!empty($agent['photo'])) {
    $filesToDelete[] = $agent['photo'];
}

try {
    $stmtProofs = $db->prepare("SELECT proof_photo FROM deposits WHERE agent_id = ? AND proof_photo IS NOT NULL AND proof_photo != ''");
    $stmtProofs->execute([$agentId]);
    foreach ($stmtProofs->fetchAll(PDO::FETCH_COLUMN) as $proof) {
        $filesToDelete[] = $proof;
    }
} catch (Throwable $ignored) {
}

try {
    $db->beginTransaction();

    // Clean related rows explicitly (safe even if DB foreign key cascades differ)
    $stmt = $db->prepare("DELETE FROM member_payments WHERE agent_id = ?");
    $stmt->execute([$agentId]);

    $stmt = $db->prepare("DELETE FROM deposits WHERE agent_id = ?");
    $stmt->execute([$agentId]);

    $stmt = $db->prepare("DELETE FROM agent_members WHERE agent_id = ?");
    $stmt->execute([$agentId]);

    $stmt = $db->prepare("DELETE FROM agent_packages WHERE agent_id = ?");
    $stmt->execute([$agentId]);

    $stmt = $db->prepare("DELETE FROM users WHERE id = ? AND role = 'agen'");
    $stmt->execute([$agentId]);

    if ($stmt->rowCount() === 0) {
        throw new RuntimeException('Agen tidak ditemukan atau sudah dihapus');
    }

    $db->commit();
} catch (Throwable $e) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }
    jsonResponse([
        'success' => false,
        'message' => $e instanceof RuntimeException ? $e->getMessage() : 'Gagal menghapus data agen'
    ], 500);
}

foreach ($filesToDelete as $filePath) {
    if (is_string($filePath) && trim($filePath) !== '') {
        deleteUpload($filePath);
    }
}

jsonResponse([
    'success' => true,
    'message' => 'Data agen "' . $agent['name'] . '" berhasil dihapus',
    'data' => [
        'id' => intval($agent['id']),
        'name' => $agent['name']
    ]
]);
