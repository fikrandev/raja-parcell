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
        m.daily_amount,
        m.target_days,
        m.target_total,
        COALESCE(pp.package_type, 'barang') AS package_type,
        COALESCE(pp.safe_point, 70) AS safe_point,
        COALESCE(pp.incomplete_cut_percent, 0) AS incomplete_cut_percent,
        COALESCE(pp.cashback_amount, 0) AS cashback_amount,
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
        m.id, m.agent_id, m.name, m.region_name, m.status, m.daily_amount, m.target_days, m.target_total, pp.name, pp.package_type, pp.safe_point, pp.incomplete_cut_percent, pp.cashback_amount
    ORDER BY LOWER(TRIM(u.name)) ASC, u.name ASC, LOWER(TRIM(m.name)) ASC, m.name ASC, m.id ASC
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
                'lunas_count' => 0,
                'total_paid' => 0.0,
                'total_deposited' => 0.0,
                'total_assets' => 0.0,
                'total_safe_extra' => 0.0,
                'total_lunas_cashback' => 0.0,
                'total_payout' => 0.0
            ],
            'members' => []
        ];
    }

    $totalPaid = floatval($row['total_paid']);
    $depositedAmount = floatval($row['deposited_amount']);
    $remainingAsset = max(0, $totalPaid - $depositedAmount);
    $packageType = ($row['package_type'] ?? 'barang') === 'uang' ? 'uang' : 'barang';
    $cutPercent = $packageType === 'uang' ? floatval($row['incomplete_cut_percent'] ?? 0) : 0.0;
    $dailyAmount = floatval($row['daily_amount'] ?? 0);
    $safePoint = intval($row['safe_point'] ?? 70);
    $targetDays = intval($row['target_days'] ?? 0);
    $paidDays = intval($row['paid_days'] ?? 0);
    $isLunas = $targetDays > 0 && $paidDays >= $targetDays;
    $isSafe = $packageType === 'uang' ? $isLunas : ($paidDays >= $safePoint);
    $safeExtraDays = 0;
    $safeExtraAmount = 0.0;
    $cutAmount = 0.0;

    if ($packageType === 'uang') {
        if (!$isLunas && $totalPaid > 0) {
            $cutAmount = round($totalPaid * ($cutPercent / 100), 2);
            $safeExtraAmount = max(0, round($totalPaid - $cutAmount, 2));
        }
    } else {
        $safeExtraDays = (!$isLunas && $isSafe) ? max(0, $paidDays - $safePoint) : 0;
        $safeExtraAmount = (!$isLunas && $isSafe && $dailyAmount > 0)
            ? round($safeExtraDays * $dailyAmount, 2)
            : 0.0;
    }

    $member = [
        'member_id' => intval($row['id']),
        'name' => $row['name'],
        'region_name' => $row['region_name'] ?: '-',
        'package_name' => $row['package_name'] ?: '-',
        'package_type' => $packageType,
        'incomplete_cut_percent' => $cutPercent,
        'cashback_amount' => floatval($row['cashback_amount'] ?? 0),
        'cut_amount' => $cutAmount,
        'daily_amount' => $dailyAmount,
        'safe_point' => $safePoint,
        'target_days' => $targetDays,
        'paid_days' => $paidDays,
        'is_lunas' => $isLunas,
        'is_safe' => $isSafe,
        'safe_extra_days' => $safeExtraDays,
        'safe_extra_amount' => $safeExtraAmount,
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
    $memberCashback = floatval($row['cashback_amount'] ?? 0);
    if ($isLunas) {
        $grouped[$agentId]['summary']['lunas_count'] += 1;
        $grouped[$agentId]['summary']['total_lunas_cashback'] += $memberCashback;
    }
    $grouped[$agentId]['summary']['total_paid'] += $totalPaid;
    $grouped[$agentId]['summary']['total_deposited'] += $depositedAmount;
    $grouped[$agentId]['summary']['total_assets'] += $remainingAsset;
    $grouped[$agentId]['summary']['total_safe_extra'] += $safeExtraAmount;
    $grouped[$agentId]['summary']['total_payout'] += ($isLunas ? $memberCashback : $safeExtraAmount);
}

$data = array_values(array_map(function ($item) {
    $item['summary']['total_paid'] = round($item['summary']['total_paid'], 2);
    $item['summary']['total_deposited'] = round($item['summary']['total_deposited'], 2);
    $item['summary']['total_assets'] = round($item['summary']['total_assets'], 2);
    $item['summary']['total_safe_extra'] = round($item['summary']['total_safe_extra'], 2);
    $item['summary']['total_lunas_cashback'] = round($item['summary']['total_lunas_cashback'], 2);
    $item['summary']['total_payout'] = round($item['summary']['total_payout'], 2);
    return $item;
}, $grouped));

jsonResponse([
    'success' => true,
    'data' => $data
]);
