<?php
/**
 * Members - Create API
 * POST /api/members/create.php
 * Body: { name, phone, region_name, address, package_id, start_date? }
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
validateRequired($input, ['name', 'phone', 'package_id']);

$name = trim($input['name']);
$resellerName = isset($input['reseller_name']) ? trim((string) $input['reseller_name']) : '';
$resellerName = $resellerName !== '' ? $resellerName : null;
$packageId = intval($input['package_id']);
$phone = trim((string) ($input['phone'] ?? ''));
$regionName = isset($input['region_name']) && trim((string) $input['region_name']) !== ''
    ? trim((string) $input['region_name'])
    : null;
$address = isset($input['address']) && trim((string) $input['address']) !== ''
    ? trim((string) $input['address'])
    : null;
$startDate = isset($input['start_date']) && trim($input['start_date']) !== '' ? trim($input['start_date']) : date('Y-m-d');

if (strlen($name) < 2) {
    jsonResponse(['success' => false, 'message' => 'Nama anggota minimal 2 karakter'], 400);
}

if ($packageId <= 0) {
    jsonResponse(['success' => false, 'message' => 'Paket anggota tidak valid'], 400);
}

if (!isValidDateYmd($startDate)) {
    jsonResponse(['success' => false, 'message' => 'Format tanggal mulai tidak valid'], 400);
}

$db = getDB();
ensureProductPackageSchema($db);
ensureAgentMemberSchema($db);

$stmt = $db->prepare("
    SELECT
        pp.id,
        pp.daily_payment,
        pp.total_days,
        pp.price
    FROM parcel_packages pp
    WHERE pp.id = ? AND pp.status = 'active'
    LIMIT 1
");
$stmt->execute([$packageId]);
$package = $stmt->fetch();

if (!$package) {
    jsonResponse(['success' => false, 'message' => 'Paket tidak ditemukan atau tidak aktif'], 404);
}

$packageDaily = floatval($package['daily_payment']);
$packageDays = intval($package['total_days']);
$packagePrice = floatval($package['price']);

$dailyAmount = $packageDaily > 0
    ? $packageDaily
    : (($packageDays > 0 && $packagePrice > 0) ? round($packagePrice / $packageDays, 2) : $packagePrice);
$targetDays = $packageDays > 0
    ? $packageDays
    : (($dailyAmount > 0 && $packagePrice > 0) ? intval(ceil($packagePrice / $dailyAmount)) : 0);
$targetTotal = $packagePrice > 0 ? $packagePrice : round($dailyAmount * $targetDays, 2);

if ($dailyAmount <= 0 || $targetTotal <= 0) {
    jsonResponse([
        'success' => false,
        'message' => 'Paket belum memiliki nominal harian/total yang valid. Hubungi owner untuk perbarui paket.'
    ], 400);
}

$stmt = $db->prepare("
    INSERT INTO agent_members (
        agent_id, package_id, name, reseller_name, phone, region_name, address,
        daily_amount, target_days, target_total, start_date, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
");
$stmt->execute([
    $user['id'],
    $packageId,
    $name,
    $resellerName,
    $phone,
    $regionName,
    $address,
    $dailyAmount,
    $targetDays,
    $targetTotal,
    $startDate
]);

$stmt = $db->prepare("
    INSERT INTO agent_packages (agent_id, package_id)
    VALUES (?, ?)
    ON DUPLICATE KEY UPDATE package_id = VALUES(package_id)
");
$stmt->execute([$user['id'], $packageId]);

jsonResponse([
    'success' => true,
    'message' => 'Anggota berhasil ditambahkan',
    'data' => [
        'id' => $db->lastInsertId(),
        'name' => $name
    ]
], 201);
