<?php
/**
 * Application Configuration
 * Raja Parcel - App Settings
 */

if (!function_exists('rp_normalize_base_url')) {
    function rp_normalize_base_url($baseUrl) {
        $normalized = trim((string) $baseUrl);
        if ($normalized === '' || $normalized === '/') {
            return '';
        }
        $normalized = '/' . trim($normalized, '/');
        return $normalized === '/' ? '' : $normalized;
    }
}

if (!function_exists('rp_detect_base_url')) {
    function rp_detect_base_url() {
        $appRoot = realpath(__DIR__ . '/..');
        $docRoot = isset($_SERVER['DOCUMENT_ROOT']) ? realpath($_SERVER['DOCUMENT_ROOT']) : false;

        if ($appRoot && $docRoot) {
            $appRootNorm = str_replace('\\', '/', $appRoot);
            $docRootNorm = str_replace('\\', '/', $docRoot);
            if (strpos($appRootNorm, $docRootNorm) === 0) {
                $relative = trim(substr($appRootNorm, strlen($docRootNorm)), '/');
                return $relative !== '' ? '/' . $relative : '';
            }
        }

        $scriptName = isset($_SERVER['SCRIPT_NAME']) ? str_replace('\\', '/', $_SERVER['SCRIPT_NAME']) : '';
        if ($scriptName !== '') {
            if (preg_match('#^(.+?)/(api|owner|agen)(?:/|$)#', $scriptName, $matches)) {
                return rp_normalize_base_url($matches[1]);
            }
            return rp_normalize_base_url(dirname($scriptName));
        }

        return '';
    }
}

// Base URL auto-detect (or override with APP_BASE_URL env)
$configuredBaseUrl = getenv('APP_BASE_URL');
$baseUrl = $configuredBaseUrl !== false && trim($configuredBaseUrl) !== ''
    ? rp_normalize_base_url($configuredBaseUrl)
    : rp_detect_base_url();
define('BASE_URL', $baseUrl);
define('APP_NAME', 'Raja Parcel');
define('APP_RELEASE_VERSION', '20261216-v13');

// JWT Secret Key (use env JWT_SECRET in production)
$jwtSecret = getenv('JWT_SECRET');
if ($jwtSecret === false || trim($jwtSecret) === '') {
    $serverName = isset($_SERVER['SERVER_NAME']) ? $_SERVER['SERVER_NAME'] : 'localhost';
    $jwtSecret = hash('sha256', __DIR__ . '|' . $serverName . '|raja-parcel');
}
define('JWT_SECRET', $jwtSecret);
define('JWT_EXPIRY', 86400 * 7); // 7 days

// Upload settings
define('UPLOAD_DIR', __DIR__ . '/../assets/uploads/');
define('MAX_IMAGE_SIZE', 500 * 1024); // 500KB
define('ALLOWED_IMAGE_TYPES', ['image/jpeg', 'image/png', 'image/jpg', 'image/webp']);

// Timezone
date_default_timezone_set('Asia/Jakarta');
