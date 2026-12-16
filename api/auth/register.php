<?php
/**
 * Auth - Register API (Agen only)
 * POST /api/auth/register.php
 * Body: { name, phone, region_name, address, username, password }
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$input = getInput();
validateRequired($input, ['name', 'phone', 'region_name', 'address', 'username', 'password']);

// Validate password length
if (strlen($input['password']) < 6) {
    jsonResponse(['success' => false, 'message' => 'Password minimal 6 karakter'], 400);
}

$regionName = trim($input['region_name']);
if (strlen($regionName) < 2) {
    jsonResponse(['success' => false, 'message' => 'Nama wilayah minimal 2 karakter'], 400);
}

$db = getDB();
ensureUserRegionSchema($db);

// Check if username exists
$stmt = $db->prepare("SELECT id FROM users WHERE username = ?");
$stmt->execute([trim($input['username'])]);
if ($stmt->fetch()) {
    jsonResponse(['success' => false, 'message' => 'Username sudah digunakan'], 400);
}

try {
    // Create user
    $stmt = $db->prepare("INSERT INTO users (name, phone, region_name, address, username, password, role, status) VALUES (?, ?, ?, ?, ?, ?, 'agen', 'active')");
    $stmt->execute([
        trim($input['name']),
        trim($input['phone']),
        $regionName,
        trim($input['address']),
        trim($input['username']),
        password_hash($input['password'], PASSWORD_DEFAULT)
    ]);

    jsonResponse([
        'success' => true,
        'message' => 'Pendaftaran berhasil! Silakan login.'
    ], 201);

} catch (Exception $e) {
    jsonResponse(['success' => false, 'message' => 'Gagal mendaftar. Coba lagi.'], 500);
}
