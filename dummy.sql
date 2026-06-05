-- Dummy database untuk panelrbx-next.
-- Login contoh:
--   admin / admin123
--   rainku / rainku
--   userdemo / user123
--
-- Catatan:
-- - Cookie Roblox di bawah hanya dummy, bukan cookie valid.
-- - Kalau fitur balance/cookie live dipanggil, cookie dummy bisa dianggap invalid.

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+00:00";

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('user','admin') NOT NULL DEFAULT 'user',
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  package VARCHAR(20) DEFAULT NULL,
  expires_at DATETIME DEFAULT NULL,
  last_login DATETIME DEFAULT NULL,
  last_ip VARCHAR(64) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS cookies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  panel_username VARCHAR(50) NOT NULL UNIQUE,
  roblox_username VARCHAR(80) DEFAULT NULL,
  roblox_user_id BIGINT DEFAULT NULL,
  display_name VARCHAR(120) DEFAULT NULL,
  cookie MEDIUMTEXT NOT NULL,
  balance INT NOT NULL DEFAULT 0,
  avatar TEXT DEFAULT NULL,
  is_premium TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  session_id VARCHAR(100) DEFAULT NULL,
  proxy_id INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cookies_proxy_id (proxy_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  panel_username VARCHAR(50) NOT NULL,
  roblox_username VARCHAR(80) DEFAULT NULL,
  gamepass_link TEXT NOT NULL,
  seller VARCHAR(100) DEFAULT NULL,
  price INT NOT NULL DEFAULT 0,
  status TINYINT(1) NOT NULL DEFAULT 0,
  message VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_orders_panel_created (panel_username, created_at),
  INDEX idx_orders_status (status)
);

CREATE TABLE IF NOT EXISTS order_queue (
  id INT AUTO_INCREMENT PRIMARY KEY,
  panel_username VARCHAR(50) NOT NULL,
  gamepass_id VARCHAR(50) NOT NULL,
  gamepass_link TEXT NOT NULL,
  gamepass_name VARCHAR(255) DEFAULT NULL,
  seller VARCHAR(100) DEFAULT NULL,
  price INT NOT NULL DEFAULT 0,
  note TEXT DEFAULT NULL,
  status ENUM('pending','success') NOT NULL DEFAULT 'pending',
  message VARCHAR(255) DEFAULT NULL,
  done_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_queue_status_created (status, created_at),
  INDEX idx_queue_panel_status (panel_username, status)
);

CREATE TABLE IF NOT EXISTS proxies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  label VARCHAR(120) DEFAULT NULL,
  proxy_host VARCHAR(150) NOT NULL,
  proxy_port INT NOT NULL,
  proxy_type ENUM('http','socks5') NOT NULL DEFAULT 'http',
  proxy_user VARCHAR(150) DEFAULT NULL,
  proxy_pass VARCHAR(150) DEFAULT NULL,
  proxy_country VARCHAR(80) DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_check_ok TINYINT(1) DEFAULT NULL,
  checked_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_proxy_active (is_active),
  INDEX idx_proxy_checked (checked_at)
);

CREATE TABLE IF NOT EXISTS settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  panel_username VARCHAR(50) NOT NULL UNIQUE,
  setting_key VARCHAR(100) DEFAULT NULL,
  setting_value TEXT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_settings (
  setting_key VARCHAR(100) PRIMARY KEY,
  setting_value TEXT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS package_orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL UNIQUE,
  panel_username VARCHAR(50) NOT NULL,
  package VARCHAR(20) NOT NULL,
  package_label VARCHAR(50) NOT NULL,
  days INT NOT NULL DEFAULT 0,
  amount INT NOT NULL DEFAULT 0,
  status ENUM('PENDING','PAID','EXPIRED','DENIED','CANCEL','FAILED') DEFAULT 'PENDING',
  midtrans_transaction_id VARCHAR(100) DEFAULT NULL,
  payment_type VARCHAR(50) DEFAULT NULL,
  snap_token VARCHAR(255) DEFAULT NULL,
  redirect_url TEXT DEFAULT NULL,
  raw_response MEDIUMTEXT DEFAULT NULL,
  paid_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_package_panel_created (panel_username, created_at),
  INDEX idx_package_status (status)
);

INSERT INTO users (username, password, role, is_active, package, expires_at, last_ip)
VALUES
  ('admin', '$2b$10$Y4TcAXvPVH2f6mrgc2WfxeHBqcDu0KWzw4SLgpiylB.r0J8QRiyl6', 'admin', 1, '30days', DATE_ADD(NOW(), INTERVAL 30 DAY), '127.0.0.1'),
  ('rainku', '$2b$10$eSd84AntzzkCHOoZrZcT5OzGKiCIyGDXaqi7WieJ.q24/g7TSFPu6', 'admin', 1, '30days', DATE_ADD(NOW(), INTERVAL 30 DAY), '127.0.0.1'),
  ('userdemo', '$2b$10$RoT6VR.1RjlYCbe.QyUafe5UxHNESsZpf.SksOd9xuNiC0NUxZ0/q', 'user', 1, '7days', DATE_ADD(NOW(), INTERVAL 7 DAY), '127.0.0.1'),
  ('expireduser', '$2b$10$RoT6VR.1RjlYCbe.QyUafe5UxHNESsZpf.SksOd9xuNiC0NUxZ0/q', 'user', 0, '1day', DATE_SUB(NOW(), INTERVAL 1 DAY), '127.0.0.1')
ON DUPLICATE KEY UPDATE
  password=VALUES(password),
  role=VALUES(role),
  is_active=VALUES(is_active),
  package=VALUES(package),
  expires_at=VALUES(expires_at);

