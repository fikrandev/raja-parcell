<?php
/**
 * Packages - Delete API
 * POST /api/packages/delete.php
 * Body: { id }
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$input = getInput();
validateRequired($input, ['id']);

$db = getDB();
ensureProductPackageSchema($db);

// Check if package is in use
$stmt = $db->prepare("SELECT COUNT(*) FROM agent_packages WHERE package_id = ?");
$stmt->execute([intval($input['id'])]);
$count = $stmt->fetchColumn();

if ($count > 0) {
    // Soft delete - set inactive
    $stmt = $db->prepare("UPDATE parcel_packages SET status = 'inactive' WHERE id = ?");
    $stmt->execute([intval($input['id'])]);
    jsonResponse(['success' => true, 'message' => 'Paket dinonaktifkan karena masih digunakan agen']);
} else {
    $stmt = $db->prepare("DELETE FROM parcel_packages WHERE id = ?");
    $stmt->execute([intval($input['id'])]);
    jsonResponse(['success' => true, 'message' => 'Paket parsel berhasil dihapus']);
}
