-- ============================================================================
-- Community Connect - NGO Donation and Resource Management System
-- Complete MySQL Schema (Compatible with XAMPP MySQL / MariaDB)
-- ============================================================================
-- Foreign key dependency order:
-- 1. users
-- 2. donors (references users)
-- 3. resources
-- 4. inventory_movements (references resources)
-- 5. beneficiaries
-- 6. donations (references donors)
-- 7. distributions (references beneficiaries, resources)
-- 8. volunteers (references users)
-- 9. events
-- 10. event_registrations (references events, users)
-- 11. expenses
-- 12. messages
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `ngo_management` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `ngo_management`;

-- 1. Users Table (Authentication and user accounts)
CREATE TABLE IF NOT EXISTS `users` (
    `id` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(100) NOT NULL UNIQUE,
    `role` ENUM('ADMIN', 'STAFF', 'DONOR', 'VOLUNTEER') NOT NULL DEFAULT 'DONOR',
    `salt` VARCHAR(64) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `token` VARCHAR(128) NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Donors Table (Profile details of registered donors)
CREATE TABLE IF NOT EXISTS `donors` (
    `id` VARCHAR(50) NOT NULL,
    `user_id` VARCHAR(50) NULL,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `address` TEXT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'Active',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_donors_user_id` (`user_id`),
    CONSTRAINT `fk_donors_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Resources Table (Warehouse inventory and stock tracking)
CREATE TABLE IF NOT EXISTS `resources` (
    `id` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `category` VARCHAR(50) NOT NULL,
    `quantity` INT NOT NULL DEFAULT 0,
    `unit` VARCHAR(30) NOT NULL DEFAULT 'items',
    `minimum_stock` INT NOT NULL DEFAULT 0,
    `location` VARCHAR(100) NOT NULL DEFAULT 'Main Store',
    `condition_status` VARCHAR(50) NOT NULL DEFAULT 'Good',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Inventory Movements Table (Audit trail of stock in/out/adjustments)
CREATE TABLE IF NOT EXISTS `inventory_movements` (
    `id` VARCHAR(50) NOT NULL,
    `resource_id` VARCHAR(50) NOT NULL,
    `resource_name` VARCHAR(100) NOT NULL,
    `type` ENUM('Incoming', 'Outgoing', 'Adjustment') NOT NULL,
    `quantity` INT NOT NULL,
    `reference` VARCHAR(150) NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_inventory_resource_id` (`resource_id`),
    CONSTRAINT `fk_inventory_resource` FOREIGN KEY (`resource_id`) REFERENCES `resources` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Beneficiaries Table (Welfare recipients and households)
CREATE TABLE IF NOT EXISTS `beneficiaries` (
    `id` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `locality` VARCHAR(100) NULL,
    `category` VARCHAR(50) NULL,
    `household_size` INT NOT NULL DEFAULT 1,
    `notes` TEXT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'Active',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Donations Table (Monetary gifts and physical donations)
CREATE TABLE IF NOT EXISTS `donations` (
    `id` VARCHAR(50) NOT NULL,
    `donor_id` VARCHAR(50) NULL,
    `donor_name` VARCHAR(100) NOT NULL,
    `type` ENUM('Money', 'Physical') NOT NULL,
    `category` VARCHAR(50) NOT NULL,
    `item_name` VARCHAR(100) NULL,
    `quantity` INT NOT NULL DEFAULT 0,
    `unit` VARCHAR(30) NOT NULL DEFAULT 'items',
    `amount` DECIMAL(10, 2) NULL,
    `condition_status` VARCHAR(50) NULL DEFAULT 'Good',
    `collection_type` VARCHAR(50) NOT NULL DEFAULT 'Drop off',
    `preferred_date` VARCHAR(50) NULL,
    `description` TEXT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'Pending',
    `verification` VARCHAR(30) NOT NULL DEFAULT 'Pending',
    `receipt_no` VARCHAR(50) NOT NULL,
    `received_at` DATETIME NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_donations_donor_id` (`donor_id`),
    CONSTRAINT `fk_donations_donor` FOREIGN KEY (`donor_id`) REFERENCES `donors` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Distributions Table (Resources allocated and handed over to beneficiaries)
CREATE TABLE IF NOT EXISTS `distributions` (
    `id` VARCHAR(50) NOT NULL,
    `beneficiary_id` VARCHAR(50) NOT NULL,
    `beneficiary_name` VARCHAR(100) NOT NULL,
    `resource_id` VARCHAR(50) NOT NULL,
    `resource_name` VARCHAR(100) NOT NULL,
    `quantity` INT NOT NULL,
    `unit` VARCHAR(30) NOT NULL DEFAULT 'items',
    `distribution_date` DATE NOT NULL,
    `event_name` VARCHAR(100) NULL,
    `staff_name` VARCHAR(100) NOT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'Completed',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_dist_beneficiary` (`beneficiary_id`),
    INDEX `idx_dist_resource` (`resource_id`),
    CONSTRAINT `fk_dist_beneficiary` FOREIGN KEY (`beneficiary_id`) REFERENCES `beneficiaries` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_dist_resource` FOREIGN KEY (`resource_id`) REFERENCES `resources` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Volunteers Table (Volunteer profiles, skills, and availability)
CREATE TABLE IF NOT EXISTS `volunteers` (
    `id` VARCHAR(50) NOT NULL,
    `user_id` VARCHAR(50) NULL,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `skills` TEXT NULL,
    `availability` VARCHAR(100) NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'Pending',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_volunteers_user_id` (`user_id`),
    CONSTRAINT `fk_volunteers_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Community Events Table (Community drives, relief operations)
CREATE TABLE IF NOT EXISTS `events` (
    `id` VARCHAR(50) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `event_date` DATE NOT NULL,
    `location` VARCHAR(150) NOT NULL,
    `description` TEXT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'Active',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Event Registrations Table (Volunteers signed up for specific events)
CREATE TABLE IF NOT EXISTS `event_registrations` (
    `id` VARCHAR(50) NOT NULL,
    `event_id` VARCHAR(50) NOT NULL,
    `user_id` VARCHAR(50) NOT NULL,
    `user_name` VARCHAR(100) NOT NULL,
    `registered_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_reg_event` (`event_id`),
    INDEX `idx_reg_user` (`user_id`),
    CONSTRAINT `fk_reg_event` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_reg_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Expenses Table (NGO operating expenditures)
CREATE TABLE IF NOT EXISTS `expenses` (
    `id` VARCHAR(50) NOT NULL,
    `category` VARCHAR(100) NOT NULL,
    `amount` DECIMAL(10, 2) NOT NULL,
    `expense_date` DATE NOT NULL,
    `description` TEXT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Messages Table (Public contact messages and partner inquiries)
CREATE TABLE IF NOT EXISTS `messages` (
    `id` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(100) NOT NULL,
    `subject` VARCHAR(150) NULL,
    `message` TEXT NOT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'New',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
