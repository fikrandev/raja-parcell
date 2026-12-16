<?php
/**
 * Auto-Migration & Server Cache Reset Engine
 * Idempotent: runs automatically once per APP_RELEASE_VERSION.
 */

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/app.php';
require_once __DIR__ . '/../config/release.php';
require_once __DIR__ . '/schema.php';
require_once __DIR__ . '/webpush.php';

function rp_ensure_upload_directories(): void {
    $dirs = [
        UPLOAD_DIR,
        UPLOAD_DIR . 'deposits/',
        UPLOAD_DIR . 'profiles/',
        UPLOAD_DIR . 'settings/',
        UPLOAD_DIR . 'general/',
    ];

    foreach ($dirs as $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
    }
}

function rp_clear_server_cache(): bool {
    clearstatcache(true);
    if (function_exists('opcache_reset')) {
        return (bool) @opcache_reset();
    }
    return false;
}

function rp_run_auto_migrate(bool $force = false): array {
    $targetVersion = defined('APP_LATEST_RELEASE_VERSION')
        ? APP_LATEST_RELEASE_VERSION
        : (defined('APP_RELEASE_VERSION') ? APP_RELEASE_VERSION : '20261216-v15');
    $result = [
        'version' => $targetVersion,
        'migrated' => false,
        'opcache_cleared' => false,
        'error' => ''
    ];

    try {
        $db = getDB();

        if (!$force) {
            try {
                $stmt = $db->prepare("SELECT setting_value FROM settings WHERE setting_key = 'app_schema_version' LIMIT 1");
                $stmt->execute();
                $currentVersion = (string) ($stmt->fetchColumn() ?: '');
                if ($currentVersion === $targetVersion) {
                    return $result;
                }
            } catch (Throwable $ignored) {
                // settings table may not exist yet; proceed with full migration
            }
        }

        // 1. Core tables (all idempotent, DDL outside transaction to avoid MySQL implicit commit issues)
        $db->exec("
            CREATE TABLE IF NOT EXISTS settings (
                id INT AUTO_INCREMENT PRIMARY KEY,
                setting_key VARCHAR(100) NOT NULL UNIQUE,
                setting_value TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB
        ");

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

        // 2. All extended schema helpers (idempotent)
        ensureProductPackageSchema($db);
        ensureAgentMemberSchema($db);
        ensureDepositSchema($db);
        ensureUserRegionSchema($db);
        ensureOperationalFinanceSchema($db);
        ensurePushSchema($db);

        // 3. Default settings (safe, never overwrites existing values)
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

        // 4. Default owner account if missing
        $stmtOwnerCheck = $db->prepare("SELECT id FROM users WHERE username = 'admin' LIMIT 1");
        $stmtOwnerCheck->execute();
        if (!$stmtOwnerCheck->fetchColumn()) {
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
        }

        // 5. Ensure VAPID push keys exist
        try {
            rp_get_vapid_keys($db);
        } catch (Throwable $ignored) {
        }

        // 6. Ensure upload directories exist
        rp_ensure_upload_directories();

        // 7. Save schema version marker
        $stmtVer = $db->prepare("
            INSERT INTO settings (setting_key, setting_value)
            VALUES ('app_schema_version', ?)
            ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)
        ");
        $stmtVer->execute([$targetVersion]);

        // 8. Clear server OPcache
        $result['opcache_cleared'] = rp_clear_server_cache();
        $result['migrated'] = true;
    } catch (Throwable $e) {
        $result['error'] = $e->getMessage();
    }

    return $result;
}
