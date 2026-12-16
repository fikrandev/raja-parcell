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
$hasResellerInput = array_key_exists('reseller_name', $input);
$resellerNameInput = $hasResellerInput ? trim((string) ($input['reseller_name'] ?? '')) : null;
$packageIdInput = array_key_exists('package_id', $input) ? intval($input['package_id']) : null;
$phone = isset($input['phone']) ? trim($input['phone']) : null;
$hasRegionInput = array_key_exists('region_name', $input);
$regionNameInput = $hasRegionInput ? trim((string) ($input['region_name'] ?? '')) : null;
$hasAddressInput = array_key_exists('address', $input);
$addressInput = $hasAddressInput ? trim((string) ($input['address'] ?? '')) : null;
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
    SELECT id, package_id, reseller_name, region_name, address, daily_amount, target_days, target_total
    FROM agent_members
    WHERE id = ? AND agent_id = ?
    LIMIT 1
");
$stmt->execute([$memberId, $user['id']]);
$member = $stmt->fetch();
if (!$member) {
    jsonResponse(['success' => false, 'message' => 'Anggota tidak ditemukan'], 404);
}

$oldPackageId = intval($member['package_id']);
$oldDailyAmount = floatval($member['daily_amount']);
$nextPackageId = $oldPackageId;
$nextDailyAmount = $oldDailyAmount;
$nextTargetDays = intval($member['target_days']);
$nextTargetTotal = floatval($member['target_total']);
$packageChanged = false;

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
    $packageChanged = true;
}

$conversionInfo = [
    'recalculated' => false,
    'old_paid_days' => 0,
    'new_paid_days' => 0,
    'total_paid' => 0.0,
    'remainder_amount' => 0.0,
    'old_daily_amount' => $oldDailyAmount,
    'new_daily_amount' => $nextDailyAmount
];

try {
    $db->beginTransaction();

    $nextResellerName = $hasResellerInput
        ? ($resellerNameInput !== '' ? $resellerNameInput : null)
        : ($member['reseller_name'] ?? null);
    $nextRegionName = $hasRegionInput
        ? ($regionNameInput !== '' ? $regionNameInput : null)
        : ($member['region_name'] ?? null);
    $nextAddress = $hasAddressInput
        ? ($addressInput !== '' ? $addressInput : null)
        : ($member['address'] ?? null);

    $stmt = $db->prepare("
        UPDATE agent_members
        SET package_id = ?, name = ?, reseller_name = ?, phone = ?, region_name = ?, address = ?, daily_amount = ?, target_days = ?, target_total = ?, status = ?
        WHERE id = ? AND agent_id = ?
    ");
    $stmt->execute([
        $nextPackageId,
        $name,
        $nextResellerName,
        $phone,
        $nextRegionName,
        $nextAddress,
        $nextDailyAmount,
        $nextTargetDays,
        $nextTargetTotal,
        $status,
        $memberId,
        $user['id']
    ]);

    // Konversi otomatis jumlah hari pembayaran jika paket berubah dan tarif harian berbeda
    if ($packageChanged && abs($nextDailyAmount - $oldDailyAmount) > 0.0001) {
        $stmtPayments = $db->prepare("
            SELECT id, day_count, amount
            FROM member_payments
            WHERE member_id = ? AND agent_id = ?
            ORDER BY payment_date ASC, id ASC
        ");
        $stmtPayments->execute([$memberId, $user['id']]);
        $payments = $stmtPayments->fetchAll();

        if (!empty($payments)) {
            $dailyCents = (int) round($nextDailyAmount * 100);
            $carryCents = 0;
            $oldPaidDays = 0;
            $newPaidDays = 0;
            $totalPaidCents = 0;

            $stmtUpdatePay = $db->prepare("
                UPDATE member_payments
                SET day_count = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND agent_id = ?
            ");

            foreach ($payments as $payment) {
                $oldDays = intval($payment['day_count']);
                $rowCents = (int) round(floatval($payment['amount']) * 100);
                $oldPaidDays += $oldDays;
                $totalPaidCents += $rowCents;

                $combinedCents = $carryCents + $rowCents;
                $recalcDays = $dailyCents > 0 ? intdiv($combinedCents, $dailyCents) : 0;
                $carryCents = $dailyCents > 0 ? ($combinedCents % $dailyCents) : 0;
                $newPaidDays += $recalcDays;

                if ($recalcDays !== $oldDays) {
                    $stmtUpdatePay->execute([$recalcDays, intval($payment['id']), $user['id']]);
                }
            }

            $conversionInfo = [
                'recalculated' => true,
                'old_paid_days' => $oldPaidDays,
                'new_paid_days' => $newPaidDays,
                'total_paid' => round($totalPaidCents / 100, 2),
                'remainder_amount' => round($carryCents / 100, 2),
                'old_daily_amount' => $oldDailyAmount,
                'new_daily_amount' => $nextDailyAmount
            ];
        }
    }

    $stmt = $db->prepare("
        INSERT INTO agent_packages (agent_id, package_id)
        VALUES (?, ?)
        ON DUPLICATE KEY UPDATE package_id = VALUES(package_id)
    ");
    $stmt->execute([$user['id'], $nextPackageId]);

    $db->commit();
} catch (Throwable $e) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }
    jsonResponse([
        'success' => false,
        'message' => 'Gagal memperbarui data anggota. Coba lagi.'
    ], 500);
}

$message = 'Data anggota berhasil diperbarui';
if ($conversionInfo['recalculated']) {
    $message .= sprintf(
        '. Jumlah hari otomatis berubah: %d -> %d hari',
        $conversionInfo['old_paid_days'],
        $conversionInfo['new_paid_days']
    );
}

jsonResponse([
    'success' => true,
    'message' => $message,
    'data' => [
        'conversion' => $conversionInfo
    ]
]);
