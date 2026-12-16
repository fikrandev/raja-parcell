<?php
/**
 * Agents - Members Grouped API
 * GET /api/agents/members-grouped.php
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
ensureDepositSchema($db);

$stmt = $db->query("
    SELECT
        m.id,
        m.agent_id,
        u.name AS agent_name,
        u.status AS agent_status,
        m.name,
        m.region_name,
        m.status,
        m.target_days,
        m.target_total,
        COALESCE(pp.safe_point, 70) AS safe_point,
        pp.name AS package_name,
        COALESCE(SUM(mp.day_count), 0) AS paid_days,
        COALESCE(SUM(CASE WHEN mp.deposit_id IS NOT NULL THEN mp.day_count ELSE 0 END), 0) AS deposited_days,
        COALESCE(SUM(mp.amount), 0) AS total_paid,
        COALESCE(SUM(CASE WHEN mp.deposit_id IS NOT NULL THEN mp.amount ELSE 0 END), 0) AS deposited_amount,
        COUNT(mp.id) AS payment_count
    FROM agent_members m
    JOIN users u ON u.id = m.agent_id AND u.role = 'agen'
    LEFT JOIN parcel_packages pp ON pp.id = m.package_id
    LEFT JOIN member_payments mp ON mp.member_id = m.id
    GROUP BY
        m.id, m.agent_id, m.name, m.region_name, m.status, m.target_days, m.target_total, pp.name, pp.safe_point
    ORDER BY u.name ASC, m.created_at DESC
");
$rows = $stmt->fetchAll();

$grouped = [];
foreach ($rows as $row) {
    $agentId = intval($row['agent_id']);
    if (!isset($grouped[$agentId])) {
        $grouped[$agentId] = [
            'agent_id' => $agentId,
            'agent_name' => $row['agent_name'],
            'agent_status' => $row['agent_status'],
            'summary' => [
                'member_count' => 0,
                'total_paid' => 0.0,
                'total_deposited' => 0.0,
                'total_assets' => 0.0
            ],
            'members' => []
        ];
    }

    $totalPaid = floatval($row['total_paid']);
    $depositedAmount = floatval($row['deposited_amount']);
    $remainingAsset = max(0, $totalPaid - $depositedAmount);

    $member = [
        'member_id' => intval($row['id']),
        'name' => $row['name'],
        'region_name' => $row['region_name'] ?: '-',
        'package_name' => $row['package_name'] ?: '-',
        'safe_point' => intval($row['safe_point'] ?? 70),
        'target_days' => intval($row['target_days'] ?? 0),
        'paid_days' => intval($row['paid_days'] ?? 0),
        'deposited_days' => intval($row['deposited_days'] ?? 0),
        'total_package' => floatval($row['target_total']),
        'total_must_deposit' => $totalPaid,
        'total_deposited' => $depositedAmount,
        'remaining_asset' => $remainingAsset,
        'history_count' => intval($row['payment_count']),
        'member_status' => $row['status']
    ];

    $grouped[$agentId]['members'][] = $member;
    $grouped[$agentId]['summary']['member_count'] += 1;
    $grouped[$agentId]['summary']['total_paid'] += $totalPaid;
    $grouped[$agentId]['summary']['total_deposited'] += $depositedAmount;
    $grouped[$agentId]['summary']['total_assets'] += $remainingAsset;
}

$data = array_values(array_map(function ($item) {
    $item['summary']['total_paid'] = round($item['summary']['total_paid'], 2);
    $item['summary']['total_deposited'] = round($item['summary']['total_deposited'], 2);
    $item['summary']['total_assets'] = round($item['summary']['total_assets'], 2);
    return $item;
}, $grouped));

jsonResponse([
    'success' => true,
    'data' => $data
]);
