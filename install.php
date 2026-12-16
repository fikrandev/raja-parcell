<?php
/**
 * Raja Parcel - Install Script
 * Run this once to setup database and admin account
 * DELETE THIS FILE AFTER INSTALLATION!
 */

require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/app.php';

header('Content-Type: text/html; charset=utf-8');

echo "<html><head><title>Install Raja Parcel</title>";
echo '<meta name="viewport" content="width=device-width, initial-scale=1.0">';
echo '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">';
echo "<style>*{font-family:'Inter',sans-serif;box-sizing:border-box}body{background:#F3F4F6;padding:2rem;margin:0}";
echo ".card{background:white;border-radius:16px;padding:2rem;max-width:600px;margin:0 auto;box-shadow:0 4px 20px rgba(0,0,0,0.08)}";
echo "h1{color:#DC2626;margin-top:0}h2{color:#374151;font-size:1.1rem;margin-top:1.5rem}";
echo ".success{color:#16A34A;font-weight:600}.error{color:#DC2626;font-weight:600}";
echo ".info{background:#F3F4F6;padding:1rem;border-radius:8px;margin:1rem 0;font-size:0.9rem}";
echo "a{color:#DC2626;font-weight:600;text-decoration:none}</style></head><body>";
echo '<div class="card">';
echo "<h1>ðŸš€ Install Raja Parcel</h1>";

$db = getDB();
$errors = [];
$success = [];

// 1. Fix admin password
try {
    $hash = password_hash('admin123', PASSWORD_DEFAULT);
    $stmt = $db->prepare("UPDATE users SET password = ? WHERE username = 'admin'");
    $stmt->execute([$hash]);
    $success[] = "âœ… Password admin berhasil di-set (admin123)";
} catch (Exception $e) {
    $errors[] = "âŒ Gagal update password admin: " . $e->getMessage();
}

// 2. Create sample packages
try {
    $stmt = $db->query("SELECT COUNT(*) FROM parcel_packages");
    $count = $stmt->fetchColumn();
    if ($count == 0) {
        $packages = [
            ['Paket Bronze', 500000, 'Paket parsel dasar dengan koleksi standard'],
            ['Paket Silver', 1000000, 'Paket parsel menengah dengan koleksi premium'],
            ['Paket Gold', 2000000, 'Paket parsel premium dengan koleksi eksklusif']
        ];
        $stmt = $db->prepare("INSERT INTO parcel_packages (name, price, description) VALUES (?, ?, ?)");
        foreach ($packages as $pkg) {
            $stmt->execute($pkg);
        }
        $success[] = "âœ… 3 paket parsel contoh berhasil ditambahkan";
    } else {
        $success[] = "âœ… Paket parsel sudah ada ($count paket)";
    }
} catch (Exception $e) {
    $errors[] = "âŒ Gagal membuat paket contoh: " . $e->getMessage();
}

// 3. Create upload directories
$dirs = [
    UPLOAD_DIR . 'deposits/',
    UPLOAD_DIR . 'profiles/',
    UPLOAD_DIR . 'settings/',
    UPLOAD_DIR . 'general/'
];
foreach ($dirs as $dir) {
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
}
$success[] = "âœ… Direktori upload berhasil dibuat";

// Display results
echo "<h2>Hasil Instalasi:</h2>";
foreach ($success as $s) {
    echo "<p class='success'>$s</p>";
}
foreach ($errors as $e) {
    echo "<p class='error'>$e</p>";
}

echo '<div class="info">';
echo "<strong>ðŸ”‘ Akun Owner Default:</strong><br>";
echo "Username: <code>admin</code><br>";
echo "Password: <code>admin123</code><br><br>";
echo "<strong>âš ï¸ PENTING:</strong> Hapus file <code>install.php</code> setelah instalasi selesai!";
echo "</div>";

echo '<h2>Link Aplikasi:</h2>';
$basePath = BASE_URL === '' ? '' : BASE_URL;
echo '<p>ðŸ  <a href="' . $basePath . '/">Landing Page</a></p>';
echo '<p>ðŸ‘¤ <a href="' . $basePath . '/owner/login.html">Owner Login</a></p>';
echo '<p>ðŸ¤ <a href="' . $basePath . '/agen/register.html">Daftar Agen</a></p>';
echo '<p>ðŸ” <a href="' . $basePath . '/agen/login.html">Login Agen</a></p>';

echo "</div></body></html>";

