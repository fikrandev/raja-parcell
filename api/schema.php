<?php
/**
 * Schema Helper
 * Ensure extended tables/columns for product references and package details.
 */

function ensureProductPackageSchema($db) {
    // Add new columns to parcel_packages if missing.
    $columns = [
        'package_type' => "ALTER TABLE parcel_packages ADD COLUMN package_type ENUM('barang', 'uang') NOT NULL DEFAULT 'barang' AFTER name",
        'daily_payment' => "ALTER TABLE parcel_packages ADD COLUMN daily_payment DECIMAL(15,2) NOT NULL DEFAULT 0 AFTER package_type",
        'total_days' => "ALTER TABLE parcel_packages ADD COLUMN total_days INT NOT NULL DEFAULT 0 AFTER daily_payment",
        'safe_point' => "ALTER TABLE parcel_packages ADD COLUMN safe_point INT NOT NULL DEFAULT 70 AFTER total_days",
        'incomplete_cut_percent' => "ALTER TABLE parcel_packages ADD COLUMN incomplete_cut_percent DECIMAL(5,2) NOT NULL DEFAULT 0 AFTER safe_point",
        'cashback_amount' => "ALTER TABLE parcel_packages ADD COLUMN cashback_amount DECIMAL(15,2) NOT NULL DEFAULT 0 AFTER incomplete_cut_percent"
    ];

    $columnCheck = $db->prepare("
        SELECT 1
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'parcel_packages'
          AND COLUMN_NAME = ?
        LIMIT 1
    ");

    foreach ($columns as $columnName => $sql) {
        $columnCheck->execute([$columnName]);
        if (!$columnCheck->fetchColumn()) {
            $db->exec($sql);
        }
    }

    // Product reference table.
    $db->exec("
        CREATE TABLE IF NOT EXISTS reference_products (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL UNIQUE,
            hpp DECIMAL(15, 2) NOT NULL DEFAULT 0,
            status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_status (status)
        ) ENGINE=InnoDB
    ");

    $hppCheck = $db->prepare("
        SELECT 1
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'reference_products'
          AND COLUMN_NAME = 'hpp'
        LIMIT 1
    ");
    $hppCheck->execute();
    if (!$hppCheck->fetchColumn()) {
        $db->exec("ALTER TABLE reference_products ADD COLUMN hpp DECIMAL(15, 2) NOT NULL DEFAULT 0 AFTER name");
    }

    // Package -> product items table.
    $db->exec("
        CREATE TABLE IF NOT EXISTS package_products (
            id INT AUTO_INCREMENT PRIMARY KEY,
            package_id INT NOT NULL,
            product_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (package_id) REFERENCES parcel_packages(id) ON DELETE CASCADE,
            FOREIGN KEY (product_id) REFERENCES reference_products(id) ON DELETE CASCADE,
            UNIQUE KEY unique_package_product (package_id, product_id),
            INDEX idx_package_id (package_id),
            INDEX idx_product_id (product_id)
        ) ENGINE=InnoDB
    ");
}

function ensureAgentMemberSchema($db) {
    $db->exec("
        CREATE TABLE IF NOT EXISTS agent_members (
            id INT AUTO_INCREMENT PRIMARY KEY,
            agent_id INT NOT NULL,
            package_id INT NOT NULL,
            name VARCHAR(255) NOT NULL,
            reseller_name VARCHAR(150) DEFAULT NULL,
            phone VARCHAR(20) DEFAULT NULL,
            region_name VARCHAR(150) DEFAULT NULL,
            address TEXT DEFAULT NULL,
            daily_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
            target_days INT NOT NULL DEFAULT 0,
            target_total DECIMAL(15, 2) NOT NULL DEFAULT 0,
            start_date DATE NOT NULL,
            status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_agent_status (agent_id, status),
            INDEX idx_package (package_id),
            FOREIGN KEY (agent_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (package_id) REFERENCES parcel_packages(id) ON DELETE RESTRICT
        ) ENGINE=InnoDB
    ");

    $db->exec("
        CREATE TABLE IF NOT EXISTS member_payments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            member_id INT NOT NULL,
            agent_id INT NOT NULL,
            payment_date DATE NOT NULL,
            day_count INT NOT NULL DEFAULT 1,
            amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
            description TEXT DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_member_payment_date (member_id, payment_date),
            INDEX idx_agent_date (agent_id, payment_date),
            INDEX idx_member (member_id),
            FOREIGN KEY (member_id) REFERENCES agent_members(id) ON DELETE CASCADE,
            FOREIGN KEY (agent_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB
    ");

    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'member_payments'
          AND INDEX_NAME = 'unique_member_payment_date'
        LIMIT 1
    ");
    $stmt->execute();
    if ($stmt->fetchColumn()) {
        $db->exec("ALTER TABLE member_payments DROP INDEX unique_member_payment_date");
    }

    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'member_payments'
          AND INDEX_NAME = 'idx_member_payment_date'
        LIMIT 1
    ");
    $stmt->execute();
    if (!$stmt->fetchColumn()) {
        $db->exec("ALTER TABLE member_payments ADD INDEX idx_member_payment_date (member_id, payment_date)");
    }

    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'member_payments'
          AND COLUMN_NAME = 'day_count'
        LIMIT 1
    ");
    $stmt->execute();
    if (!$stmt->fetchColumn()) {
        $db->exec("ALTER TABLE member_payments ADD COLUMN day_count INT NOT NULL DEFAULT 1 AFTER payment_date");
    }

    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'member_payments'
          AND COLUMN_NAME = 'deposit_id'
        LIMIT 1
    ");
    $stmt->execute();
    if (!$stmt->fetchColumn()) {
        $db->exec("ALTER TABLE member_payments ADD COLUMN deposit_id INT DEFAULT NULL AFTER description");
    }

    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'member_payments'
          AND INDEX_NAME = 'idx_deposit'
        LIMIT 1
    ");
    $stmt->execute();
    if (!$stmt->fetchColumn()) {
        $db->exec("ALTER TABLE member_payments ADD INDEX idx_deposit (deposit_id)");
    }

    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'agent_members'
          AND COLUMN_NAME = 'region_name'
        LIMIT 1
    ");
    $stmt->execute();
    if (!$stmt->fetchColumn()) {
        $db->exec("ALTER TABLE agent_members ADD COLUMN region_name VARCHAR(150) DEFAULT NULL AFTER phone");
    }

    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'agent_members'
          AND COLUMN_NAME = 'reseller_name'
        LIMIT 1
    ");
    $stmt->execute();
    if (!$stmt->fetchColumn()) {
        $db->exec("ALTER TABLE agent_members ADD COLUMN reseller_name VARCHAR(150) DEFAULT NULL AFTER name");
    }
}

function ensureDepositSchema($db) {
    $db->exec("
        CREATE TABLE IF NOT EXISTS deposits (
            id INT AUTO_INCREMENT PRIMARY KEY,
            agent_id INT NOT NULL,
            package_id INT NOT NULL,
            amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
            payment_method ENUM('tunai', 'transfer') NOT NULL DEFAULT 'transfer',
            description TEXT,
            proof_photo VARCHAR(255) DEFAULT NULL,
            status ENUM('pending', 'verified', 'rejected') NOT NULL DEFAULT 'pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (agent_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (package_id) REFERENCES parcel_packages(id) ON DELETE CASCADE,
            INDEX idx_agent (agent_id),
            INDEX idx_status (status),
            INDEX idx_created (created_at)
        ) ENGINE=InnoDB
    ");

    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'deposits'
          AND COLUMN_NAME = 'payment_method'
        LIMIT 1
    ");
    $stmt->execute();
    if (!$stmt->fetchColumn()) {
        $db->exec("ALTER TABLE deposits ADD COLUMN payment_method ENUM('tunai', 'transfer') NOT NULL DEFAULT 'transfer' AFTER amount");
    }
}

function ensureUserRegionSchema($db) {
    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'users'
          AND COLUMN_NAME = 'region_name'
        LIMIT 1
    ");
    $stmt->execute();

    if (!$stmt->fetchColumn()) {
        $db->exec("ALTER TABLE users ADD COLUMN region_name VARCHAR(150) DEFAULT NULL AFTER address");
    }
}

function ensureOperationalFinanceSchema($db) {
    $db->exec("
        CREATE TABLE IF NOT EXISTS operational_expenses (
            id INT AUTO_INCREMENT PRIMARY KEY,
            description TEXT NOT NULL,
            amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
            transaction_type ENUM('in', 'out') NOT NULL DEFAULT 'out',
            expense_date DATE NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_date (expense_date),
            INDEX idx_transaction_type (transaction_type)
        ) ENGINE=InnoDB
    ");

    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'operational_expenses'
          AND COLUMN_NAME = 'transaction_type'
        LIMIT 1
    ");
    $stmt->execute();
    if (!$stmt->fetchColumn()) {
        $db->exec("ALTER TABLE operational_expenses ADD COLUMN transaction_type ENUM('in', 'out') NOT NULL DEFAULT 'out' AFTER amount");
    }

    $stmt = $db->prepare("
        SELECT 1
        FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'operational_expenses'
          AND INDEX_NAME = 'idx_transaction_type'
        LIMIT 1
    ");
    $stmt->execute();
    if (!$stmt->fetchColumn()) {
        $db->exec("ALTER TABLE operational_expenses ADD INDEX idx_transaction_type (transaction_type)");
    }
}

function ensurePushSchema($db) {
    $db->exec("
        CREATE TABLE IF NOT EXISTS push_subscriptions (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            role ENUM('owner', 'agen') NOT NULL,
            endpoint TEXT NOT NULL,
            endpoint_hash CHAR(64) NOT NULL UNIQUE,
            p256dh VARCHAR(255) NOT NULL,
            auth VARCHAR(255) NOT NULL,
            user_agent VARCHAR(255) DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_user_role (user_id, role),
            INDEX idx_role (role),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB
    ");
}
