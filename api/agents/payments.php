<?php
/**
 * Agents - Payments API
 * GET /api/agents/payments.php?agent_id=X&month=YYYY-MM
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$db = getDB();
ensureAgentMemberSchema($db);
ensureDepositSchema($db);

$query = "
    SELECT
        d.*,
        u.name as agent_name,
        pp.name as package_name,
        COALESCE(di.member_count, 0) AS member_count,
        COALESCE(di.total_days, 0) AS total_days,
        COALESCE(di.member_names, '') AS member_names
    FROM deposits d
    JOIN users u ON d.agent_id = u.id
    JOIN parcel_packages pp ON d.package_id = pp.id
    LEFT JOIN (
        SELECT
            mp.deposit_id,
            COUNT(DISTINCT mp.member_id) AS member_count,
            COALESCE(SUM(mp.day_count), 0) AS total_days,
            GROUP_CONCAT(DISTINCT m.name ORDER BY m.name SEPARATOR ', ') AS member_names
        FROM member_payments mp
        JOIN agent_members m ON m.id = mp.member_id
        WHERE mp.deposit_id IS NOT NULL
        GROUP BY mp.deposit_id
    ) di ON di.deposit_id = d.id
";

$params = [];
$conditions = [];

if (isset($_GET['agent_id']) && $_GET['agent_id']) {
    $conditions[] = "d.agent_id = ?";
    $params[] = intval($_GET['agent_id']);
}

if (isset($_GET['month']) && $_GET['month']) {
    $conditions[] = "DATE_FORMAT(d.created_at, '%Y-%m') = ?";
    $params[] = $_GET['month'];
}

if (isset($_GET['status']) && $_GET['status']) {
    $conditions[] = "d.status = ?";
    $params[] = $_GET['status'];
}

if (!empty($conditions)) {
    $query .= " WHERE " . implode(' AND ', $conditions);
}

$query .= " ORDER BY d.created_at DESC";

$stmt = $db->prepare($query);
$stmt->execute($params);
$payments = $stmt->fetchAll();

// Add photo URL
foreach ($payments as &$pay) {
    $pay['proof_photo'] = $pay['proof_photo'] ? (BASE_URL . '/assets/uploads/' . $pay['proof_photo']) : null;
    $pay['payment_method'] = $pay['payment_method'] ?? 'transfer';
    $pay['member_count'] = intval($pay['member_count'] ?? 0);
    $pay['total_days'] = intval($pay['total_days'] ?? 0);
}

// Summary
$stmtSum = $db->prepare("
    SELECT 
        COUNT(*) as total_count,
        COALESCE(SUM(CASE WHEN d.status = 'verified' THEN d.amount ELSE 0 END), 0) as total_verified,
        COALESCE(SUM(CASE WHEN d.status = 'pending' THEN d.amount ELSE 0 END), 0) as total_pending,
        COALESCE(SUM(CASE WHEN d.status = 'rejected' THEN d.amount ELSE 0 END), 0) as total_rejected
    FROM deposits d
    " . (!empty($conditions) ? "WHERE " . implode(' AND ', $conditions) : "")
);
$stmtSum->execute($params);
$summary = $stmtSum->fetch();

jsonResponse([
    'success' => true,
    'data' => $payments,
    'summary' => $summary
]);
