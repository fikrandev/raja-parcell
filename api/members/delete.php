<?php
/**
 * Members - Delete API
 * POST /api/members/delete.php
 * Body: { id }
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
validateRequired($input, ['id']);

$memberId = intval($input['id']);
if ($memberId <= 0) {
    jsonResponse(['success' => false, 'message' => 'ID anggota tidak valid'], 400);
}

$db = getDB();
ensureAgentMemberSchema($db);

$stmt = $db->prepare("
    SELECT id, name, package_id
    FROM agent_members
    WHERE id = ? AND agent_id = ?
    LIMIT 1
");
$stmt->execute([$memberId, $user['id']]);
$member = $stmt->fetch();

if (!$member) {
    jsonResponse(['success' => false, 'message' => 'Anggota tidak ditemukan'], 404);
}

try {
    $db->beginTransaction();

    $stmt = $db->prepare("DELETE FROM agent_members WHERE id = ? AND agent_id = ?");
    $stmt->execute([$memberId, $user['id']]);

    if ($stmt->rowCount() === 0) {
        throw new RuntimeException('Anggota tidak ditemukan atau sudah dihapus');
    }

    // Sinkronkan tabel relasi paket agen agar tidak menyimpan package yang sudah tidak dipakai.
    $stmt = $db->prepare("
        DELETE ap
        FROM agent_packages ap
        LEFT JOIN agent_members am
            ON am.agent_id = ap.agent_id
           AND am.package_id = ap.package_id
        WHERE ap.agent_id = ?
          AND am.id IS NULL
    ");
    $stmt->execute([$user['id']]);

    $db->commit();

    jsonResponse([
        'success' => true,
        'message' => 'Anggota berhasil dihapus',
        'data' => [
            'id' => intval($member['id']),
            'name' => $member['name']
        ]
    ]);
} catch (Throwable $e) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }

    jsonResponse([
        'success' => false,
        'message' => 'Gagal menghapus anggota. Coba lagi.'
    ], 500);
}

