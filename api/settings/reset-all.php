<?php
/**
 * Settings - Reset All Data API (Annual Reset)
 * POST /api/settings/reset-all.php
 * Body: { password, confirm_text, include_agents? }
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
validateRequired($input, ['password', 'confirm_text']);

$confirmText = strtoupper(trim((string) ($input['confirm_text'] ?? '')));
if ($confirmText !== 'HAPUS SEMUA') {
    jsonResponse([
        'success' => false,
        'message' => 'Ketik konfirmasi "HAPUS SEMUA" dengan benar'
    ], 400);
}

$includeAgents = !empty($input['include_agents']);

$db = getDB();
ensureProductPackageSchema($db);
ensureAgentMemberSchema($db);
ensureDepositSchema($db);
ensureOperationalFinanceSchema($db);

// Verify owner password
$stmt = $db->prepare("SELECT password FROM users WHERE id = ? AND role = 'owner' LIMIT 1");
$stmt->execute([$user['id']]);
$ownerPasswordHash = $stmt->fetchColumn();

if (!$ownerPasswordHash || !password_verify((string) $input['password'], $ownerPasswordHash)) {
    jsonResponse(['success' => false, 'message' => 'Password owner tidak benar'], 400);
}

// Collect uploaded files to clean up after commit
$filesToDelete = [];
try {
    $stmtFiles = $db->query("SELECT proof_photo FROM deposits WHERE proof_photo IS NOT NULL AND proof_photo != ''");
    foreach ($stmtFiles->fetchAll(PDO::FETCH_COLUMN) as $photo) {
        $filesToDelete[] = $photo;
    }

    if ($includeAgents) {
        $stmtPhotos = $db->query("SELECT photo FROM users WHERE role = 'agen' AND photo IS NOT NULL AND photo != ''");
        foreach ($stmtPhotos->fetchAll(PDO::FETCH_COLUMN) as $photo) {
            $filesToDelete[] = $photo;
        }
    }
} catch (Throwable $ignored) {
}

$tablesToWipe = [
    'member_payments' => 'Pembayaran anggota',
    'deposits' => 'Setoran agen',
    'operational_expenses' => 'Data keuangan',
    'agent_members' => 'Data anggota (Owner & Agen)',
    'agent_packages' => 'Relasi paket agen',
    'package_products' => 'Relasi produk paket',
    'parcel_packages' => 'Paket parsel',
    'reference_products' => 'Referensi produk'
];

$deletedSummary = [];
$fkDisabled = false;

try {
    $db->exec('SET FOREIGN_KEY_CHECKS = 0');
    $fkDisabled = true;

    $db->beginTransaction();

    foreach ($tablesToWipe as $table => $label) {
        $countStmt = $db->query("SELECT COUNT(*) FROM `{$table}`");
        $count = intval($countStmt->fetchColumn());
        $db->exec("DELETE FROM `{$table}`");
        $deletedSummary[] = [
            'key' => $table,
            'label' => $label,
            'deleted' => $count
        ];
    }

    if ($includeAgents) {
        $countStmt = $db->query("SELECT COUNT(*) FROM users WHERE role = 'agen'");
        $agentCount = intval($countStmt->fetchColumn());
        $db->exec("DELETE FROM users WHERE role = 'agen'");
        $deletedSummary[] = [
            'key' => 'users_agen',
            'label' => 'Akun agen',
            'deleted' => $agentCount
        ];
    }

    $db->commit();

    // Reset AUTO_INCREMENT outside transaction (DDL causes implicit commit in MySQL)
    foreach (array_keys($tablesToWipe) as $table) {
        try {
            $db->exec("ALTER TABLE `{$table}` AUTO_INCREMENT = 1");
        } catch (Throwable $ignored) {
        }
    }
} catch (Throwable $e) {
    if ($db->inTransaction()) {
        try {
            $db->rollBack();
        } catch (Throwable $ignored) {
        }
    }
    jsonResponse([
        'success' => false,
        'message' => 'Gagal menghapus data: ' . $e->getMessage()
    ], 500);
} finally {
    if ($fkDisabled) {
        try {
            $db->exec('SET FOREIGN_KEY_CHECKS = 1');
        } catch (Throwable $ignored) {
        }
    }
}

// Clean up orphaned uploaded proof/profile images
foreach ($filesToDelete as $filePath) {
    if (is_string($filePath) && trim($filePath) !== '') {
        deleteUpload($filePath);
    }
}

$totalDeleted = array_sum(array_column($deletedSummary, 'deleted'));

jsonResponse([
    'success' => true,
    'message' => 'Semua data berhasil dihapus (sinkron ke sistem Owner & Agen).',
    'data' => [
        'total_deleted' => $totalDeleted,
        'include_agents' => $includeAgents,
        'summary' => $deletedSummary
    ]
]);
