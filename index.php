<?php
/**
 * Raja Parcel - Root Entry Point
 * Automatically runs idempotent DB migrations & clears stale server cache on new release,
 * then renders the landing page with instant client cache-version sync.
 */

require_once __DIR__ . '/api/auto-migrate.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');

$sync = rp_run_auto_migrate(false);
$releaseVersion = $sync['version'] ?? (defined('APP_LATEST_RELEASE_VERSION') ? APP_LATEST_RELEASE_VERSION : (defined('APP_RELEASE_VERSION') ? APP_RELEASE_VERSION : '20261216-v15'));

$htmlPath = __DIR__ . '/index.html';
$html = is_file($htmlPath) ? file_get_contents($htmlPath) : '';

if ($html === '' || $html === false) {
    echo '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Raja Parcel</title></head><body><h1>Raja Parcel</h1></body></html>';
    exit;
}

$versionScript = '<script>window.__RP_RELEASE_VERSION__=' . json_encode($releaseVersion) . ';</script>';
if (stripos($html, '</head>') !== false) {
    $html = preg_replace('/<\/head>/i', $versionScript . "\n</head>", $html, 1);
} else {
    $html = $versionScript . $html;
}

echo $html;
