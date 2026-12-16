<?php
/**
 * Dashboard - Agent API
 * GET /api/dashboard/agent.php
 * Auth: Agen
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
ensureDepositSchema($db);

$agentId = $user['id'];
$currentMonth = date('Y-m');

// Paket agen
$stmt = $db->prepare("
    SELECT pp.id, pp.name, pp.price, pp.daily_payment, pp.total_days, pp.status
    FROM agent_packages ap 
    JOIN parcel_packages pp ON ap.package_id = pp.id 
    WHERE ap.agent_id = ?
    ORDER BY pp.name ASC
");
$stmt->execute([$agentId]);
$packages = $stmt->fetchAll();
$activePackageCount = 0;
foreach ($packages as &$package) {
    $package['price'] = floatval($package['price']);
    $package['daily_payment'] = floatval($package['daily_payment']);
    $package['total_days'] = intval($package['total_days']);
    if (($package['status'] ?? '') === 'active') {
        $activePackageCount++;
    }
}
unset($package);

// Rekap pembayaran anggota (ALL status)
$stmt = $db->prepare("
    SELECT
        m.id,
        m.status,
        m.daily_amount,
        m.target_days,
        m.target_total,
        pp.price AS package_price,
        COALESCE(SUM(mp.day_count), 0) AS paid_days,
        COALESCE(SUM(mp.amount), 0) AS total_paid
    FROM agent_members m
    JOIN parcel_packages pp ON pp.id = m.package_id
    LEFT JOIN member_payments mp ON mp.member_id = m.id
    WHERE m.agent_id = ?
    GROUP BY
        m.id, m.status, m.daily_amount, m.target_days, m.target_total, pp.price
");
$stmt->execute([$agentId]);
$members = $stmt->fetchAll();

$memberSummaryAll = [
    'total_members' => 0,
    'active_members' => 0,
    'inactive_members' => 0,
    'total_paid' => 0.0,
    'total_target' => 0.0,
    'total_remaining' => 0.0,
    'paid_days' => 0,
    'target_days' => 0,
    'percentage' => 0.0
];

$memberSummaryActive = [
    'total_members' => 0,
    'total_paid' => 0.0,
    'total_target' => 0.0,
    'total_remaining' => 0.0,
    'paid_days' => 0,
    'target_days' => 0,
    'percentage' => 0.0
];

foreach ($members as $member) {
    $status = ($member['status'] ?? 'active') === 'inactive' ? 'inactive' : 'active';
    $dailyAmount = floatval($member['daily_amount']);
    $targetDays = intval($member['target_days']);
    $targetTotal = floatval($member['target_total']);
    $packagePrice = floatval($member['package_price']);
    $paidDays = intval($member['paid_days']);
    $totalPaid = floatval($member['total_paid']);

    if ($targetTotal <= 0) {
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

    $memberSummaryAll['total_members'] += 1;
    if ($status === 'active') {
        $memberSummaryAll['active_members'] += 1;
    } else {
        $memberSummaryAll['inactive_members'] += 1;
    }
    $memberSummaryAll['total_paid'] += $totalPaid;
    $memberSummaryAll['total_target'] += $targetTotal;
    $memberSummaryAll['total_remaining'] += $remainingAmount;
    $memberSummaryAll['paid_days'] += $paidDays;
    $memberSummaryAll['target_days'] += $targetDays;

    if ($status === 'active') {
        $memberSummaryActive['total_members'] += 1;
        $memberSummaryActive['total_paid'] += $totalPaid;
        $memberSummaryActive['total_target'] += $targetTotal;
        $memberSummaryActive['total_remaining'] += $remainingAmount;
        $memberSummaryActive['paid_days'] += $paidDays;
        $memberSummaryActive['target_days'] += $targetDays;
    }
}

$memberSummaryAll['total_paid'] = round($memberSummaryAll['total_paid'], 2);
$memberSummaryAll['total_target'] = round($memberSummaryAll['total_target'], 2);
$memberSummaryAll['total_remaining'] = round($memberSummaryAll['total_remaining'], 2);
$memberSummaryAll['percentage'] = $memberSummaryAll['total_target'] > 0
    ? round(($memberSummaryAll['total_paid'] / $memberSummaryAll['total_target']) * 100, 1)
    : 0;

$memberSummaryActive['total_paid'] = round($memberSummaryActive['total_paid'], 2);
$memberSummaryActive['total_target'] = round($memberSummaryActive['total_target'], 2);
$memberSummaryActive['total_remaining'] = round($memberSummaryActive['total_remaining'], 2);
$memberSummaryActive['percentage'] = $memberSummaryActive['total_target'] > 0
    ? round(($memberSummaryActive['total_paid'] / $memberSummaryActive['total_target']) * 100, 1)
    : 0;

// Pembayaran anggota bulan ini
$stmt = $db->prepare("
    SELECT
        COALESCE(SUM(day_count), 0) AS paid_days,
        COALESCE(SUM(amount), 0) AS total_paid
    FROM member_payments
    WHERE agent_id = ? AND DATE_FORMAT(payment_date, '%Y-%m') = ?
");
$stmt->execute([$agentId, $currentMonth]);
$memberMonth = $stmt->fetch();
$memberPaidDaysMonth = intval($memberMonth['paid_days'] ?? 0);
$memberPaidMonth = floatval($memberMonth['total_paid'] ?? 0);

// Pembayaran anggota terbaru
$stmt = $db->prepare("
    SELECT
        mp.id,
        mp.payment_date,
        mp.day_count,
        mp.amount,
        mp.description,
        mp.created_at,
        m.name AS member_name,
        pp.name AS package_name
    FROM member_payments mp
    JOIN agent_members m ON m.id = mp.member_id
    JOIN parcel_packages pp ON pp.id = m.package_id
    WHERE mp.agent_id = ?
    ORDER BY mp.payment_date DESC, mp.id DESC
    LIMIT 5
");
$stmt->execute([$agentId]);
$recentMemberPayments = $stmt->fetchAll();
foreach ($recentMemberPayments as &$payment) {
    $payment['day_count'] = intval($payment['day_count']);
    $payment['amount'] = floatval($payment['amount']);
}
unset($payment);

// Total setoran bulan ini
$stmt = $db->prepare("SELECT COALESCE(SUM(amount), 0) FROM deposits WHERE agent_id = ? AND status = 'verified' AND DATE_FORMAT(created_at, '%Y-%m') = ?");
$stmt->execute([$agentId, $currentMonth]);
$totalDepositsMonth = $stmt->fetchColumn();

// Total setoran keseluruhan
$stmt = $db->prepare("SELECT COALESCE(SUM(amount), 0) FROM deposits WHERE agent_id = ? AND status = 'verified'");
$stmt->execute([$agentId]);
$totalDepositsAll = $stmt->fetchColumn();

// Pending setoran
$stmt = $db->prepare("SELECT COUNT(*) FROM deposits WHERE agent_id = ? AND status = 'pending'");
$stmt->execute([$agentId]);
$pendingCount = $stmt->fetchColumn();

// Nominal setoran pending
$stmt = $db->prepare("
    SELECT COALESCE(SUM(amount), 0)
    FROM deposits
    WHERE agent_id = ? AND status = 'pending'
");
$stmt->execute([$agentId]);
$pendingAmount = $stmt->fetchColumn();

// Pembayaran anggota yang belum pernah dimasukkan ke setoran
$stmt = $db->prepare("
    SELECT COALESCE(SUM(amount), 0)
    FROM member_payments
    WHERE agent_id = ? AND deposit_id IS NULL
");
$stmt->execute([$agentId]);
$undepositedAmount = $stmt->fetchColumn();

// Setoran per bulan (6 bulan terakhir)
$stmt = $db->prepare("
    SELECT DATE_FORMAT(created_at, '%Y-%m') as month, 
           COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) as total
    FROM deposits 
    WHERE agent_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
    GROUP BY DATE_FORMAT(created_at, '%Y-%m')
    ORDER BY month ASC
");
$stmt->execute([$agentId]);
$depositChart = $stmt->fetchAll();

// Setoran terakhir
$stmt = $db->prepare("
    SELECT
        d.amount,
        d.status,
        d.payment_method,
        d.description,
        d.created_at,
        pp.name as package_name,
        COALESCE(di.member_count, 0) AS member_count,
        COALESCE(di.total_days, 0) AS total_days
    FROM deposits d 
    JOIN parcel_packages pp ON d.package_id = pp.id 
    LEFT JOIN (
        SELECT
            deposit_id,
            COUNT(DISTINCT member_id) AS member_count,
            COALESCE(SUM(day_count), 0) AS total_days
        FROM member_payments
        WHERE deposit_id IS NOT NULL
        GROUP BY deposit_id
    ) di ON di.deposit_id = d.id
    WHERE d.agent_id = ? 
    ORDER BY d.created_at DESC LIMIT 5
");
$stmt->execute([$agentId]);
$recentDeposits = $stmt->fetchAll();
foreach ($recentDeposits as &$deposit) {
    $deposit['amount'] = floatval($deposit['amount']);
    $deposit['payment_method'] = $deposit['payment_method'] ?? 'transfer';
    $deposit['member_count'] = intval($deposit['member_count'] ?? 0);
    $deposit['total_days'] = intval($deposit['total_days'] ?? 0);
}
unset($deposit);

$remainingToDeposit = max(0, floatval($undepositedAmount));
$overDeposited = max(0, floatval($totalDepositsAll) - floatval($memberSummaryAll['total_paid']));
$syncPercentage = floatval($memberSummaryAll['total_paid']) > 0
    ? round((min(floatval($totalDepositsAll), floatval($memberSummaryAll['total_paid'])) / floatval($memberSummaryAll['total_paid'])) * 100, 1)
    : (floatval($totalDepositsAll) > 0 ? 100 : 0);

// Legacy fields (dipertahankan agar frontend lama tidak pecah)
$targetMonth = floatval($memberSummaryActive['total_target']);
$percentage = $targetMonth > 0 ? round(($memberPaidMonth / $targetMonth) * 100, 1) : 0;
$remaining = max(0, $targetMonth - $memberPaidMonth);


jsonResponse([
    'success' => true,
    'data' => [
        'packages' => $packages,
        'active_package_count' => intval($activePackageCount),
        'members' => [
            'summary_all' => $memberSummaryAll,
            'summary_active' => $memberSummaryActive,
            'total_paid_month' => $memberPaidMonth,
            'paid_days_month' => $memberPaidDaysMonth,
            'recent_payments' => $recentMemberPayments
        ],
        'deposits' => [
            'total_verified_month' => floatval($totalDepositsMonth),
            'total_verified_all' => floatval($totalDepositsAll),
            'pending_count' => intval($pendingCount),
            'pending_amount' => floatval($pendingAmount),
            'recent' => $recentDeposits,
            'chart' => $depositChart
        ],
        'sync' => [
            'member_total_paid' => floatval($memberSummaryAll['total_paid']),
            'verified_deposit_total' => floatval($totalDepositsAll),
            'remaining_to_deposit' => round($remainingToDeposit, 2),
            'undeposited_amount' => round(floatval($undepositedAmount), 2),
            'over_deposited' => round($overDeposited, 2),
            'percentage' => $syncPercentage
        ],
        'total_deposits_month' => floatval($totalDepositsMonth),
        'total_deposits_all' => floatval($totalDepositsAll),
        'pending_count' => intval($pendingCount),
        'target_month' => floatval($targetMonth),
        'remaining' => $remaining,
        'percentage' => $percentage,
        'deposit_chart' => $depositChart,
        'recent_deposits' => $recentDeposits
    ]
]);
