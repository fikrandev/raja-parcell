<?php
/**
 * Products - Create API
 * POST /api/products/create.php
 * Body: { name }
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$input = getInput();
validateRequired($input, ['name']);

$name = trim($input['name']);
$hpp = isset($input['hpp']) && $input['hpp'] !== '' ? floatval($input['hpp']) : 0;

if (strlen($name) < 2) {
    jsonResponse(['success' => false, 'message' => 'Nama barang minimal 2 karakter'], 400);
}

if ($hpp < 0) {
    jsonResponse(['success' => false, 'message' => 'HPP tidak boleh kurang dari 0'], 400);
}

$db = getDB();
ensureProductPackageSchema($db);

$stmt = $db->prepare("SELECT id FROM reference_products WHERE name = ?");
$stmt->execute([$name]);
if ($stmt->fetch()) {
    jsonResponse(['success' => false, 'message' => 'Nama barang sudah ada'], 400);
}

$stmt = $db->prepare("INSERT INTO reference_products (name, hpp, status) VALUES (?, ?, 'active')");
$stmt->execute([$name, $hpp]);

jsonResponse([
    'success' => true,
    'message' => 'Barang referensi berhasil ditambahkan',
    'data' => ['id' => $db->lastInsertId()]
], 201);
