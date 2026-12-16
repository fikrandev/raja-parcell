<?php
/**
 * Agents - Member Payments (Owner) API
 * GET /api/agents/member-payments.php?member_id=X
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');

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
        m.region_name,
        m.status,
        m.agent_id,
        u.name AS agent_name,
        pp.name AS package_name
    FROM agent_members m
    JOIN users u ON u.id = m.agent_id AND u.role = 'agen'
    LEFT JOIN parcel_packages pp ON pp.id = m.package_id
    WHERE m.id = ?
    LIMIT 1
");
$stmt->execute([$memberId]);
$member = $stmt->fetch();

if (!$member) {
    jsonResponse(['success' => false, 'message' => 'Anggota tidak ditemukan'], 404);
}

$stmt = $db->prepare("
    SELECT
        mp.id,
        mp.payment_date,
        mp.day_count,
        mp.amount,
        mp.description,
        mp.deposit_id,
        d.status AS deposit_status,
        mp.created_at
    FROM member_payments mp
    LEFT JOIN deposits d ON d.id = mp.deposit_id
    WHERE mp.member_id = ?
    ORDER BY mp.payment_date DESC, mp.id DESC
");
$stmt->execute([$memberId]);
$payments = $stmt->fetchAll();

$summary = [
    'total_paid' => 0.0,
    'total_deposited' => 0.0,
    'total_undeposited' => 0.0
];

foreach ($payments as &$payment) {
    $payment['id'] = intval($payment['id']);
    $payment['day_count'] = intval($payment['day_count']);
    $payment['amount'] = floatval($payment['amount']);
    $payment['deposit_id'] = $payment['deposit_id'] !== null ? intval($payment['deposit_id']) : null;
    $payment['is_deposited'] = $payment['deposit_id'] !== null;

    $amount = floatval($payment['amount']);
    $summary['total_paid'] += $amount;
    if ($payment['is_deposited']) {
        $summary['total_deposited'] += $amount;
    } else {
        $summary['total_undeposited'] += $amount;
    }
}
unset($payment);

$summary['total_paid'] = round($summary['total_paid'], 2);
$summary['total_deposited'] = round($summary['total_deposited'], 2);
$summary['total_undeposited'] = round($summary['total_undeposited'], 2);

jsonResponse([
    'success' => true,
    'data' => [
        'member' => [
            'id' => intval($member['id']),
            'name' => $member['name'],
            'region_name' => $member['region_name'] ?: '-',
            'status' => $member['status'],
            'agent_id' => intval($member['agent_id']),
            'agent_name' => $member['agent_name'],
            'package_name' => $member['package_name'] ?: '-'
        ],
        'summary' => $summary,
        'payments' => $payments
    ]
]);

