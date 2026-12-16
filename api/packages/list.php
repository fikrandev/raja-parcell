<?php
/**
 * Packages - List API
 * GET /api/packages/list.php
 * Public endpoint
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$db = getDB();
ensureProductPackageSchema($db);

$showAll = isset($_GET['all']);
$statusWhere = $showAll ? '' : "WHERE pp.status = 'active'";

$stmt = $db->query("
    SELECT 
        pp.*,
        COALESCE(pp.package_type, 'barang') AS package_type,
        COALESCE(pp.daily_payment, 0) AS daily_payment,
        COALESCE(pp.total_days, 0) AS total_days,
        COALESCE(pp.incomplete_cut_percent, 0) AS incomplete_cut_percent,
        COALESCE(pp.cashback_amount, 0) AS cashback_amount,
        COALESCE(GROUP_CONCAT(rp.name ORDER BY rp.name SEPARATOR ', '), '') AS product_names,
        COALESCE(GROUP_CONCAT(rp.id ORDER BY rp.name SEPARATOR ','), '') AS product_ids
    FROM parcel_packages pp
    LEFT JOIN package_products ppr ON ppr.package_id = pp.id
    LEFT JOIN reference_products rp ON rp.id = ppr.product_id
    $statusWhere
    GROUP BY pp.id
    ORDER BY pp.created_at DESC
");
$packages = $stmt->fetchAll();

foreach ($packages as &$pkg) {
    $pkg['package_type'] = ($pkg['package_type'] ?? 'barang') === 'uang' ? 'uang' : 'barang';
    $pkg['incomplete_cut_percent'] = floatval($pkg['incomplete_cut_percent'] ?? 0);
    $pkg['cashback_amount'] = floatval($pkg['cashback_amount'] ?? 0);
}
unset($pkg);

jsonResponse([
    'success' => true,
    'data' => $packages
]);
