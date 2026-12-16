<?php
/**
 * Auth - Login API
 * POST /api/auth/login.php
 * Body: { username, password }
 */

require_once __DIR__ . '/../middleware.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$input = getInput();
validateRequired($input, ['username', 'password']);

$db = getDB();

// Find user
$stmt = $db->prepare("SELECT * FROM users WHERE username = ? AND status = 'active'");
$stmt->execute([trim($input['username'])]);
$user = $stmt->fetch();

if (!$user || !password_verify($input['password'], $user['password'])) {
    jsonResponse(['success' => false, 'message' => 'Username atau password salah'], 401);
}

// Generate token
$token = generateJWT([
    'id' => $user['id'],
    'username' => $user['username'],
    'name' => $user['name'],
    'role' => $user['role']
]);

// Build photo URL
$photoUrl = $user['photo'] ? (BASE_URL . '/assets/uploads/' . $user['photo']) : null;

jsonResponse([
    'success' => true,
    'message' => 'Login berhasil',
    'data' => [
        'token' => $token,
        'user' => [
            'id' => $user['id'],
            'name' => $user['name'],
            'username' => $user['username'],
            'phone' => $user['phone'],
            'region_name' => $user['region_name'] ?? null,
            'address' => $user['address'],
            'role' => $user['role'],
            'photo' => $photoUrl
        ]
    ]
]);
