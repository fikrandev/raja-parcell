<?php
/**
 * Account - Update Photo API
 * POST /api/account/update-photo.php (multipart/form-data)
 * Fields: photo (file)
 * Auth: Any authenticated user
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../upload.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = getAuthUser();

if (!isset($_FILES['photo']) || $_FILES['photo']['error'] !== UPLOAD_ERR_OK) {
    jsonResponse(['success' => false, 'message' => 'File foto diperlukan'], 400);
}

$photoPath = handleUpload('photo', 'profiles');
if (!$photoPath) {
    jsonResponse(['success' => false, 'message' => 'Gagal mengupload foto'], 500);
}

$db = getDB();

// Delete old photo
$stmt = $db->prepare("SELECT photo FROM users WHERE id = ?");
$stmt->execute([$user['id']]);
$oldPhoto = $stmt->fetchColumn();
if ($oldPhoto) {
    deleteUpload($oldPhoto);
}

// Update
$stmt = $db->prepare("UPDATE users SET photo = ? WHERE id = ?");
$stmt->execute([$photoPath, $user['id']]);

jsonResponse([
    'success' => true,
    'message' => 'Foto profil berhasil diperbarui',
    'data' => ['photo' => BASE_URL . '/assets/uploads/' . $photoPath]
]);
