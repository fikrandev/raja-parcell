<?php
/**
 * Members - Pay API
 * POST /api/members/pay.php
 * Body: { member_id, payment_date?, amount?, day_count?, description? }
 * Auth: Agen only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

function isValidDateYmd($date) {
    if (!is_string($date) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) return false;
    $d = DateTime::createFromFormat('Y-m-d', $date);
    return $d && $d->format('Y-m-d') === $date;
}

$user = getAuthUser();
if ($user['role'] !== 'agen') {
    jsonResponse(['success' => false, 'message' => 'Akses ditolak'], 403);
}

$input = getInput();
validateRequired($input, ['member_id']);

$memberId = intval($input['member_id']);
$paymentDate = isset($input['payment_date']) && trim($input['payment_date']) !== '' ? trim($input['payment_date']) : date('Y-m-d');
$amountInput = isset($input['amount']) ? floatval($input['amount']) : 0;
$dayCount = isset($input['day_count']) ? intval($input['day_count']) : 1;
$description = isset($input['description']) ? trim($input['description']) : '';

if ($memberId <= 0) {
    jsonResponse(['success' => false, 'message' => 'Anggota tidak valid'], 400);
}

if (!isValidDateYmd($paymentDate)) {
    jsonResponse(['success' => false, 'message' => 'Format tanggal pembayaran tidak valid'], 400);
}

if ($dayCount <= 0) {
    jsonResponse(['success' => false, 'message' => 'Jumlah hari minimal 1'], 400);
}

if ($dayCount > 365) {
    jsonResponse(['success' => false, 'message' => 'Jumlah hari maksimal 365 per input'], 400);
}

$db = getDB();
ensureAgentMemberSchema($db);

$stmt = $db->prepare("
    SELECT id, name, status, daily_amount, target_total, target_days
    FROM agent_members
    WHERE id = ? AND agent_id = ?
    LIMIT 1
");
$stmt->execute([$memberId, $user['id']]);
$member = $stmt->fetch();

if (!$member) {
    jsonResponse(['success' => false, 'message' => 'Anggota tidak ditemukan'], 404);
}

if ($member['status'] !== 'active') {
    jsonResponse(['success' => false, 'message' => 'Anggota tidak aktif. Aktifkan dulu untuk mencatat pembayaran'], 400);
}

$unitAmount = $amountInput > 0 ? $amountInput : floatval($member['daily_amount']);
if ($unitAmount <= 0) {
    jsonResponse(['success' => false, 'message' => 'Nominal pembayaran harus lebih dari 0'], 400);
}
$amount = $unitAmount * $dayCount;

$stmt = $db->prepare("
    INSERT INTO member_payments (member_id, agent_id, payment_date, day_count, amount, description)
    VALUES (?, ?, ?, ?, ?, ?)
");
$stmt->execute([
    $memberId,
    $user['id'],
    $paymentDate,
    $dayCount,
    $amount,
    $description
]);

$stmt = $db->prepare("
    SELECT
        COALESCE(SUM(day_count), 0) AS paid_days,
        COALESCE(SUM(amount), 0) AS total_paid,
        COALESCE(SUM(CASE WHEN deposit_id IS NULL THEN day_count ELSE 0 END), 0) AS undeposited_days,
        COALESCE(SUM(CASE WHEN deposit_id IS NULL THEN amount ELSE 0 END), 0) AS undeposited_amount
    FROM member_payments
    WHERE member_id = ?
");
$stmt->execute([$memberId]);
$recap = $stmt->fetch();

$targetTotal = floatval($member['target_total']);
$totalPaid = floatval($recap['total_paid']);
$undepositedDays = intval($recap['undeposited_days'] ?? 0);
$undepositedAmount = floatval($recap['undeposited_amount'] ?? 0);
$remaining = max(0, $targetTotal - $totalPaid);
$percentage = $targetTotal > 0 ? round(($totalPaid / $targetTotal) * 100, 1) : 0;

jsonResponse([
    'success' => true,
    'message' => 'Pembayaran harian berhasil disimpan',
    'data' => [
        'member_id' => $memberId,
        'member_name' => $member['name'],
        'payment_date' => $paymentDate,
        'unit_amount' => $unitAmount,
        'day_count' => $dayCount,
        'amount' => $amount,
        'is_accumulated' => false,
        'paid_days' => intval($recap['paid_days']),
        'total_paid' => $totalPaid,
        'undeposited_days' => $undepositedDays,
        'undeposited_amount' => $undepositedAmount,
        'remaining_amount' => $remaining,
        'percentage' => $percentage
    ]
]);
