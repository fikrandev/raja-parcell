<?php
/**
 * Members - Payment History API
 * GET /api/members/payments.php?member_id=X&month=YYYY-MM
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

if (!isset($_GET['member_id']) || intval($_GET['member_id']) <= 0) {
    jsonResponse(['success' => false, 'message' => 'member_id wajib diisi'], 400);
}

$memberId = intval($_GET['member_id']);
$db = getDB();
ensureAgentMemberSchema($db);
ensureDepositSchema($db);

$stmt = $db->prepare("
    SELECT
        m.id,
        m.name,
        m.phone,
        m.daily_amount,
        m.target_days,
        m.target_total,
        m.start_date,
        m.status,
        pp.name AS package_name
    FROM agent_members m
    JOIN parcel_packages pp ON pp.id = m.package_id
    WHERE m.id = ? AND m.agent_id = ?
    LIMIT 1
");
$stmt->execute([$memberId, $user['id']]);
$member = $stmt->fetch();

if (!$member) {
    jsonResponse(['success' => false, 'message' => 'Anggota tidak ditemukan'], 404);
}

$query = "
    SELECT
        mp.id,
        mp.payment_date,
        mp.day_count,
        mp.amount,
        mp.description,
        mp.deposit_id,
        d.status AS deposit_status,
        mp.created_at,
        mp.updated_at
    FROM member_payments mp
    LEFT JOIN deposits d ON d.id = mp.deposit_id
    WHERE mp.member_id = ? AND mp.agent_id = ?
";
$params = [$memberId, $user['id']];

if (isset($_GET['month']) && $_GET['month']) {
    $query .= " AND DATE_FORMAT(mp.payment_date, '%Y-%m') = ? ";
    $params[] = $_GET['month'];
}

if (isset($_GET['start_date']) && $_GET['start_date']) {
    $query .= " AND mp.payment_date >= ? ";
    $params[] = $_GET['start_date'];
}

if (isset($_GET['end_date']) && $_GET['end_date']) {
    $query .= " AND mp.payment_date <= ? ";
    $params[] = $_GET['end_date'];
}

$query .= " ORDER BY mp.payment_date DESC, mp.id DESC";

$stmt = $db->prepare($query);
$stmt->execute($params);
$payments = $stmt->fetchAll();

$stmt = $db->prepare("
    SELECT
        COALESCE(SUM(day_count), 0) AS paid_days,
        COALESCE(SUM(amount), 0) AS total_paid,
        COALESCE(SUM(CASE WHEN deposit_id IS NULL THEN day_count ELSE 0 END), 0) AS undeposited_days,
        COALESCE(SUM(CASE WHEN deposit_id IS NULL THEN amount ELSE 0 END), 0) AS undeposited_amount,
        COALESCE(SUM(CASE WHEN deposit_id IS NOT NULL THEN day_count ELSE 0 END), 0) AS deposited_days,
        COALESCE(SUM(CASE WHEN deposit_id IS NOT NULL THEN amount ELSE 0 END), 0) AS deposited_amount
    FROM member_payments
    WHERE member_id = ? AND agent_id = ?
");
$stmt->execute([$memberId, $user['id']]);
$recap = $stmt->fetch();

$targetTotal = floatval($member['target_total']);
$totalPaid = floatval($recap['total_paid']);
$remainingAmount = max(0, $targetTotal - $totalPaid);
$percentage = $targetTotal > 0 ? round(($totalPaid / $targetTotal) * 100, 1) : 0;
$undepositedDays = intval($recap['undeposited_days'] ?? 0);
$undepositedAmount = floatval($recap['undeposited_amount'] ?? 0);
$depositedDays = intval($recap['deposited_days'] ?? 0);
$depositedAmount = floatval($recap['deposited_amount'] ?? 0);

foreach ($payments as &$payment) {
    $payment['id'] = intval($payment['id']);
    $payment['day_count'] = intval($payment['day_count']);
    $payment['amount'] = floatval($payment['amount']);
    $payment['deposit_id'] = $payment['deposit_id'] !== null ? intval($payment['deposit_id']) : null;
    $payment['is_deposited'] = $payment['deposit_id'] !== null;
}
unset($payment);

jsonResponse([
    'success' => true,
    'data' => [
        'member' => [
            'id' => intval($member['id']),
            'name' => $member['name'],
            'phone' => $member['phone'],
            'package_name' => $member['package_name'],
            'status' => $member['status'],
            'daily_amount' => floatval($member['daily_amount']),
            'target_days' => intval($member['target_days']),
            'target_total' => $targetTotal,
            'start_date' => $member['start_date'],
            'paid_days' => intval($recap['paid_days']),
            'total_paid' => $totalPaid,
            'undeposited_days' => $undepositedDays,
            'undeposited_amount' => $undepositedAmount,
            'deposited_days' => $depositedDays,
            'deposited_amount' => $depositedAmount,
            'remaining_amount' => $remainingAmount,
            'percentage' => $percentage
        ],
        'payments' => $payments
    ]
]);
