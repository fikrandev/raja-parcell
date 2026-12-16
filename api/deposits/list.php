<?php
/**
 * Deposits - List API
 * GET /api/deposits/list.php?agent_id=X&month=YYYY-MM&status=X&start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
 * Auth: Owner or Agen (agen sees own only)
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = getAuthUser();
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

// Agen can only see own deposits
if ($user['role'] === 'agen') {
    $conditions[] = "d.agent_id = ?";
    $params[] = $user['id'];
} elseif (isset($_GET['agent_id']) && $_GET['agent_id']) {
    $conditions[] = "d.agent_id = ?";
    $params[] = intval($_GET['agent_id']);
}

if (isset($_GET['month']) && $_GET['month']) {
    $conditions[] = "DATE_FORMAT(d.created_at, '%Y-%m') = ?";
    $params[] = $_GET['month'];
}

if (isset($_GET['start_date']) && $_GET['start_date']) {
    $conditions[] = "DATE(d.created_at) >= ?";
    $params[] = $_GET['start_date'];
}

if (isset($_GET['end_date']) && $_GET['end_date']) {
    $conditions[] = "DATE(d.created_at) <= ?";
    $params[] = $_GET['end_date'];
}

if (isset($_GET['status']) && $_GET['status']) {
    $conditions[] = "d.status = ?";
    $params[] = $_GET['status'];
}

if (isset($_GET['package_id']) && $_GET['package_id']) {
    $conditions[] = "d.package_id = ?";
    $params[] = intval($_GET['package_id']);
}

if (!empty($conditions)) {
    $query .= " WHERE " . implode(' AND ', $conditions);
}

$query .= " ORDER BY d.created_at DESC";

// Pagination
$page = max(1, intval($_GET['page'] ?? 1));
$limit = 20;
$offset = ($page - 1) * $limit;
$query .= " LIMIT $limit OFFSET $offset";

$stmt = $db->prepare($query);
$stmt->execute($params);
$deposits = $stmt->fetchAll();

foreach ($deposits as &$dep) {
    $dep['proof_photo'] = $dep['proof_photo'] ? (BASE_URL . '/assets/uploads/' . $dep['proof_photo']) : null;
    $dep['payment_method'] = $dep['payment_method'] ?? 'transfer';
    $dep['member_count'] = intval($dep['member_count'] ?? 0);
    $dep['total_days'] = intval($dep['total_days'] ?? 0);
}

jsonResponse([
    'success' => true,
    'data' => $deposits,
    'page' => $page
]);
