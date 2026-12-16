<?php
/**
 * Settings - Update API
 * POST /api/settings/update.php (multipart/form-data)
 * Fields: business_name, address, phone, description, logo (file), favicon (file)
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../upload.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$db = getDB();

// Update text settings
$textFields = ['business_name', 'address', 'phone', 'description'];
foreach ($textFields as $field) {
    if (isset($_POST[$field])) {
        $stmt = $db->prepare("UPDATE settings SET setting_value = ? WHERE setting_key = ?");
        $stmt->execute([trim($_POST[$field]), $field]);
    }
}

// Handle logo upload
if (isset($_FILES['logo']) && $_FILES['logo']['error'] === UPLOAD_ERR_OK) {
    $logoPath = handleUpload('logo', 'settings');
    if ($logoPath) {
        $stmt = $db->prepare("UPDATE settings SET setting_value = ? WHERE setting_key = 'logo'");
        $stmt->execute([$logoPath]);
    }
}

// Handle favicon upload
if (isset($_FILES['favicon']) && $_FILES['favicon']['error'] === UPLOAD_ERR_OK) {
    $faviconPath = handleUpload('favicon', 'settings');
    if ($faviconPath) {
        $stmt = $db->prepare("UPDATE settings SET setting_value = ? WHERE setting_key = 'favicon'");
        $stmt->execute([$faviconPath]);
    }
}

jsonResponse([
    'success' => true,
    'message' => 'Pengaturan berhasil diperbarui'
]);
