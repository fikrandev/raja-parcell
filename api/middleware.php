<?php
/**
 * API Middleware
 * Raja Parcel - JWT Auth & CORS
 */

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/app.php';

// Response headers
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Vary: Origin');

// CORS: allow same-origin by default, optional extra origins via APP_ALLOWED_ORIGINS
$requestOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
$host = $_SERVER['HTTP_HOST'] ?? '';
$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$sameOrigin = $host !== '' ? ($scheme . '://' . $host) : '';

$allowedOriginsRaw = getenv('APP_ALLOWED_ORIGINS');
$allowedOrigins = [];
if ($allowedOriginsRaw !== false && trim($allowedOriginsRaw) !== '') {
    $allowedOrigins = array_filter(array_map('trim', explode(',', $allowedOriginsRaw)));
}

$allowOrigin = '';
if ($requestOrigin !== '') {
    if ($sameOrigin !== '' && $requestOrigin === $sameOrigin) {
        $allowOrigin = $requestOrigin;
    } elseif (!empty($allowedOrigins) && in_array($requestOrigin, $allowedOrigins, true)) {
        $allowOrigin = $requestOrigin;
    }
} elseif ($sameOrigin !== '') {
    $allowOrigin = $sameOrigin;
}

if ($allowOrigin !== '') {
    header('Access-Control-Allow-Origin: ' . $allowOrigin);
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

/**
 * Generate JWT Token
 */
function generateJWT($payload) {
    $header = json_encode(['typ' => 'JWT', 'alg' => 'HS256']);
    $payload['iat'] = time();
    $payload['exp'] = time() + JWT_EXPIRY;
    $payload = json_encode($payload);

    $base64Header = str_replace(['+', '/', '='], ['-', '_', ''], base64_encode($header));
    $base64Payload = str_replace(['+', '/', '='], ['-', '_', ''], base64_encode($payload));

    $signature = hash_hmac('sha256', $base64Header . '.' . $base64Payload, JWT_SECRET, true);
    $base64Signature = str_replace(['+', '/', '='], ['-', '_', ''], base64_encode($signature));

    return $base64Header . '.' . $base64Payload . '.' . $base64Signature;
}

/**
 * Verify JWT Token
 */
function verifyJWT($token) {
    $parts = explode('.', $token);
    if (count($parts) !== 3) return false;

    list($base64Header, $base64Payload, $base64Signature) = $parts;

    $signature = hash_hmac('sha256', $base64Header . '.' . $base64Payload, JWT_SECRET, true);
    $expectedSignature = str_replace(['+', '/', '='], ['-', '_', ''], base64_encode($signature));

    if (!hash_equals($expectedSignature, $base64Signature)) return false;

    $payload = json_decode(base64_decode(str_replace(['-', '_'], ['+', '/'], $base64Payload)), true);

    if (!$payload || !isset($payload['exp']) || $payload['exp'] < time()) return false;

    return $payload;
}

/**
 * Get authenticated user from token
 */
function getAuthUser() {
    $headers = getallheaders();
    $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';

    if (empty($authHeader) || !preg_match('/Bearer\s+(.+)/', $authHeader, $matches)) {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Token tidak ditemukan']);
        exit;
    }

    $payload = verifyJWT($matches[1]);
    if (!$payload || empty($payload['id'])) {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Token tidak valid atau expired']);
        exit;
    }

    // Ensure account still exists and is active (handles deleted/deactivated accounts immediately)
    $db = getDB();
    $stmt = $db->prepare("SELECT id, username, name, role, status FROM users WHERE id = ? LIMIT 1");
    $stmt->execute([intval($payload['id'])]);
    $dbUser = $stmt->fetch();

    if (!$dbUser || $dbUser['status'] !== 'active') {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Akun tidak ditemukan atau sudah dinonaktifkan']);
        exit;
    }

    $payload['id'] = intval($dbUser['id']);
    $payload['username'] = $dbUser['username'];
    $payload['name'] = $dbUser['name'];
    $payload['role'] = $dbUser['role'];

    return $payload;
}

/**
 * Require specific role
 */
function requireRole($role) {
    $user = getAuthUser();
    if ($user['role'] !== $role) {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Akses ditolak']);
        exit;
    }
    return $user;
}

/**
 * Get JSON input
 */
function getInput() {
    $input = json_decode(file_get_contents('php://input'), true);
    return $input ?? [];
}

/**
 * Send JSON response
 */
function jsonResponse($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data);
    exit;
}

/**
 * Validate required fields
 */
function validateRequired($data, $fields) {
    $missing = [];
    foreach ($fields as $field) {
        if (!isset($data[$field]) || trim($data[$field]) === '') {
            $missing[] = $field;
        }
    }
    if (!empty($missing)) {
        jsonResponse([
            'success' => false,
            'message' => 'Field wajib diisi: ' . implode(', ', $missing)
        ], 400);
    }
}
