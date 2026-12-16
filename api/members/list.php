<?php
/**
 * Members - List API
 * GET /api/members/list.php?all=1
 * Auth: Agen only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = getAuthUser();
if ($user['role'] !== 'agen') {
    jsonResponse(['success' => false, 'message' => 'Akses ditolak'], 403);
}

$db = getDB();
ensureProductPackageSchema($db);
ensureAgentMemberSchema($db);

$showAll = isset($_GET['all']);
$statusWhere = $showAll ? '' : " AND m.status = 'active'";

$stmt = $db->prepare("
    SELECT
        m.id,
        m.agent_id,
        m.package_id,
        m.name,
        m.reseller_name,
        m.phone,
        m.region_name,
        m.address,
        m.daily_amount,
        m.target_days,
        m.target_total,
        m.start_date,
        m.status,
        m.created_at,
        pp.name AS package_name,
        COALESCE(pp.package_type, 'barang') AS package_type,
        pp.daily_payment AS package_daily_payment,
        pp.total_days AS package_total_days,
        pp.safe_point AS package_safe_point,
        COALESCE(pp.incomplete_cut_percent, 0) AS package_cut_percent,
        COALESCE(pp.cashback_amount, 0) AS package_cashback_amount,
        pp.price AS package_price,
        COALESCE(SUM(mp.day_count), 0) AS paid_days,
        COALESCE(SUM(mp.amount), 0) AS total_paid,
        COALESCE(SUM(CASE WHEN mp.deposit_id IS NULL THEN mp.day_count ELSE 0 END), 0) AS undeposited_days,
        COALESCE(SUM(CASE WHEN mp.deposit_id IS NULL THEN mp.amount ELSE 0 END), 0) AS undeposited_amount,
        COALESCE(SUM(CASE WHEN mp.deposit_id IS NOT NULL THEN mp.day_count ELSE 0 END), 0) AS deposited_days,
        COALESCE(SUM(CASE WHEN mp.deposit_id IS NOT NULL THEN mp.amount ELSE 0 END), 0) AS deposited_amount,
        MAX(mp.payment_date) AS last_payment_date
    FROM agent_members m
    JOIN parcel_packages pp ON pp.id = m.package_id
    LEFT JOIN member_payments mp ON mp.member_id = m.id
    WHERE m.agent_id = ? $statusWhere
    GROUP BY
        m.id, m.agent_id, m.package_id, m.name, m.reseller_name, m.phone, m.region_name, m.address,
        m.daily_amount, m.target_days, m.target_total, m.start_date, m.status, m.created_at,
        pp.name, pp.package_type, pp.daily_payment, pp.total_days, pp.safe_point, pp.incomplete_cut_percent, pp.cashback_amount, pp.price
    ORDER BY LOWER(TRIM(m.name)) ASC, m.name ASC, m.id ASC
");
$stmt->execute([$user['id']]);
$members = $stmt->fetchAll();

$summary = [
    'total_members' => 0,
    'total_paid' => 0.0,
    'total_undeposited' => 0.0,
    'total_deposited' => 0.0,
    'total_target' => 0.0,
    'total_remaining' => 0.0
];

foreach ($members as &$member) {
    $dailyAmount = floatval($member['daily_amount']);
    $targetDays = intval($member['target_days']);
    $targetTotal = floatval($member['target_total']);
    $totalPaid = floatval($member['total_paid']);
    $paidDays = intval($member['paid_days']);
    $undepositedDays = intval($member['undeposited_days']);
    $undepositedAmount = floatval($member['undeposited_amount']);
    $depositedDays = intval($member['deposited_days']);
    $depositedAmount = floatval($member['deposited_amount']);

    if ($targetTotal <= 0) {
        $packagePrice = floatval($member['package_price']);
        if ($packagePrice > 0) {
            $targetTotal = $packagePrice;
        } elseif ($dailyAmount > 0 && $targetDays > 0) {
            $targetTotal = $dailyAmount * $targetDays;
        }
    }

    if ($targetDays <= 0 && $dailyAmount > 0 && $targetTotal > 0) {
        $targetDays = intval(ceil($targetTotal / $dailyAmount));
    }

    $remainingAmount = max(0, $targetTotal - $totalPaid);
    $remainingDays = $targetDays > 0 ? max(0, $targetDays - $paidDays) : 0;
    $percentage = $targetTotal > 0 ? round(($totalPaid / $targetTotal) * 100, 1) : 0;

    $packageType = ($member['package_type'] ?? 'barang') === 'uang' ? 'uang' : 'barang';
    $cutPercent = $packageType === 'uang' ? floatval($member['package_cut_percent'] ?? 0) : 0.0;
    $safePoint = intval($member['package_safe_point'] ?? 70);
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

    $member['package_type'] = $packageType;
    $member['package_cut_percent'] = $cutPercent;
    $member['package_cashback_amount'] = floatval($member['package_cashback_amount'] ?? 0);
    $member['cut_amount'] = $cutAmount;
    $member['daily_amount'] = $dailyAmount;
    $member['target_days'] = $targetDays;
    $member['package_safe_point'] = $safePoint;
    $member['is_lunas'] = $isLunas;
    $member['is_safe'] = $isSafe;
    $member['safe_extra_days'] = $safeExtraDays;
    $member['safe_extra_amount'] = $safeExtraAmount;
    $member['target_total'] = $targetTotal;
    $member['total_paid'] = $totalPaid;
    $member['paid_days'] = $paidDays;
    $member['undeposited_days'] = $undepositedDays;
    $member['undeposited_amount'] = $undepositedAmount;
    $member['deposited_days'] = $depositedDays;
    $member['deposited_amount'] = $depositedAmount;
    $member['remaining_amount'] = $remainingAmount;
    $member['remaining_days'] = $remainingDays;
    $member['percentage'] = $percentage;

    $summary['total_members'] += 1;
    $summary['total_paid'] += $totalPaid;
    $summary['total_undeposited'] += $undepositedAmount;
    $summary['total_deposited'] += $depositedAmount;
    $summary['total_target'] += $targetTotal;
    $summary['total_remaining'] += $remainingAmount;
}

$summary['total_paid'] = round($summary['total_paid'], 2);
$summary['total_undeposited'] = round($summary['total_undeposited'], 2);
$summary['total_deposited'] = round($summary['total_deposited'], 2);
$summary['total_target'] = round($summary['total_target'], 2);
$summary['total_remaining'] = round($summary['total_remaining'], 2);
$summary['percentage'] = $summary['total_target'] > 0
    ? round(($summary['total_paid'] / $summary['total_target']) * 100, 1)
    : 0;

$stmt = $db->query("
    SELECT
        pp.id,
        pp.name,
        pp.daily_payment,
        pp.total_days,
        pp.price
    FROM parcel_packages pp
    WHERE pp.status = 'active'
    ORDER BY pp.name ASC
");
$packages = $stmt->fetchAll();

$stmt = $db->prepare("
    SELECT DISTINCT TRIM(reseller_name) AS reseller_name
    FROM agent_members
    WHERE agent_id = ?
      AND reseller_name IS NOT NULL
      AND TRIM(reseller_name) != ''
    ORDER BY LOWER(TRIM(reseller_name)) ASC
");
$stmt->execute([$user['id']]);
$resellers = $stmt->fetchAll(PDO::FETCH_COLUMN);

jsonResponse([
    'success' => true,
    'data' => [
        'members' => $members,
        'packages' => $packages,
        'resellers' => $resellers,
        'summary' => $summary
    ]
]);
