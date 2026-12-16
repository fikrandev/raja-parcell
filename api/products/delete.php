<?php
/**
 * Products - Delete API
 * POST /api/products/delete.php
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

$id = intval($input['id']);

$db = getDB();
ensureProductPackageSchema($db);

$stmt = $db->prepare("SELECT COUNT(*) FROM package_products WHERE product_id = ?");
$stmt->execute([$id]);
$usage = intval($stmt->fetchColumn());

if ($usage > 0) {
    $stmt = $db->prepare("UPDATE reference_products SET status = 'inactive' WHERE id = ?");
    $stmt->execute([$id]);

    if ($stmt->rowCount() === 0) {
        jsonResponse(['success' => false, 'message' => 'Barang tidak ditemukan'], 404);
    }

    jsonResponse([
        'success' => true,
        'message' => 'Barang dinonaktifkan karena masih digunakan di paket'
    ]);
}

$stmt = $db->prepare("DELETE FROM reference_products WHERE id = ?");
$stmt->execute([$id]);

if ($stmt->rowCount() === 0) {
    jsonResponse(['success' => false, 'message' => 'Barang tidak ditemukan'], 404);
}

jsonResponse([
    'success' => true,
    'message' => 'Barang referensi berhasil dihapus'
]);
