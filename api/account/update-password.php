<?php
/**
 * Account - Update Password API
 * POST /api/account/update-password.php
 * Body: { old_password, new_password, confirm_password }
 * Auth: Any authenticated user
 */

require_once __DIR__ . '/../middleware.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = getAuthUser();
$input = getInput();
validateRequired($input, ['old_password', 'new_password', 'confirm_password']);

if ($input['new_password'] !== $input['confirm_password']) {
    jsonResponse(['success' => false, 'message' => 'Konfirmasi password tidak cocok'], 400);
}

if (strlen($input['new_password']) < 6) {
    jsonResponse(['success' => false, 'message' => 'Password baru minimal 6 karakter'], 400);
}

$db = getDB();

// Verify old password
$stmt = $db->prepare("SELECT password FROM users WHERE id = ?");
$stmt->execute([$user['id']]);
$current = $stmt->fetchColumn();

if (!password_verify($input['old_password'], $current)) {
    jsonResponse(['success' => false, 'message' => 'Password lama tidak benar'], 400);
}

// Update password
$stmt = $db->prepare("UPDATE users SET password = ? WHERE id = ?");
$stmt->execute([password_hash($input['new_password'], PASSWORD_DEFAULT), $user['id']]);

jsonResponse([
    'success' => true,
    'message' => 'Password berhasil diperbarui'
]);
