<?php
/**
 * Deposits - Portfolio API
 * GET /api/deposits/portfolio.php
 * Auth: Agen (own data)
 */

require_once __DIR__ . '/../middleware.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = getAuthUser();
$agentId = $user['role'] === 'agen' ? $user['id'] : (isset($_GET['agent_id']) ? intval($_GET['agent_id']) : 0);

if (!$agentId) {
    jsonResponse(['success' => false, 'message' => 'Agent ID diperlukan'], 400);
}

$db = getDB();

// Get agent packages with deposit summary
$stmt = $db->prepare("
    SELECT 
        pp.id as package_id,
        pp.name as package_name,
        pp.price,
        COALESCE(SUM(CASE WHEN d.status = 'verified' THEN d.amount ELSE 0 END), 0) as total_deposited,
        COUNT(CASE WHEN d.status = 'verified' THEN 1 END) as verified_count,
        COUNT(CASE WHEN d.status = 'pending' THEN 1 END) as pending_count,
        COUNT(CASE WHEN d.status = 'rejected' THEN 1 END) as rejected_count
    FROM agent_packages ap
    JOIN parcel_packages pp ON ap.package_id = pp.id
    LEFT JOIN deposits d ON d.agent_id = ap.agent_id AND d.package_id = ap.package_id
    WHERE ap.agent_id = ?
    GROUP BY pp.id, pp.name, pp.price
");
$stmt->execute([$agentId]);
$packages = $stmt->fetchAll();

// Target mengikuti harga paket
foreach ($packages as &$pkg) {
    $pkg['target_amount'] = floatval($pkg['price']);
    $pkg['remaining'] = max(0, $pkg['target_amount'] - floatval($pkg['total_deposited']));
    $pkg['percentage'] = $pkg['target_amount'] > 0 ? round(($pkg['total_deposited'] / $pkg['target_amount']) * 100, 1) : 0;
}

// Total summary
$totalDeposited = array_sum(array_column($packages, 'total_deposited'));
$totalTarget = array_sum(array_column($packages, 'target_amount'));

jsonResponse([
    'success' => true,
    'data' => [
        'packages' => $packages,
        'summary' => [
            'total_deposited' => $totalDeposited,
            'total_target' => $totalTarget,
            'remaining' => max(0, $totalTarget - $totalDeposited),
            'percentage' => $totalTarget > 0 ? round(($totalDeposited / $totalTarget) * 100, 1) : 0
        ]
    ]
]);
