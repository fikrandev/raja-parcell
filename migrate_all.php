<?php
/**
 * Migrasi Seluruh Tabel (Idempotent)
 * Jalankan via browser: /migrate_all.php
 *
 * Aman dijalankan berulang:
 * - CREATE TABLE IF NOT EXISTS
 * - ALTER hanya jika kolom/index belum ada
 * - Default data memakai INSERT IGNORE
 */

require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/app.php';
require_once __DIR__ . '/api/schema.php';

$message = '';
$isSuccess = false;
$logs = [];

function addLog(array &$logs, string $text): void
{
    $logs[] = $text;
}

function tableExists(PDO $db, string $table): bool
{
    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = ?
        LIMIT 1
    ");
    $stmt->execute([$table]);
    return (bool) $stmt->fetchColumn();
}

function createUploadDirectories(array &$logs): void
{
    $dirs = [
        UPLOAD_DIR,
        UPLOAD_DIR . 'deposits/',
        UPLOAD_DIR . 'profiles/',
        UPLOAD_DIR . 'settings/',
        UPLOAD_DIR . 'general/',
    ];

    foreach ($dirs as $dir) {
        if (!is_dir($dir)) {
            mkdir($dir, 0755, true);
            addLog($logs, 'Direktori dibuat: ' . str_replace('\\', '/', $dir));
        } else {
            addLog($logs, 'Direktori sudah ada: ' . str_replace('\\', '/', $dir));
        }
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['run_migration']) && $_POST['run_migration'] === 'yes') {
    try {
        $db = getDB();
        $db->beginTransaction();

        $wasUsersTableExist = tableExists($db, 'users');
        $wasSettingsTableExist = tableExists($db, 'settings');

        // 1) Tabel inti
        $db->exec("
            CREATE TABLE IF NOT EXISTS settings (
                id INT AUTO_INCREMENT PRIMARY KEY,
                setting_key VARCHAR(100) NOT NULL UNIQUE,
                setting_value TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB
        ");
        addLog($logs, $wasSettingsTableExist ? 'Tabel settings dilewati (sudah ada).' : 'Tabel settings dibuat.');

        $db->exec("
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                phone VARCHAR(20),
                address TEXT,
                region_name VARCHAR(150) DEFAULT NULL,
                username VARCHAR(100) NOT NULL UNIQUE,
                password VARCHAR(255) NOT NULL,
                role ENUM('owner', 'agen') NOT NULL DEFAULT 'agen',
                photo VARCHAR(255) DEFAULT NULL,
                status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX idx_role (role),
                INDEX idx_status (status),
                INDEX idx_username (username)
            ) ENGINE=InnoDB
        ");
        addLog($logs, $wasUsersTableExist ? 'Tabel users dilewati (sudah ada).' : 'Tabel users dibuat.');

        $db->exec("
            CREATE TABLE IF NOT EXISTS parcel_packages (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                daily_payment DECIMAL(15, 2) NOT NULL DEFAULT 0,
                total_days INT NOT NULL DEFAULT 0,
                safe_point INT NOT NULL DEFAULT 70,
                price DECIMAL(15, 2) NOT NULL DEFAULT 0,
                description TEXT,
                status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX idx_status (status)
            ) ENGINE=InnoDB
        ");
        addLog($logs, 'Tabel parcel_packages dicek.');

        $db->exec("
            CREATE TABLE IF NOT EXISTS agent_packages (
                id INT AUTO_INCREMENT PRIMARY KEY,
                agent_id INT NOT NULL,
                package_id INT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (agent_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (package_id) REFERENCES parcel_packages(id) ON DELETE CASCADE,
                UNIQUE KEY unique_agent_package (agent_id, package_id)
            ) ENGINE=InnoDB
        ");
        addLog($logs, 'Tabel agent_packages dicek.');

        // 2) Tabel tambahan dari schema helper (idempotent)
        ensureProductPackageSchema($db);
        addLog($logs, 'Schema produk & paket dicek.');

        ensureAgentMemberSchema($db);
        addLog($logs, 'Schema anggota & pembayaran dicek.');

        ensureDepositSchema($db);
        addLog($logs, 'Schema setoran dicek.');

        ensureUserRegionSchema($db);
        addLog($logs, 'Kolom wilayah user dicek.');

        ensureOperationalFinanceSchema($db);
        addLog($logs, 'Schema keuangan masuk/keluar dicek.');

        ensurePushSchema($db);
        addLog($logs, 'Schema push notification dicek.');

        // 3) Default data aman (tidak overwrite data lama)
        $stmtSetting = $db->prepare("INSERT IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)");
        $defaultSettings = [
            ['business_name', 'Raja Parcel'],
            ['address', 'Alamat Usaha'],
            ['logo', ''],
            ['favicon', ''],
            ['phone', ''],
            ['description', 'Aplikasi Manajemen Parsel'],
        ];
        foreach ($defaultSettings as $row) {
            $stmtSetting->execute($row);
        }
        addLog($logs, 'Default settings dicek (INSERT IGNORE).');

        $stmtOwnerCheck = $db->prepare("SELECT id FROM users WHERE username = 'admin' LIMIT 1");
        $stmtOwnerCheck->execute();
        $ownerId = $stmtOwnerCheck->fetchColumn();
        if (!$ownerId) {
            $stmtOwnerInsert = $db->prepare("
                INSERT INTO users (name, phone, address, username, password, role, status)
                VALUES (?, ?, ?, ?, ?, 'owner', 'active')
            ");
            $stmtOwnerInsert->execute([
                'Administrator',
                '08123456789',
                'Alamat Admin',
                'admin',
                password_hash('admin123', PASSWORD_DEFAULT),
            ]);
            addLog($logs, 'Akun owner default dibuat (admin/admin123).');
        } else {
            addLog($logs, 'Akun owner default dilewati (sudah ada).');
        }

        $db->commit();
        createUploadDirectories($logs);

        $isSuccess = true;
        $message = 'Migrasi semua tabel selesai. Tabel/kolom yang sudah ada otomatis dilewati.';
    } catch (Throwable $e) {
        try {
            if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
                $db->rollBack();
            }
        } catch (Throwable $ignored) {
        }

        $message = 'Migrasi gagal: ' . $e->getMessage();
    }
}
?>
<!doctype html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Migrate All</title>
    <style>
        body { font-family: Arial, sans-serif; background:#f8fafc; margin:0; padding:24px; color:#0f172a; }
        .card { max-width: 780px; margin:0 auto; background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:20px; }
        h1 { margin:0 0 10px; font-size:24px; }
        p { margin:8px 0; line-height:1.5; }
        .warn { margin:14px 0; padding:10px 12px; border:1px solid #fed7aa; background:#fff7ed; color:#9a3412; border-radius:10px; font-size:14px; }
        .ok, .err { margin:14px 0; padding:10px 12px; border-radius:10px; font-size:14px; word-break:break-word; }
        .ok { border:1px solid #bbf7d0; background:#ecfdf5; color:#166534; }
        .err { border:1px solid #fecaca; background:#fef2f2; color:#991b1b; }
        ul { margin:10px 0 0 18px; padding:0; }
        li { margin:4px 0; }
        button { border:none; background:#dc2626; color:#fff; font-weight:700; border-radius:10px; padding:10px 16px; cursor:pointer; }
        button:hover { background:#b91c1c; }
    </style>
</head>
<body>
    <div class="card">
        <h1>Migrate All</h1>
        <p>Jalankan migrasi seluruh tabel database secara aman (idempotent).</p>
        <div class="warn">
            Aman dijalankan berulang. Jika tabel/kolom/index sudah ada, sistem akan otomatis melewati tanpa error.
        </div>

        <?php if ($message !== ''): ?>
            <div class="<?php echo $isSuccess ? 'ok' : 'err'; ?>">
                <?php echo htmlspecialchars($message, ENT_QUOTES, 'UTF-8'); ?>
                <?php if (!empty($logs)): ?>
                    <ul>
                        <?php foreach ($logs as $log): ?>
                            <li><?php echo htmlspecialchars($log, ENT_QUOTES, 'UTF-8'); ?></li>
                        <?php endforeach; ?>
                    </ul>
                <?php endif; ?>
            </div>
        <?php endif; ?>

        <form method="post">
            <input type="hidden" name="run_migration" value="yes">
            <button type="submit">Jalankan Migrate All</button>
        </form>
    </div>
</body>
</html>

