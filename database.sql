-- ============================================
-- RAJA PARCEL - Database Schema
-- ============================================

CREATE DATABASE IF NOT EXISTS raja_parsel CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE raja_parsel;

-- ============================================
-- Table: settings
-- ============================================
CREATE TABLE IF NOT EXISTS settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    setting_key VARCHAR(100) NOT NULL UNIQUE,
    setting_value TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Default settings
INSERT INTO settings (setting_key, setting_value) VALUES
('business_name', 'Raja Parcel'),
('address', 'Alamat Usaha'),
('logo', ''),
('favicon', ''),
('phone', ''),
('description', 'Aplikasi Manajemen Parsel');

-- ============================================
-- Table: users
-- ============================================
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
) ENGINE=InnoDB;

-- Default owner account (password: admin123)
INSERT INTO users (name, phone, address, username, password, role, status) VALUES
('Administrator', '08123456789', 'Alamat Admin', 'admin', '$2y$10$VQWas.EfI/8uGYh2Nyq64ekrnB6cHYPIgJKBXVmxwjUXEuYls/Luu', 'owner', 'active');

-- ============================================
-- Table: parcel_packages
-- ============================================
CREATE TABLE IF NOT EXISTS parcel_packages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    package_type ENUM('barang', 'uang') NOT NULL DEFAULT 'barang',
    daily_payment DECIMAL(15, 2) NOT NULL DEFAULT 0,
    total_days INT NOT NULL DEFAULT 0,
    safe_point INT NOT NULL DEFAULT 70,
    incomplete_cut_percent DECIMAL(5, 2) NOT NULL DEFAULT 0,
    cashback_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    price DECIMAL(15, 2) NOT NULL DEFAULT 0,
    description TEXT,
    status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_status (status)
) ENGINE=InnoDB;

-- ============================================
-- Table: reference_products (referensi seluruh produk)
-- ============================================
CREATE TABLE IF NOT EXISTS reference_products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE,
    hpp DECIMAL(15, 2) NOT NULL DEFAULT 0,
    status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_status (status)
) ENGINE=InnoDB;

-- ============================================
-- Table: agent_packages (pivot table)
-- ============================================
CREATE TABLE IF NOT EXISTS agent_packages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    agent_id INT NOT NULL,
    package_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (agent_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (package_id) REFERENCES parcel_packages(id) ON DELETE CASCADE,
    UNIQUE KEY unique_agent_package (agent_id, package_id)
) ENGINE=InnoDB;

-- ============================================
-- Table: agent_members (anggota milik agen)
-- ============================================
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
) ENGINE=InnoDB;

-- ============================================
-- Table: member_payments (setoran harian anggota)
-- ============================================
CREATE TABLE IF NOT EXISTS member_payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    member_id INT NOT NULL,
    agent_id INT NOT NULL,
    payment_date DATE NOT NULL,
    day_count INT NOT NULL DEFAULT 1,
    amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    description TEXT DEFAULT NULL,
    deposit_id INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_member_payment_date (member_id, payment_date),
    INDEX idx_agent_date (agent_id, payment_date),
    INDEX idx_member (member_id),
    INDEX idx_deposit (deposit_id),
    FOREIGN KEY (member_id) REFERENCES agent_members(id) ON DELETE CASCADE,
    FOREIGN KEY (agent_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================
-- Table: package_products (barang dalam paket)
-- ============================================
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
) ENGINE=InnoDB;

-- ============================================
-- Table: deposits (setoran agen)
-- ============================================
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
) ENGINE=InnoDB;

-- ============================================
-- Table: operational_expenses (pengeluaran operasional)
-- ============================================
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
) ENGINE=InnoDB;

-- ============================================
-- Table: push_subscriptions (Web Push PWA)
-- ============================================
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
) ENGINE=InnoDB;
