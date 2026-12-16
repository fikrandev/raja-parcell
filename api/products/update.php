<?php
/**
 * Products - Update API
 * POST /api/products/update.php
 * Body: { id, name, status }
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$input = getInput();
validateRequired($input, ['id', 'name']);

$id = intval($input['id']);
$name = trim($input['name']);
$hpp = isset($input['hpp']) && $input['hpp'] !== '' ? floatval($input['hpp']) : 0;
$status = $input['status'] ?? 'active';

if (strlen($name) < 2) {
    jsonResponse(['success' => false, 'message' => 'Nama barang minimal 2 karakter'], 400);
}

if ($hpp < 0) {
    jsonResponse(['success' => false, 'message' => 'HPP tidak boleh kurang dari 0'], 400);
}

if (!in_array($status, ['active', 'inactive'])) {
    jsonResponse(['success' => false, 'message' => 'Status barang tidak valid'], 400);
}

$db = getDB();
ensureProductPackageSchema($db);

$stmt = $db->prepare("SELECT id FROM reference_products WHERE name = ? AND id != ?");
$stmt->execute([$name, $id]);
if ($stmt->fetch()) {
    jsonResponse(['success' => false, 'message' => 'Nama barang sudah ada'], 400);
}

$stmt = $db->prepare("UPDATE reference_products SET name = ?, hpp = ?, status = ? WHERE id = ?");
$stmt->execute([$name, $hpp, $status, $id]);

$stmtCheck = $db->prepare("SELECT id FROM reference_products WHERE id = ?");
$stmtCheck->execute([$id]);
if (!$stmtCheck->fetch()) {
    jsonResponse(['success' => false, 'message' => 'Barang tidak ditemukan'], 404);
}

jsonResponse([
    'success' => true,
    'message' => 'Barang referensi berhasil diperbarui'
]);
