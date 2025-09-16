-- Create database if not exists
CREATE DATABASE IF NOT EXISTS crm_platform;
USE crm_platform;

-- Users table for authentication
CREATE TABLE IF NOT EXISTS users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    google_id VARCHAR(255) UNIQUE,
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    picture VARCHAR(500),
    role ENUM('super_admin', 'marketing_manager') DEFAULT 'marketing_manager',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Customers table
CREATE TABLE IF NOT EXISTS customers (
    id INT PRIMARY KEY AUTO_INCREMENT,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20),
    name VARCHAR(255) NOT NULL,
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100),
    postal_code VARCHAR(20),
    total_spent DECIMAL(10,2) DEFAULT 0.00,
    total_orders INT DEFAULT 0,
    last_order_date TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_email (email),
    INDEX idx_total_spent (total_spent),
    INDEX idx_last_order_date (last_order_date)
);

-- Orders table
CREATE TABLE IF NOT EXISTS orders (
    id INT PRIMARY KEY AUTO_INCREMENT,
    customer_id INT NOT NULL,
    order_number VARCHAR(100) UNIQUE NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'INR',
    status ENUM('pending', 'completed', 'cancelled', 'refunded') DEFAULT 'pending',
    order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
    INDEX idx_customer_id (customer_id),
    INDEX idx_order_date (order_date),
    INDEX idx_amount (amount)
);

-- Campaigns table
CREATE TABLE IF NOT EXISTS campaigns (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    rules JSON NOT NULL,
    audience_size INT DEFAULT 0,
    status ENUM('draft', 'active', 'paused', 'completed') DEFAULT 'draft',
    created_by INT NOT NULL,
    scheduled_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_status (status),
    INDEX idx_created_by (created_by),
    INDEX idx_scheduled_at (scheduled_at)
);

-- Communication logs table
CREATE TABLE IF NOT EXISTS communication_logs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    campaign_id INT NOT NULL,
    customer_id INT NOT NULL,
    message_type ENUM('email', 'sms', 'push') DEFAULT 'email',
    subject VARCHAR(255),
    content TEXT NOT NULL,
    status ENUM('pending', 'sent', 'delivered', 'failed', 'bounced') DEFAULT 'pending',
    delivery_attempts INT DEFAULT 0,
    max_attempts INT DEFAULT 3,
    vendor_message_id VARCHAR(255),
    error_message TEXT,
    sent_at TIMESTAMP NULL,
    delivered_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
    INDEX idx_campaign_id (campaign_id),
    INDEX idx_customer_id (customer_id),
    INDEX idx_status (status),
    INDEX idx_sent_at (sent_at)
);

-- Campaign tags table
CREATE TABLE IF NOT EXISTS campaign_tags (
    id INT PRIMARY KEY AUTO_INCREMENT,
    campaign_id INT NOT NULL,
    tag VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
    UNIQUE KEY unique_campaign_tag (campaign_id, tag),
    INDEX idx_tag (tag)
);

-- Audit logs table
CREATE TABLE IF NOT EXISTS audit_logs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50) NOT NULL,
    resource_id INT,
    old_values JSON,
    new_values JSON,
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_user_id (user_id),
    INDEX idx_action (action),
    INDEX idx_resource_type (resource_type),
    INDEX idx_created_at (created_at)
);

-- Rate limiting table
CREATE TABLE IF NOT EXISTS rate_limits (
    id INT PRIMARY KEY AUTO_INCREMENT,
    identifier VARCHAR(255) NOT NULL,
    endpoint VARCHAR(255) NOT NULL,
    request_count INT DEFAULT 1,
    window_start TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_identifier_endpoint (identifier, endpoint),
    INDEX idx_window_start (window_start)
);

-- Insert sample data
INSERT INTO users (google_id, email, name, role) VALUES 
('google_123', 'admin@xeno.com', 'Super Admin', 'super_admin'),
('google_456', 'marketing@xeno.com', 'Marketing Manager', 'marketing_manager');

INSERT INTO customers (email, phone, name, address, city, state, country, total_spent, total_orders, last_order_date) VALUES
('john.doe@example.com', '+91-9876543210', 'John Doe', '123 Main St', 'Mumbai', 'Maharashtra', 'India', 25000.00, 5, '2024-01-15 10:30:00'),
('jane.smith@example.com', '+91-9876543211', 'Jane Smith', '456 Oak Ave', 'Delhi', 'Delhi', 'India', 15000.00, 3, '2024-01-10 14:20:00'),
('bob.wilson@example.com', '+91-9876543212', 'Bob Wilson', '789 Pine Rd', 'Bangalore', 'Karnataka', 'India', 5000.00, 1, '2023-12-20 09:15:00'),
('alice.brown@example.com', '+91-9876543213', 'Alice Brown', '321 Elm St', 'Chennai', 'Tamil Nadu', 'India', 35000.00, 8, '2024-01-20 16:45:00'),
('charlie.davis@example.com', '+91-9876543214', 'Charlie Davis', '654 Maple Dr', 'Pune', 'Maharashtra', 'India', 8000.00, 2, '2023-11-30 11:30:00');

INSERT INTO orders (customer_id, order_number, amount, status, order_date) VALUES
(1, 'ORD-001', 5000.00, 'completed', '2024-01-15 10:30:00'),
(1, 'ORD-002', 8000.00, 'completed', '2024-01-10 14:20:00'),
(1, 'ORD-003', 12000.00, 'completed', '2023-12-20 09:15:00'),
(2, 'ORD-004', 6000.00, 'completed', '2024-01-10 14:20:00'),
(2, 'ORD-005', 9000.00, 'completed', '2023-12-15 16:30:00'),
(3, 'ORD-006', 5000.00, 'completed', '2023-12-20 09:15:00'),
(4, 'ORD-007', 15000.00, 'completed', '2024-01-20 16:45:00'),
(4, 'ORD-008', 20000.00, 'completed', '2024-01-05 12:00:00'),
(5, 'ORD-009', 4000.00, 'completed', '2023-11-30 11:30:00'),
(5, 'ORD-010', 4000.00, 'completed', '2023-10-15 08:45:00');

