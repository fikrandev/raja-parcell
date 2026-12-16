<?php
/**
 * Packages - Create API
 * POST /api/packages/create.php
 * Body: { name, daily_payment, total_days, safe_point?, description, product_ids[] }
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$input = getInput();
validateRequired($input, ['name', 'daily_payment', 'total_days']);

$db = getDB();
ensureProductPackageSchema($db);

$dailyPayment = floatval($input['daily_payment']);
$totalDays = intval($input['total_days']);
$safePoint = intval($input['safe_point'] ?? 70);

if ($dailyPayment <= 0) {
    jsonResponse(['success' => false, 'message' => 'Pembayaran per hari harus lebih dari 0'], 400);
}

if ($totalDays <= 0) {
    jsonResponse(['success' => false, 'message' => 'Jumlah hari harus lebih dari 0'], 400);
}

if ($safePoint <= 0) {
    jsonResponse(['success' => false, 'message' => 'Titik aman harus lebih dari 0'], 400);
}

if ($safePoint > $totalDays) {
    jsonResponse(['success' => false, 'message' => 'Titik aman tidak boleh melebihi jumlah hari'], 400);
}

$productIds = $input['product_ids'] ?? [];
if (!is_array($productIds)) {
    $productIds = [$productIds];
}
$productIds = array_values(array_unique(array_map('intval', $productIds)));
$productIds = array_filter($productIds, fn($id) => $id > 0);

if (count($productIds) === 0) {
    jsonResponse(['success' => false, 'message' => 'Pilih minimal 1 barang untuk paket'], 400);
}

$placeholders = implode(',', array_fill(0, count($productIds), '?'));
$stmt = $db->prepare("SELECT id FROM reference_products WHERE id IN ($placeholders) AND status = 'active'");
$stmt->execute($productIds);
$validProducts = $stmt->fetchAll(PDO::FETCH_COLUMN);

if (count($validProducts) !== count($productIds)) {
    jsonResponse(['success' => false, 'message' => 'Data barang paket tidak valid'], 400);
}

$total = $dailyPayment * $totalDays;

try {
    $db->beginTransaction();

    $stmt = $db->prepare("INSERT INTO parcel_packages (name, daily_payment, total_days, safe_point, price, description) VALUES (?, ?, ?, ?, ?, ?)");
    $stmt->execute([
        trim($input['name']),
        $dailyPayment,
        $totalDays,
        $safePoint,
        $total,
        trim($input['description'] ?? '')
    ]);

    $packageId = intval($db->lastInsertId());

    $stmt = $db->prepare("INSERT INTO package_products (package_id, product_id) VALUES (?, ?)");
    foreach ($validProducts as $productId) {
        $stmt->execute([$packageId, intval($productId)]);
    }

    $db->commit();

    jsonResponse([
        'success' => true,
        'message' => 'Paket parsel berhasil ditambahkan',
        'data' => ['id' => $packageId]
    ], 201);
} catch (Exception $e) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }
    jsonResponse(['success' => false, 'message' => 'Gagal menambahkan paket parsel'], 500);
}
