<?php
/**
 * Deposits - Ready Members API
 * GET /api/deposits/ready-members.php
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
ensureAgentMemberSchema($db);
ensureDepositSchema($db);

$stmt = $db->prepare("
    SELECT
        m.id AS member_id,
        m.name AS member_name,
        m.phone,
        m.status AS member_status,
        m.daily_amount,
        m.package_id,
        pp.name AS package_name,
        COUNT(mp.id) AS payment_count,
        COALESCE(SUM(mp.day_count), 0) AS unpaid_days,
        COALESCE(SUM(mp.amount), 0) AS unpaid_amount,
        MIN(mp.payment_date) AS first_payment_date,
        MAX(mp.payment_date) AS last_payment_date
    FROM member_payments mp
    JOIN agent_members m ON m.id = mp.member_id
    JOIN parcel_packages pp ON pp.id = m.package_id
    WHERE mp.agent_id = ?
      AND m.agent_id = ?
      AND mp.deposit_id IS NULL
    GROUP BY
        m.id, m.name, m.phone, m.status, m.daily_amount, m.package_id, pp.name
    ORDER BY last_payment_date DESC, m.name ASC
");
$stmt->execute([$user['id'], $user['id']]);
$rows = $stmt->fetchAll();

$summary = [
    'member_count' => 0,
    'payment_count' => 0,
    'total_days' => 0,
    'total_amount' => 0.0
];

foreach ($rows as &$row) {
    $row['member_id'] = intval($row['member_id']);
    $row['package_id'] = intval($row['package_id']);
    $row['payment_count'] = intval($row['payment_count']);
    $row['unpaid_days'] = intval($row['unpaid_days']);
    $row['unpaid_amount'] = floatval($row['unpaid_amount']);
    $row['daily_amount'] = floatval($row['daily_amount'] ?? 0);

    $summary['member_count'] += 1;
    $summary['payment_count'] += $row['payment_count'];
    $summary['total_days'] += $row['unpaid_days'];
    $summary['total_amount'] += $row['unpaid_amount'];
}
unset($row);

$summary['total_amount'] = round($summary['total_amount'], 2);

jsonResponse([
    'success' => true,
    'data' => [
        'members' => $rows,
        'summary' => $summary
    ]
]);
