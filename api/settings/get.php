<?php
/**
 * Settings - Get API
 * GET /api/settings/get.php
 * Public (for app info) or Auth
 */

require_once __DIR__ . '/../middleware.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$db = getDB();

$stmt = $db->query("SELECT setting_key, setting_value FROM settings");
$rows = $stmt->fetchAll();

$settings = [];
foreach ($rows as $row) {
    $key = $row['setting_key'];
    if (strpos($key, 'vapid_') === 0 || $key === 'app_schema_version') {
        continue;
    }
    $value = $row['setting_value'];
    if (in_array($key, ['logo', 'favicon']) && $value) {
        $value = BASE_URL . '/assets/uploads/' . $value;
    }
    $settings[$key] = $value;
}

jsonResponse([
    'success' => true,
    'data' => $settings
]);
