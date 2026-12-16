<?php
/**
 * Agents - Detail API
 * GET /api/agents/detail.php?id=X
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');

if (!isset($_GET['id'])) {
    jsonResponse(['success' => false, 'message' => 'ID agen diperlukan'], 400);
}

$db = getDB();
ensureAgentMemberSchema($db);
ensureDepositSchema($db);
$agentId = intval($_GET['id']);

// Get agent info
$stmt = $db->prepare("SELECT id, name, phone, address, username, status, photo, created_at FROM users WHERE id = ? AND role = 'agen'");
$stmt->execute([$agentId]);
$agent = $stmt->fetch();

if (!$agent) {
    jsonResponse(['success' => false, 'message' => 'Agen tidak ditemukan'], 404);
}

$agent['photo'] = $agent['photo'] ? (BASE_URL . '/assets/uploads/' . $agent['photo']) : null;

// Get packages (tetap dikirim untuk kompatibilitas)
$stmt = $db->prepare("
    SELECT pp.id, pp.name, pp.price 
    FROM agent_packages ap 
    JOIN parcel_packages pp ON ap.package_id = pp.id 
    WHERE ap.agent_id = ?
");
$stmt->execute([$agentId]);
$agent['packages'] = $stmt->fetchAll();

// Get member recaps
$stmt = $db->prepare("
    SELECT
        m.id,
        m.name,
        m.phone,
        m.status,
        m.daily_amount,
        m.target_days,
        m.target_total,
        m.start_date,
        pp.name AS package_name,
        COALESCE(SUM(mp.day_count), 0) AS paid_days,
        COALESCE(SUM(mp.amount), 0) AS total_paid,
        COALESCE(SUM(CASE WHEN mp.deposit_id IS NOT NULL THEN mp.day_count ELSE 0 END), 0) AS deposited_days,
        COALESCE(SUM(CASE WHEN mp.deposit_id IS NOT NULL THEN mp.amount ELSE 0 END), 0) AS deposited_amount,
        COALESCE(SUM(CASE WHEN mp.deposit_id IS NULL THEN mp.day_count ELSE 0 END), 0) AS undeposited_days,
        COALESCE(SUM(CASE WHEN mp.deposit_id IS NULL THEN mp.amount ELSE 0 END), 0) AS undeposited_amount
    FROM agent_members m
    LEFT JOIN parcel_packages pp ON pp.id = m.package_id
    LEFT JOIN member_payments mp ON mp.member_id = m.id
    WHERE m.agent_id = ?
    GROUP BY
        m.id, m.name, m.phone, m.status, m.daily_amount, m.target_days, m.target_total, m.start_date, pp.name
    ORDER BY LOWER(TRIM(m.name)) ASC, m.name ASC, m.id ASC
");
$stmt->execute([$agentId]);
$members = $stmt->fetchAll();

// Get member payment history
$stmt = $db->prepare("
    SELECT
        mp.id,
        mp.member_id,
        mp.payment_date,
        mp.day_count,
        mp.amount,
        mp.description,
        mp.deposit_id,
        mp.created_at
    FROM member_payments mp
    JOIN agent_members m ON m.id = mp.member_id
    WHERE mp.agent_id = ?
    ORDER BY mp.payment_date DESC, mp.id DESC
");
$stmt->execute([$agentId]);
$payments = $stmt->fetchAll();

$paymentsByMember = [];
$totalMemberPayments = 0.0;
foreach ($payments as $payment) {
    $memberId = intval($payment['member_id']);
    $payment['id'] = intval($payment['id']);
    $payment['day_count'] = intval($payment['day_count']);
    $payment['amount'] = floatval($payment['amount']);
    $payment['deposit_id'] = isset($payment['deposit_id']) ? intval($payment['deposit_id']) : null;
    $paymentsByMember[$memberId][] = $payment;
    $totalMemberPayments += floatval($payment['amount']);
}

foreach ($members as &$member) {
    $member['id'] = intval($member['id']);
    $member['daily_amount'] = floatval($member['daily_amount']);
    $member['target_days'] = intval($member['target_days']);
    $member['target_total'] = floatval($member['target_total']);
    $member['paid_days'] = intval($member['paid_days']);
    $member['total_paid'] = floatval($member['total_paid']);
    $member['deposited_days'] = intval($member['deposited_days']);
    $member['deposited_amount'] = floatval($member['deposited_amount']);
    $member['undeposited_days'] = intval($member['undeposited_days']);
    $member['undeposited_amount'] = floatval($member['undeposited_amount']);
    $member['remaining_amount'] = max(0, $member['target_total'] - $member['total_paid']);
    $member['payments'] = $paymentsByMember[$member['id']] ?? [];
}
unset($member);

$agent['members'] = $members;
$agent['member_count'] = count($members);
$agent['total_member_payments'] = round($totalMemberPayments, 2);

// Get deposits (tetap dikirim untuk kompatibilitas)
$stmt = $db->prepare("
    SELECT d.*, pp.name as package_name 
    FROM deposits d 
    JOIN parcel_packages pp ON d.package_id = pp.id 
    WHERE d.agent_id = ? 
    ORDER BY d.created_at DESC 
    LIMIT 50
");
$stmt->execute([$agentId]);
$agent['deposits'] = $stmt->fetchAll();
foreach ($agent['deposits'] as &$deposit) {
    $deposit['amount'] = floatval($deposit['amount']);
    $deposit['payment_method'] = $deposit['payment_method'] ?? 'transfer';
    $deposit['proof_photo'] = $deposit['proof_photo'] ? (BASE_URL . '/assets/uploads/' . $deposit['proof_photo']) : null;
}
unset($deposit);

jsonResponse([
    'success' => true,
    'data' => $agent
]);
