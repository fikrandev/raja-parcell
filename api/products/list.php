<?php
/**
 * Products - List API
 * GET /api/products/list.php?all=1
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$db = getDB();
ensureProductPackageSchema($db);
ensureAgentMemberSchema($db);

$showAll = isset($_GET['all']);
$statusWhere = $showAll ? '' : "WHERE rp.status = 'active'";

$stmt = $db->query("
    SELECT
        rp.*,
        COUNT(pp.id) AS used_in_packages,
        COALESCE(SUM(package_member_counts.member_count), 0) AS total_required_by_members
    FROM reference_products rp
    LEFT JOIN package_products pp ON pp.product_id = rp.id
    LEFT JOIN (
        SELECT
            package_id,
            COUNT(*) AS member_count
        FROM agent_members
        WHERE status = 'active'
        GROUP BY package_id
    ) package_member_counts ON package_member_counts.package_id = pp.package_id
    $statusWhere
    GROUP BY rp.id
    ORDER BY rp.created_at DESC
");
$products = $stmt->fetchAll();

foreach ($products as &$product) {
    $product['hpp'] = floatval($product['hpp'] ?? 0);
    $product['used_in_packages'] = intval($product['used_in_packages'] ?? 0);
    $product['total_required_by_members'] = intval($product['total_required_by_members'] ?? 0);
    $product['total_hpp_required'] = round($product['hpp'] * $product['total_required_by_members'], 2);
}
unset($product);

jsonResponse([
    'success' => true,
    'data' => $products
]);
