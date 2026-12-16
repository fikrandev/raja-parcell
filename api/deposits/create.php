<?php
/**
 * Deposits - Create API
 * POST /api/deposits/create.php (multipart/form-data)
 * Fields: member_ids, member_day_counts?, deposit_date?, payment_method, description?, proof_photo (file)
 * Auth: Agen only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../upload.php';
require_once __DIR__ . '/../schema.php';
require_once __DIR__ . '/../webpush.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

function parseSelectedMemberIds($rawValue) {
    if (is_array($rawValue)) {
        return array_values(array_unique(array_filter(array_map('intval', $rawValue), fn($id) => $id > 0)));
    }

    $raw = trim((string) $rawValue);
    if ($raw === '') {
        return [];
    }

    $decoded = json_decode($raw, true);
    if (is_array($decoded)) {
        return array_values(array_unique(array_filter(array_map('intval', $decoded), fn($id) => $id > 0)));
    }

    return array_values(array_unique(array_filter(array_map('intval', explode(',', $raw)), fn($id) => $id > 0)));
}

function parseSelectedDayCounts($rawValue) {
    if (is_array($rawValue)) {
        $source = $rawValue;
    } else {
        $raw = trim((string) $rawValue);
        if ($raw === '') {
            return [];
        }
        $decoded = json_decode($raw, true);
        $source = is_array($decoded) ? $decoded : [];
    }

    $result = [];
    foreach ($source as $memberId => $dayCount) {
        $id = intval($memberId);
        $days = intval($dayCount);
        if ($id > 0 && $days > 0) {
            $result[$id] = $days;
        }
    }

    return $result;
}

$user = getAuthUser();
if ($user['role'] !== 'agen') {
    jsonResponse(['success' => false, 'message' => 'Akses ditolak'], 403);
}

$selectedMemberIds = parseSelectedMemberIds($_POST['member_ids'] ?? []);
$selectedDayCounts = parseSelectedDayCounts($_POST['member_day_counts'] ?? []);
$depositDate = isset($_POST['deposit_date']) ? trim($_POST['deposit_date']) : '';
$paymentMethod = isset($_POST['payment_method']) ? trim($_POST['payment_method']) : 'transfer';
$description = trim($_POST['description'] ?? '');

if (empty($selectedMemberIds)) {
    jsonResponse(['success' => false, 'message' => 'Pilih minimal 1 anggota yang ingin disetorkan'], 400);
}

if (!in_array($paymentMethod, ['tunai', 'transfer'], true)) {
    jsonResponse(['success' => false, 'message' => 'Metode setor tidak valid'], 400);
}

if ($depositDate !== '') {
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $depositDate)) {
        jsonResponse(['success' => false, 'message' => 'Format tanggal setor tidak valid'], 400);
    }
    $dt = DateTime::createFromFormat('Y-m-d', $depositDate);
    if (!$dt || $dt->format('Y-m-d') !== $depositDate) {
        jsonResponse(['success' => false, 'message' => 'Tanggal setor tidak valid'], 400);
    }
}

$hasProofFile = isset($_FILES['proof_photo']) && $_FILES['proof_photo']['error'] === UPLOAD_ERR_OK;
if ($paymentMethod === 'transfer' && !$hasProofFile) {
    jsonResponse(['success' => false, 'message' => 'Bukti transfer wajib diupload'], 400);
}

$photoPath = null;
if ($hasProofFile) {
    $photoPath = handleUpload('proof_photo', 'deposits');
    if (!$photoPath) {
        jsonResponse(['success' => false, 'message' => 'Gagal mengupload foto bukti'], 500);
    }
}

$db = getDB();
ensureAgentMemberSchema($db);
ensureDepositSchema($db);

$createdAt = ($depositDate !== '' ? $depositDate : date('Y-m-d')) . ' 00:00:00';
$selectedCount = count($selectedMemberIds);
$placeholders = implode(',', array_fill(0, $selectedCount, '?'));

try {
    $db->beginTransaction();

    $params = array_merge([$user['id'], $user['id']], $selectedMemberIds);
    $stmt = $db->prepare("
        SELECT
            mp.id,
            mp.member_id,
            mp.payment_date,
            mp.amount,
            mp.day_count,
            m.name AS member_name,
            m.package_id,
            pp.name AS package_name
        FROM member_payments mp
        JOIN agent_members m ON m.id = mp.member_id
        JOIN parcel_packages pp ON pp.id = m.package_id
        WHERE mp.agent_id = ?
          AND m.agent_id = ?
          AND mp.deposit_id IS NULL
          AND m.id IN ($placeholders)
        ORDER BY m.package_id ASC, m.name ASC, mp.payment_date ASC, mp.id ASC
    ");
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    if (!$rows) {
        throw new RuntimeException('Tidak ada pembayaran anggota yang siap disetorkan untuk pilihan tersebut');
    }

    $foundMemberIds = [];
    $rowsByMember = [];
    $groups = [];

    foreach ($rows as $row) {
        $memberId = intval($row['member_id']);
        $foundMemberIds[$memberId] = true;
        if (!isset($rowsByMember[$memberId])) {
            $rowsByMember[$memberId] = [];
        }
        $rowsByMember[$memberId][] = $row;
    }

    $missingMembers = array_values(array_diff($selectedMemberIds, array_keys($foundMemberIds)));
    if (!empty($missingMembers)) {
        throw new RuntimeException('Sebagian anggota yang dipilih belum punya pembayaran siap setor atau sedang menunggu verifikasi');
    }

    foreach ($selectedMemberIds as $memberId) {
        $memberRows = $rowsByMember[$memberId] ?? [];
        if (!$memberRows) {
            throw new RuntimeException('Anggota yang dipilih tidak memiliki pembayaran siap setor');
        }

        $availableDays = 0;
        foreach ($memberRows as $row) {
            $availableDays += intval($row['day_count']);
        }

        $targetDays = isset($selectedDayCounts[$memberId]) ? intval($selectedDayCounts[$memberId]) : $availableDays;
        if ($targetDays < 1) {
            throw new RuntimeException('Jumlah hari setor minimal 1 hari');
        }
        if ($targetDays > $availableDays) {
            $memberName = $memberRows[0]['member_name'] ?? 'anggota';
            throw new RuntimeException("Hari setor untuk {$memberName} melebihi total hari siap setor");
        }

        $pickedDays = 0;
        $pickedAmount = 0.0;
        $pickedIds = [];
        $memberName = $memberRows[0]['member_name'] ?? 'anggota';
        $packageId = intval($memberRows[0]['package_id']);
        $packageName = $memberRows[0]['package_name'] ?? '-';

        foreach ($memberRows as $row) {
            if ($pickedDays >= $targetDays) {
                break;
            }

            $rowDays = intval($row['day_count']);
            if ($pickedDays + $rowDays > $targetDays) {
                throw new RuntimeException("Hari setor untuk {$memberName} belum bisa pas {$targetDays} hari. Ubah dulu riwayat pembayaran anggota ini agar jumlah harinya sesuai.");
            }

            $pickedDays += $rowDays;
            $pickedAmount += floatval($row['amount']);
            $pickedIds[] = intval($row['id']);
        }

        if ($pickedDays !== $targetDays || empty($pickedIds)) {
            throw new RuntimeException("Hari setor untuk {$memberName} tidak valid, silakan periksa riwayat pembayaran.");
        }

        if (!isset($groups[$packageId])) {
            $groups[$packageId] = [
                'package_id' => $packageId,
                'package_name' => $packageName,
                'amount' => 0.0,
                'day_count' => 0,
                'payment_ids' => [],
                'member_ids' => [],
                'member_names' => []
            ];
        }

        $groups[$packageId]['amount'] += $pickedAmount;
        $groups[$packageId]['day_count'] += $pickedDays;
        $groups[$packageId]['payment_ids'] = array_merge($groups[$packageId]['payment_ids'], $pickedIds);
        $groups[$packageId]['member_ids'][$memberId] = true;
        $groups[$packageId]['member_names'][$memberId] = $memberName;
    }

    $insertStmt = $db->prepare("
        INSERT INTO deposits (agent_id, package_id, amount, payment_method, description, proof_photo, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
    ");

    $createdDepositIds = [];
    $grandTotal = 0.0;
    $grandDays = 0;

    foreach ($groups as $group) {
        $memberCount = count($group['member_names']);
        $groupAmount = round($group['amount'], 2);
        $groupDays = intval($group['day_count']);
        $memberNames = implode(', ', array_values($group['member_names']));
        $autoSummary = sprintf(
            'Setoran %d anggota / %d hari - %s',
            $memberCount,
            $groupDays,
            $memberNames
        );
        $finalDescription = $description !== '' ? ($autoSummary . ' | ' . $description) : $autoSummary;

        $insertStmt->execute([
            $user['id'],
            $group['package_id'],
            $groupAmount,
            $paymentMethod,
            $finalDescription,
            $photoPath,
            $createdAt
        ]);

        $depositId = intval($db->lastInsertId());
        $createdDepositIds[] = $depositId;
        $grandTotal += $groupAmount;
        $grandDays += $groupDays;

        $paymentIdPlaceholders = implode(',', array_fill(0, count($group['payment_ids']), '?'));
        $stmtUpdate = $db->prepare(sprintf(
            "UPDATE member_payments SET deposit_id = ? WHERE id IN (%s) AND agent_id = ? AND deposit_id IS NULL",
            $paymentIdPlaceholders
        ));
        $stmtUpdate->execute(array_merge([$depositId], $group['payment_ids'], [$user['id']]));
    }

    $db->commit();

    $depositCount = count($createdDepositIds);
    $memberCount = count($selectedMemberIds);
    $message = $depositCount > 1
        ? "Setoran berhasil dikirim untuk {$memberCount} anggota ({$depositCount} transaksi paket), menunggu verifikasi"
        : "Setoran berhasil dikirim untuk {$memberCount} anggota, menunggu verifikasi";

    // Kirim real Web Push ke semua perangkat Owner (muncul meski aplikasi ditutup)
    try {
        $agentName = trim((string) ($user['name'] ?? 'Agen'));
        $formattedTotal = 'Rp ' . number_format(round($grandTotal), 0, ',', '.');
        $methodLabel = $paymentMethod === 'tunai' ? 'Tunai' : 'Transfer';
        rp_send_push_to_role($db, 'owner', [
            'title' => 'Setoran Baru Masuk',
            'body' => "{$agentName} mengirim setoran {$methodLabel} {$formattedTotal} ({$memberCount} anggota / {$grandDays} hari). Ketuk untuk verifikasi.",
            'icon' => BASE_URL . '/assets/icons/icon-192.png',
            'badge' => BASE_URL . '/assets/icons/icon-192.png',
            'tag' => 'owner-deposit-' . ($createdDepositIds[0] ?? time()),
            'requireInteraction' => true,
            'url' => BASE_URL . '/owner/index.html#payments'
        ]);
    } catch (Throwable $ignored) {
    }

    jsonResponse([
        'success' => true,
        'message' => $message,
        'data' => [
            'deposit_count' => $depositCount,
            'member_count' => $memberCount,
            'total_amount' => round($grandTotal, 2),
            'total_days' => $grandDays
        ]
    ], 201);
} catch (Throwable $e) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }
    if ($photoPath) {
        deleteUpload($photoPath);
    }

    $message = $e instanceof RuntimeException
        ? $e->getMessage()
        : 'Gagal membuat setoran. Coba lagi.';

    jsonResponse(['success' => false, 'message' => $message], 400);
}
