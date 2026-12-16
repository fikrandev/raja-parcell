<?php
require_once __DIR__ . '/config/app.php';
require_once __DIR__ . '/config/database.php';

header('Content-Type: application/manifest+json; charset=utf-8');

$defaultIcon192 = BASE_URL . '/assets/icons/icon-192.png';
$defaultIcon512 = BASE_URL . '/assets/icons/icon-512.png';
$favicon = $defaultIcon192;

$role = isset($_GET['role']) ? strtolower(trim((string) $_GET['role'])) : '';
if (!in_array($role, ['owner', 'agen'], true)) {
    $role = '';
}

$rolePath = $role === '' ? '/' : '/' . $role . '/';
$startUrl = (BASE_URL . $rolePath) ?: '/';
$startUrl = preg_replace('#/+#', '/', $startUrl);
$scope = $startUrl;
$manifestId = (BASE_URL . '/pwa/' . ($role === '' ? 'main' : $role)) ?: '/pwa/main';
$manifestId = preg_replace('#/+#', '/', $manifestId);

if (!function_exists('rp_icon_mime_from_path')) {
    function rp_icon_mime_from_path($path) {
        $ext = strtolower((string) pathinfo((string) $path, PATHINFO_EXTENSION));
        if ($ext === 'png') return 'image/png';
        if ($ext === 'jpg' || $ext === 'jpeg') return 'image/jpeg';
        if ($ext === 'webp') return 'image/webp';
        if ($ext === 'ico') return 'image/x-icon';
        return 'image/png';
    }
}

try {
    $db = getDB();
    $stmt = $db->prepare("SELECT setting_value FROM settings WHERE setting_key = 'favicon' LIMIT 1");
    $stmt->execute();
    $faviconSetting = $stmt->fetchColumn();

    if ($faviconSetting) {
        $favicon = BASE_URL . '/assets/uploads/' . ltrim((string) $faviconSetting, '/');
    }
} catch (Throwable $e) {
    // Fallback to default icon when settings or database are unavailable.
}

$faviconType = rp_icon_mime_from_path($favicon);

$appName = 'Raja Parcel';
$shortName = 'Raja Parcel';
$description = 'Aplikasi Manajemen Parsel Terpercaya';
if ($role === 'owner') {
    $appName = 'Raja Parcel Owner';
    $shortName = 'RP Owner';
    $description = 'Panel owner Raja Parcel untuk manajemen parsel, agen, dan keuangan.';
} elseif ($role === 'agen') {
    $appName = 'Raja Parcel Agen';
    $shortName = 'RP Agen';
    $description = 'Panel agen Raja Parcel untuk setoran dan pengelolaan paket parsel.';
}

$manifest = [
    'id' => $manifestId,
    'name' => $appName,
    'short_name' => $shortName,
    'description' => $description,
    'start_url' => $startUrl,
    'scope' => $scope,
    'display' => 'standalone',
    'background_color' => '#FFFFFF',
    'theme_color' => '#DC2626',
    'orientation' => 'portrait',
    'icons' => [
        [
            'src' => $defaultIcon192,
            'sizes' => '192x192',
            'type' => 'image/png',
            'purpose' => 'any maskable'
        ],
        [
            'src' => $defaultIcon512,
            'sizes' => '512x512',
            'type' => 'image/png',
            'purpose' => 'any maskable'
        ],
        [
            'src' => $favicon,
            'sizes' => 'any',
            'type' => $faviconType,
            'purpose' => 'any maskable'
        ],
        [
            'src' => $favicon,
            'sizes' => 'any',
            'type' => $faviconType,
            'purpose' => 'any'
        ]
    ],
    'categories' => ['business', 'productivity'],
    'lang' => 'id'
];

echo json_encode($manifest, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
