<?php
/**
 * Dashboard - Owner API
 * GET /api/dashboard/owner.php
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
ensureOperationalFinanceSchema($db);

$currentMonth = date('Y-m');

// Total Agen
$stmt = $db->query("SELECT COUNT(*) FROM users WHERE role = 'agen' AND status = 'active'");
$totalAgents = $stmt->fetchColumn();

// Total Paket Parsel
$stmt = $db->query("SELECT COUNT(*) FROM parcel_packages WHERE status = 'active'");
$totalPackages = $stmt->fetchColumn();

// Total Setoran Bulan Ini
$stmt = $db->prepare("SELECT COALESCE(SUM(amount), 0) FROM deposits WHERE status = 'verified' AND DATE_FORMAT(created_at, '%Y-%m') = ?");
$stmt->execute([$currentMonth]);
$totalDepositsMonth = $stmt->fetchColumn();

// Total Setoran Keseluruhan
$stmt = $db->query("SELECT COALESCE(SUM(amount), 0) FROM deposits WHERE status = 'verified'");
$totalDepositsAll = $stmt->fetchColumn();

// Total Uang Keluar Bulan Ini
$stmt = $db->prepare("SELECT COALESCE(SUM(amount), 0) FROM operational_expenses WHERE transaction_type = 'out' AND DATE_FORMAT(expense_date, '%Y-%m') = ?");
$stmt->execute([$currentMonth]);
$totalExpensesMonth = $stmt->fetchColumn();

// Total Uang Keluar Keseluruhan
$stmt = $db->query("SELECT COALESCE(SUM(amount), 0) FROM operational_expenses WHERE transaction_type = 'out'");
$totalExpensesAll = $stmt->fetchColumn();

// Total Uang Masuk dari menu keuangan
$stmt = $db->prepare("SELECT COALESCE(SUM(amount), 0) FROM operational_expenses WHERE transaction_type = 'in' AND DATE_FORMAT(expense_date, '%Y-%m') = ?");
$stmt->execute([$currentMonth]);
$totalFinanceInMonth = $stmt->fetchColumn();

$stmt = $db->query("SELECT COALESCE(SUM(amount), 0) FROM operational_expenses WHERE transaction_type = 'in'");
$totalFinanceInAll = $stmt->fetchColumn();

// Setoran Pending
$stmt = $db->query("SELECT COUNT(*) FROM deposits WHERE status = 'pending'");
$pendingDeposits = $stmt->fetchColumn();

// Setoran per bulan (6 bulan terakhir)
$stmt = $db->query("
    SELECT DATE_FORMAT(created_at, '%Y-%m') as month, 
           COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) as total
    FROM deposits 
    WHERE created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
    GROUP BY DATE_FORMAT(created_at, '%Y-%m')
    ORDER BY month ASC
");
$depositChart = $stmt->fetchAll();

// Top agen berdasarkan setoran
$stmt = $db->query("
    SELECT u.name, COALESCE(SUM(d.amount), 0) as total_deposits
    FROM users u
    LEFT JOIN deposits d ON u.id = d.agent_id AND d.status = 'verified'
    WHERE u.role = 'agen'
    GROUP BY u.id, u.name
    ORDER BY total_deposits DESC
    LIMIT 5
");
$topAgents = $stmt->fetchAll();

// Agen terbaru
$stmt = $db->query("SELECT name, phone, created_at FROM users WHERE role = 'agen' ORDER BY created_at DESC LIMIT 5");
$recentAgents = $stmt->fetchAll();

// HPP Produk per Paket (khusus Owner)
$stmt = $db->query("
    SELECT
        pp.id AS package_id,
        pp.name AS package_name,
        pp.price AS package_price,
        pp.status AS package_status,
        rp.id AS product_id,
        rp.name AS product_name,
        COALESCE(rp.hpp, 0) AS hpp
    FROM parcel_packages pp
    JOIN package_products ppr ON ppr.package_id = pp.id
    JOIN reference_products rp ON rp.id = ppr.product_id
    ORDER BY LOWER(TRIM(pp.name)) ASC, LOWER(TRIM(rp.name)) ASC
");
$hppProducts = $stmt->fetchAll();
foreach ($hppProducts as &$hppRow) {
    $hppRow['package_id'] = intval($hppRow['package_id']);
    $hppRow['product_id'] = intval($hppRow['product_id']);
    $hppRow['package_price'] = floatval($hppRow['package_price']);
    $hppRow['hpp'] = floatval($hppRow['hpp']);
}
unset($hppRow);

jsonResponse([
    'success' => true,
    'data' => [
        'total_agents' => intval($totalAgents),
        'total_packages' => intval($totalPackages),
        'total_deposits_month' => floatval($totalDepositsMonth),
        'total_deposits_all' => floatval($totalDepositsAll),
        'total_expenses_month' => floatval($totalExpensesMonth),
        'total_expenses_all' => floatval($totalExpensesAll),
        'total_finance_in_month' => floatval($totalFinanceInMonth),
        'total_finance_in_all' => floatval($totalFinanceInAll),
        'pending_deposits' => intval($pendingDeposits),
        'deposit_chart' => $depositChart,
        'top_agents' => $topAgents,
        'recent_agents' => $recentAgents,
        'hpp_products' => $hppProducts,
        'net_income_month' => floatval($totalDepositsMonth) - floatval($totalExpensesMonth)
    ]
]);
