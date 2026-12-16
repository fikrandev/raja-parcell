<?php
/**
 * Members - Update Payment Day Count API
 * POST /api/members/update-payment.php
 * Body: { payment_id, day_count }
 * Auth: Agen only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = getAuthUser();
if ($user['role'] !== 'agen') {
    jsonResponse(['success' => false, 'message' => 'Akses ditolak'], 403);
}

$input = getInput();
validateRequired($input, ['payment_id', 'day_count']);

$paymentId = intval($input['payment_id']);
$newDayCount = intval($input['day_count']);

if ($paymentId <= 0) {
    jsonResponse(['success' => false, 'message' => 'ID pembayaran tidak valid'], 400);
}

if ($newDayCount <= 0) {
    jsonResponse(['success' => false, 'message' => 'Jumlah hari minimal 1'], 400);
}

if ($newDayCount > 365) {
    jsonResponse(['success' => false, 'message' => 'Jumlah hari maksimal 365 per input'], 400);
}

$db = getDB();
ensureAgentMemberSchema($db);
ensureDepositSchema($db);

$stmt = $db->prepare("
    SELECT
        mp.id,
        mp.member_id,
        mp.day_count,
        mp.amount,
        mp.deposit_id,
        m.name AS member_name,
        m.daily_amount,
        m.target_total
    FROM member_payments mp
    JOIN agent_members m ON m.id = mp.member_id
    WHERE mp.id = ? AND mp.agent_id = ?
    LIMIT 1
");
$stmt->execute([$paymentId, $user['id']]);
$payment = $stmt->fetch();

if (!$payment) {
    jsonResponse(['success' => false, 'message' => 'Data pembayaran tidak ditemukan'], 404);
}

if ($payment['deposit_id'] !== null) {
    jsonResponse([
        'success' => false,
        'message' => 'Pembayaran yang sudah masuk setoran tidak bisa diubah jumlah harinya'
    ], 400);
}

$oldDayCount = intval($payment['day_count']);
$oldAmount = floatval($payment['amount']);
$memberId = intval($payment['member_id']);

$unitAmount = $oldDayCount > 0 ? ($oldAmount / $oldDayCount) : floatval($payment['daily_amount']);
$unitAmount = round($unitAmount, 2);
if ($unitAmount <= 0) {
    jsonResponse(['success' => false, 'message' => 'Nominal per hari tidak valid'], 400);
}

$newAmount = round($unitAmount * $newDayCount, 2);

$stmt = $db->prepare("
    UPDATE member_payments
    SET day_count = ?, amount = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND agent_id = ? AND deposit_id IS NULL
");
$stmt->execute([$newDayCount, $newAmount, $paymentId, $user['id']]);

if ($stmt->rowCount() <= 0) {
    jsonResponse([
        'success' => false,
        'message' => 'Gagal memperbarui pembayaran. Coba muat ulang data.'
    ], 400);
}

$stmt = $db->prepare("
    SELECT
        COALESCE(SUM(day_count), 0) AS paid_days,
        COALESCE(SUM(amount), 0) AS total_paid,
        COALESCE(SUM(CASE WHEN deposit_id IS NULL THEN day_count ELSE 0 END), 0) AS undeposited_days,
        COALESCE(SUM(CASE WHEN deposit_id IS NULL THEN amount ELSE 0 END), 0) AS undeposited_amount
    FROM member_payments
    WHERE member_id = ? AND agent_id = ?
");
$stmt->execute([$memberId, $user['id']]);
$recap = $stmt->fetch();

$targetTotal = floatval($payment['target_total']);
$totalPaid = floatval($recap['total_paid']);
$remaining = max(0, $targetTotal - $totalPaid);
$percentage = $targetTotal > 0 ? round(($totalPaid / $targetTotal) * 100, 1) : 0;

jsonResponse([
    'success' => true,
    'message' => 'Jumlah hari pembayaran berhasil diperbarui',
    'data' => [
        'payment_id' => $paymentId,
        'member_id' => $memberId,
        'member_name' => $payment['member_name'],
        'old_day_count' => $oldDayCount,
        'new_day_count' => $newDayCount,
        'unit_amount' => $unitAmount,
        'old_amount' => $oldAmount,
        'new_amount' => $newAmount,
        'paid_days' => intval($recap['paid_days']),
        'total_paid' => $totalPaid,
        'undeposited_days' => intval($recap['undeposited_days']),
        'undeposited_amount' => floatval($recap['undeposited_amount']),
        'remaining_amount' => $remaining,
        'percentage' => $percentage
    ]
]);