INSERT INTO cookies
  (panel_username, roblox_username, roblox_user_id, display_name, cookie, balance, avatar, is_premium, is_active, session_id, proxy_id)
VALUES
  ('admin', 'AdminStock', 100000001, 'Admin Stock', '_|WARNING:-DO-NOT-SHARE-THIS.|_DUMMY_ADMIN_COOKIE', 1250, '', 1, 1, 'dummy', NULL),
  ('rainku', 'Jennie', 100000002, 'Jennie', '_|WARNING:-DO-NOT-SHARE-THIS.|_DUMMY_RAINKU_COOKIE', 300, '', 0, 1, 'dummy', NULL),
  ('userdemo', 'DemoStock', 100000003, 'Demo Stock', '_|WARNING:-DO-NOT-SHARE-THIS.|_DUMMY_USER_COOKIE', 500, '', 0, 1, 'dummy', NULL)
ON DUPLICATE KEY UPDATE
  roblox_username=VALUES(roblox_username),
  roblox_user_id=VALUES(roblox_user_id),
  display_name=VALUES(display_name),
  cookie=VALUES(cookie),
  balance=VALUES(balance),
  avatar=VALUES(avatar),
  is_premium=VALUES(is_premium),
  is_active=VALUES(is_active),
  session_id=VALUES(session_id),
  proxy_id=VALUES(proxy_id);

INSERT INTO orders (panel_username, roblox_username, gamepass_link, seller, price, status, message, created_at)
VALUES
  ('rainku', 'Jennie', 'https://www.roblox.com/game-pass/1745027551/demo-pass', 'drewlesta', 3, 0, 'AlreadyOwned', DATE_SUB(NOW(), INTERVAL 2 HOUR)),
  ('rainku', 'Jennie', 'https://www.roblox.com/game-pass/1868656360/butuh', 'urabe909', 100, 1, 'Purchased', DATE_SUB(NOW(), INTERVAL 1 HOUR)),
  ('userdemo', 'DemoStock', 'https://www.roblox.com/game-pass/1900000000/testing', 'sellerdemo', 25, 1, 'Purchased', DATE_SUB(NOW(), INTERVAL 30 MINUTE)),
  ('admin', 'AdminStock', 'https://www.roblox.com/game-pass/1900000001/admin-test', 'selleradmin', 50, 0, 'XSRF token invalid', DATE_SUB(NOW(), INTERVAL 10 MINUTE));

INSERT INTO order_queue
  (panel_username, gamepass_id, gamepass_link, gamepass_name, seller, price, note, status, message, done_at, created_at)
VALUES
  ('rainku', '1868656360', 'https://www.roblox.com/game-pass/1868656360/butuh', 'butuh', 'urabe909', 100, 'Dummy pending order', 'pending', NULL, NULL, DATE_SUB(NOW(), INTERVAL 20 MINUTE)),
  ('rainku', '1745027551', 'https://www.roblox.com/game-pass/1745027551/demo-pass', 'demo pass', 'drewlesta', 3, 'Dummy success order', 'success', 'Purchased', DATE_SUB(NOW(), INTERVAL 5 MINUTE), DATE_SUB(NOW(), INTERVAL 15 MINUTE)),
  ('userdemo', '1900000000', 'https://www.roblox.com/game-pass/1900000000/testing', 'testing', 'sellerdemo', 25, 'Queue user demo', 'pending', 'Menunggu proses', NULL, DATE_SUB(NOW(), INTERVAL 8 MINUTE));

INSERT INTO proxies
  (label, proxy_host, proxy_port, proxy_type, proxy_user, proxy_pass, proxy_country, is_active, last_check_ok, checked_at)
VALUES
  ('Dummy Local Proxy', '127.0.0.1', 8080, 'http', NULL, NULL, 'ID', 0, 0, DATE_SUB(NOW(), INTERVAL 1 DAY)),
  ('Dummy Webshare SG', '192.0.2.10', 3128, 'http', 'demo_user', 'demo_pass', 'SG', 1, 1, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
  ('Dummy Socks US', '192.0.2.20', 1080, 'socks5', NULL, NULL, 'US', 0, 0, NULL);

INSERT INTO app_settings (setting_key, setting_value)
VALUES
  ('webshare_api_key', '')
ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value);

INSERT INTO package_orders
  (order_id, panel_username, package, package_label, days, amount, status, midtrans_transaction_id, payment_type, snap_token, redirect_url, paid_at, created_at)
VALUES
  ('PKG-DUMMY-PAID-001', 'rainku', '7days', '7 Hari', 7, 25000, 'PAID', 'dummy-trx-paid-001', 'qris', 'dummy-token-paid', NULL, DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY)),
  ('PKG-DUMMY-PENDING-001', 'rainku', '30days', '1 Bulan', 30, 75000, 'PENDING', NULL, NULL, 'dummy-token-pending', 'https://app.sandbox.midtrans.com/snap/v2/vtweb/dummy-token-pending', NULL, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
  ('PKG-DUMMY-FAILED-001', 'userdemo', '1day', '1 Hari', 1, 5000, 'FAILED', 'dummy-trx-failed-001', 'bank_transfer', 'dummy-token-failed', NULL, NULL, DATE_SUB(NOW(), INTERVAL 2 DAY))
ON DUPLICATE KEY UPDATE
  status=VALUES(status),
  payment_type=VALUES(payment_type),
  redirect_url=VALUES(redirect_url),
  paid_at=VALUES(paid_at);
