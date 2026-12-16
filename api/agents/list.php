<?php
/**
 * Agents - List API
 * GET /api/agents/list.php
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$db = getDB();
ensureUserRegionSchema($db);
ensureAgentMemberSchema($db);
ensureDepositSchema($db);

$stmt = $db->query("
    SELECT
        u.id,
        u.name,
        u.phone,
        u.region_name,
        u.address,
        u.username,
        u.status,
        u.photo,
        u.created_at,
        COALESCE(am.member_count, 0) AS member_count,
        COALESCE(mp.total_member_payments, 0) AS total_keuangan_agen,
        COALESCE(mp.total_paid_days, 0) AS total_paid_days,
        COALESCE(ds.total_deposits, 0) AS total_deposits,
        COALESCE(dp.deposited_days, 0) AS deposited_days,
        COALESCE(dp.deposited_amount, 0) AS deposited_amount,
        COALESCE(ud.undeposited_days, 0) AS undeposited_days,
        COALESCE(ud.undeposited_amount, 0) AS sisa_di_agen
        ,
        COALESCE(ud.undeposited_amount, 0) AS undeposited_amount,
        COALESCE(tg.total_target_days, 0) AS total_target_days,
        COALESCE(tg.total_target_amount, 0) AS total_target_amount
    FROM users u
    LEFT JOIN (
        SELECT agent_id, COUNT(*) AS member_count
        FROM agent_members
        GROUP BY agent_id
    ) am ON am.agent_id = u.id
    LEFT JOIN (
        SELECT
            agent_id,
            COALESCE(SUM(amount), 0) AS total_member_payments,
            COALESCE(SUM(day_count), 0) AS total_paid_days
        FROM member_payments
        GROUP BY agent_id
    ) mp ON mp.agent_id = u.id
    LEFT JOIN (
        SELECT agent_id, COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) AS total_deposits
        FROM deposits
        GROUP BY agent_id
    ) ds ON ds.agent_id = u.id
    LEFT JOIN (
        SELECT
            agent_id,
            COALESCE(SUM(day_count), 0) AS deposited_days,
            COALESCE(SUM(amount), 0) AS deposited_amount
        FROM member_payments
        WHERE deposit_id IS NOT NULL
        GROUP BY agent_id
    ) dp ON dp.agent_id = u.id
    LEFT JOIN (
        SELECT
            agent_id,
            COALESCE(SUM(day_count), 0) AS undeposited_days,
            COALESCE(SUM(amount), 0) AS undeposited_amount
        FROM member_payments
        WHERE deposit_id IS NULL
        GROUP BY agent_id
    ) ud ON ud.agent_id = u.id
    LEFT JOIN (
        SELECT
            agent_id,
            COALESCE(SUM(target_days), 0) AS total_target_days,
            COALESCE(SUM(target_total), 0) AS total_target_amount
        FROM agent_members
        GROUP BY agent_id
    ) tg ON tg.agent_id = u.id
    WHERE u.role = 'agen'
    ORDER BY u.created_at DESC
");

$agents = $stmt->fetchAll();

foreach ($agents as &$agent) {
    $agent['member_count'] = intval($agent['member_count']);
    $agent['total_keuangan_agen'] = floatval($agent['total_keuangan_agen']);
    $agent['total_paid_days'] = intval($agent['total_paid_days']);
    $agent['total_deposits'] = floatval($agent['total_deposits']);
    $agent['deposited_days'] = intval($agent['deposited_days']);
    $agent['deposited_amount'] = floatval($agent['deposited_amount']);
    $agent['undeposited_days'] = intval($agent['undeposited_days']);
    $agent['sisa_di_agen'] = floatval($agent['sisa_di_agen']);
    $agent['undeposited_amount'] = floatval($agent['undeposited_amount']);
    $agent['total_target_days'] = intval($agent['total_target_days']);
    $agent['total_target_amount'] = floatval($agent['total_target_amount']);
    $agent['photo'] = $agent['photo'] ? (BASE_URL . '/assets/uploads/' . $agent['photo']) : null;
}

jsonResponse([
    'success' => true,
    'data' => $agents
]);
