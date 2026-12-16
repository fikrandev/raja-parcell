<?php
/**
 * Agents - Reset Password API
 * POST /api/agents/reset-password.php
 * Body: { agent_id, new_password }
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$input = getInput();
validateRequired($input, ['agent_id', 'new_password']);

if (strlen($input['new_password']) < 6) {
    jsonResponse(['success' => false, 'message' => 'Password minimal 6 karakter'], 400);
}

$db = getDB();

$stmt = $db->prepare("UPDATE users SET password = ? WHERE id = ? AND role = 'agen'");
$stmt->execute([
    password_hash($input['new_password'], PASSWORD_DEFAULT),
    intval($input['agent_id'])
]);

if ($stmt->rowCount() === 0) {
    jsonResponse(['success' => false, 'message' => 'Agen tidak ditemukan'], 404);
}

jsonResponse([
    'success' => true,
    'message' => 'Password agen berhasil direset'
]);
