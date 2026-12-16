<?php
/**
 * Upload Helper
 * Raja Parcel - Image Upload & Compression
 */

require_once __DIR__ . '/../config/app.php';

/**
 * Compress and save image to max 500KB
 */
function compressImage($sourcePath, $destinationPath, $maxSize = null) {
    if ($maxSize === null) $maxSize = MAX_IMAGE_SIZE;
    
    $info = getimagesize($sourcePath);
    if (!$info) return false;

    $mime = $info['mime'];
    
    switch ($mime) {
        case 'image/jpeg':
        case 'image/jpg':
            $image = imagecreatefromjpeg($sourcePath);
            break;
        case 'image/png':
            $image = imagecreatefrompng($sourcePath);
            break;
        case 'image/webp':
            $image = imagecreatefromwebp($sourcePath);
            break;
        default:
            return false;
    }

    if (!$image) return false;

    // Get dimensions
    $width = imagesx($image);
    $height = imagesy($image);

    // Resize if image is very large (max 1200px width)
    $maxWidth = 1200;
    if ($width > $maxWidth) {
        $ratio = $maxWidth / $width;
        $newWidth = $maxWidth;
        $newHeight = intval($height * $ratio);
        $resized = imagecreatetruecolor($newWidth, $newHeight);
        
        // Preserve transparency for PNG
        if ($mime === 'image/png') {
            imagealphablending($resized, false);
            imagesavealpha($resized, true);
        }
        
        imagecopyresampled($resized, $image, 0, 0, 0, 0, $newWidth, $newHeight, $width, $height);
        imagedestroy($image);
        $image = $resized;
    }

    // Try different quality levels to get under maxSize
    $quality = 90;
    do {
        ob_start();
        imagejpeg($image, null, $quality);
        $data = ob_get_clean();
        $quality -= 10;
    } while (strlen($data) > $maxSize && $quality > 10);

    imagedestroy($image);

    // Save file
    file_put_contents($destinationPath, $data);
    return true;
}

/**
 * Handle file upload
 * @param string $fieldName - Form field name
 * @param string $subDir - Subdirectory in uploads folder
 * @return string|false - Filename on success, false on failure
 */
function handleUpload($fieldName, $subDir = 'general') {
    if (!isset($_FILES[$fieldName]) || $_FILES[$fieldName]['error'] !== UPLOAD_ERR_OK) {
        return false;
    }

    $file = $_FILES[$fieldName];
    $mimeType = mime_content_type($file['tmp_name']);

    // Validate file type
    if (!in_array($mimeType, ALLOWED_IMAGE_TYPES)) {
        jsonResponse(['success' => false, 'message' => 'Tipe file tidak diizinkan. Gunakan JPG, PNG, atau WebP'], 400);
    }

    // Create upload directory
    $uploadDir = UPLOAD_DIR . $subDir . '/';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0755, true);
    }

    // Generate unique filename
    $extension = 'jpg'; // Always save as jpg after compression
    $filename = $subDir . '_' . time() . '_' . bin2hex(random_bytes(4)) . '.' . $extension;
    $destinationPath = $uploadDir . $filename;

    // Compress and save
    if (!compressImage($file['tmp_name'], $destinationPath)) {
        return false;
    }

    return $subDir . '/' . $filename;
}

/**
 * Delete uploaded file
 */
function deleteUpload($filePath) {
    $fullPath = UPLOAD_DIR . $filePath;
    if (file_exists($fullPath)) {
        unlink($fullPath);
    }
}
