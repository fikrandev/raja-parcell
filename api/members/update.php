<?php
/**
 * Members - Update API
 * POST /api/members/update.php
 * Body: { id, name, package_id?, phone?, region_name?, address?, status? }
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
validateRequired($input, ['id', 'name']);

$memberId = intval($input['id']);
$name = trim($input['name']);
$packageIdInput = array_key_exists('package_id', $input) ? intval($input['package_id']) : null;
$phone = isset($input['phone']) ? trim($input['phone']) : null;
$regionName = isset($input['region_name']) ? trim($input['region_name']) : null;
$address = isset($input['address']) ? trim($input['address']) : null;
$status = isset($input['status']) ? trim($input['status']) : 'active';

if ($memberId <= 0) {
    jsonResponse(['success' => false, 'message' => 'ID anggota tidak valid'], 400);
}

if (strlen($name) < 2) {
    jsonResponse(['success' => false, 'message' => 'Nama anggota minimal 2 karakter'], 400);
}

if ($packageIdInput !== null && $packageIdInput <= 0) {
    jsonResponse(['success' => false, 'message' => 'Paket anggota tidak valid'], 400);
}

if (!in_array($status, ['active', 'inactive'], true)) {
    jsonResponse(['success' => false, 'message' => 'Status anggota tidak valid'], 400);
}

$db = getDB();
ensureProductPackageSchema($db);
ensureAgentMemberSchema($db);

$stmt = $db->prepare("
    SELECT id, package_id, daily_amount, target_days, target_total
    FROM agent_members
    WHERE id = ? AND agent_id = ?
    LIMIT 1
");
$stmt->execute([$memberId, $user['id']]);
$member = $stmt->fetch();
if (!$member) {
    jsonResponse(['success' => false, 'message' => 'Anggota tidak ditemukan'], 404);
}

$nextPackageId = intval($member['package_id']);
$nextDailyAmount = floatval($member['daily_amount']);
$nextTargetDays = intval($member['target_days']);
$nextTargetTotal = floatval($member['target_total']);

if ($packageIdInput !== null && $packageIdInput !== $nextPackageId) {
    $stmt = $db->prepare("
        SELECT id, daily_payment, total_days, price
        FROM parcel_packages
        WHERE id = ? AND status = 'active'
        LIMIT 1
    ");
    $stmt->execute([$packageIdInput]);
    $package = $stmt->fetch();

    if (!$package) {
        jsonResponse(['success' => false, 'message' => 'Paket tidak ditemukan atau tidak aktif'], 404);
    }

    $packageDaily = floatval($package['daily_payment']);
    $packageDays = intval($package['total_days']);
    $packagePrice = floatval($package['price']);

    $nextDailyAmount = $packageDaily > 0
        ? $packageDaily
        : (($packageDays > 0 && $packagePrice > 0) ? round($packagePrice / $packageDays, 2) : $packagePrice);
    $nextTargetDays = $packageDays > 0
        ? $packageDays
        : (($nextDailyAmount > 0 && $packagePrice > 0) ? intval(ceil($packagePrice / $nextDailyAmount)) : 0);
    $nextTargetTotal = $packagePrice > 0 ? $packagePrice : round($nextDailyAmount * $nextTargetDays, 2);

    if ($nextDailyAmount <= 0 || $nextTargetTotal <= 0) {
        jsonResponse([
            'success' => false,
            'message' => 'Paket belum memiliki nominal harian/total yang valid. Hubungi owner untuk perbarui paket.'
        ], 400);
    }

    $nextPackageId = intval($package['id']);
}

$stmt = $db->prepare("
    UPDATE agent_members
    SET package_id = ?, name = ?, phone = ?, region_name = ?, address = ?, daily_amount = ?, target_days = ?, target_total = ?, status = ?
    WHERE id = ? AND agent_id = ?
");
$stmt->execute([
    $nextPackageId,
    $name,
    $phone,
    $regionName,
    $address,
    $nextDailyAmount,
    $nextTargetDays,
    $nextTargetTotal,
    $status,
    $memberId,
    $user['id']
]);

$stmt = $db->prepare("
    INSERT INTO agent_packages (agent_id, package_id)
    VALUES (?, ?)
    ON DUPLICATE KEY UPDATE package_id = VALUES(package_id)
");
$stmt->execute([$user['id'], $nextPackageId]);

jsonResponse([
    'success' => true,
    'message' => 'Data anggota berhasil diperbarui'
]);
