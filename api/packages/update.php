<?php
/**
 * Packages - Update API
 * POST /api/packages/update.php
 * Body: { id, name, daily_payment, total_days, safe_point?, description, status, product_ids[] }
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$input = getInput();
validateRequired($input, ['id', 'name', 'daily_payment', 'total_days']);

$db = getDB();
ensureProductPackageSchema($db);

$packageId = intval($input['id']);
$packageType = trim((string) ($input['package_type'] ?? 'barang'));
if (!in_array($packageType, ['barang', 'uang'], true)) {
    jsonResponse(['success' => false, 'message' => 'Jenis paket tidak valid'], 400);
}

$dailyPayment = floatval($input['daily_payment']);
$totalDays = intval($input['total_days']);
$safePoint = $packageType === 'uang' ? intval($input['safe_point'] ?? 0) : intval($input['safe_point'] ?? 70);
$incompleteCutPercent = $packageType === 'uang' ? floatval($input['incomplete_cut_percent'] ?? 10) : 0.0;
$cashbackAmount = max(0.0, floatval($input['cashback_amount'] ?? 0));
$status = $input['status'] ?? 'active';

if ($dailyPayment <= 0) {
    jsonResponse(['success' => false, 'message' => 'Pembayaran per hari harus lebih dari 0'], 400);
}

if ($totalDays <= 0) {
    jsonResponse(['success' => false, 'message' => 'Jumlah hari harus lebih dari 0'], 400);
}

if ($packageType === 'uang') {
    if ($incompleteCutPercent < 0 || $incompleteCutPercent > 100) {
        jsonResponse(['success' => false, 'message' => 'Persentase potongan paket uang harus antara 0% sampai 100%'], 400);
    }
    if ($safePoint < 0) $safePoint = 0;
    if ($safePoint > $totalDays) $safePoint = $totalDays;
} else {
    if ($safePoint <= 0) {
        jsonResponse(['success' => false, 'message' => 'Titik aman harus lebih dari 0'], 400);
    }
    if ($safePoint > $totalDays) {
        jsonResponse(['success' => false, 'message' => 'Titik aman tidak boleh melebihi jumlah hari'], 400);
    }
}

if (!in_array($status, ['active', 'inactive'])) {
    jsonResponse(['success' => false, 'message' => 'Status paket tidak valid'], 400);
}

$productIds = $input['product_ids'] ?? [];
if (!is_array($productIds)) {
    $productIds = [$productIds];
}
$productIds = array_values(array_unique(array_map('intval', $productIds)));
$productIds = array_filter($productIds, fn($id) => $id > 0);

$validProducts = [];
if ($packageType === 'barang') {
    if (count($productIds) === 0) {
        jsonResponse(['success' => false, 'message' => 'Pilih minimal 1 barang untuk paket barang'], 400);
    }
    $placeholders = implode(',', array_fill(0, count($productIds), '?'));
    $stmt = $db->prepare("SELECT id FROM reference_products WHERE id IN ($placeholders) AND status = 'active'");
    $stmt->execute($productIds);
    $validProducts = $stmt->fetchAll(PDO::FETCH_COLUMN);

    if (count($validProducts) !== count($productIds)) {
        jsonResponse(['success' => false, 'message' => 'Data barang paket tidak valid'], 400);
    }
} elseif (count($productIds) > 0) {
    $placeholders = implode(',', array_fill(0, count($productIds), '?'));
    $stmt = $db->prepare("SELECT id FROM reference_products WHERE id IN ($placeholders) AND status = 'active'");
    $stmt->execute($productIds);
    $validProducts = $stmt->fetchAll(PDO::FETCH_COLUMN);
}

$total = $dailyPayment * $totalDays;

try {
    $db->beginTransaction();

    $stmt = $db->prepare("UPDATE parcel_packages SET name = ?, package_type = ?, daily_payment = ?, total_days = ?, safe_point = ?, incomplete_cut_percent = ?, cashback_amount = ?, price = ?, description = ?, status = ? WHERE id = ?");
    $stmt->execute([
        trim($input['name']),
        $packageType,
        $dailyPayment,
        $totalDays,
        $safePoint,
        round($incompleteCutPercent, 2),
        round($cashbackAmount, 2),
        $total,
        trim($input['description'] ?? ''),
        $status,
        $packageId
    ]);

    // Ensure package exists
    $stmtCheck = $db->prepare("SELECT id FROM parcel_packages WHERE id = ?");
    $stmtCheck->execute([$packageId]);
    if (!$stmtCheck->fetch()) {
        $db->rollBack();
        jsonResponse(['success' => false, 'message' => 'Paket tidak ditemukan'], 404);
    }

    // Replace package items
    $stmt = $db->prepare("DELETE FROM package_products WHERE package_id = ?");
    $stmt->execute([$packageId]);

    if (!empty($validProducts)) {
        $stmt = $db->prepare("INSERT INTO package_products (package_id, product_id) VALUES (?, ?)");
        foreach ($validProducts as $productId) {
            $stmt->execute([$packageId, intval($productId)]);
        }
    }

    $db->commit();

    jsonResponse([
        'success' => true,
        'message' => 'Paket parsel berhasil diperbarui'
    ]);
} catch (Exception $e) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }
    jsonResponse(['success' => false, 'message' => 'Gagal memperbarui paket parsel'], 500);
}
