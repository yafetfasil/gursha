CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NULL,
  role ENUM('customer','merchant','rider','admin') NOT NULL DEFAULT 'customer',
  status ENUM('pending','active','rejected','suspended') NOT NULL DEFAULT 'active',
  status_reason VARCHAR(255) NULL,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  temp_password_expires_at DATETIME NULL,
  session_epoch INT UNSIGNED NOT NULL DEFAULT 0,
  reviewed_by INT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  CONSTRAINT fk_users_reviewed_by FOREIGN KEY (reviewed_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  ip VARCHAR(45) NOT NULL,
  success BOOLEAN NOT NULL,
  attempted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_attempts_email (email, attempted_at),
  KEY idx_attempts_ip (ip, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS activity_log (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_id INT UNSIGNED NULL,
  actor_role VARCHAR(20) NULL,
  action VARCHAR(50) NOT NULL,
  target_type VARCHAR(30) NULL,
  target_id INT UNSIGNED NULL,
  details JSON NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_log_actor (actor_id, created_at),
  CONSTRAINT fk_log_actor FOREIGN KEY (actor_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS restaurants (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  owner_id INT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(500) NULL,
  cuisine VARCHAR(50) NOT NULL,
  image_path VARCHAR(255) NULL,
  hero_image_path VARCHAR(255) NULL,   -- wide photo for the home page slider and page header
  address VARCHAR(255) NOT NULL,
  lat DECIMAL(9,6) NOT NULL,
  lng DECIMAL(9,6) NOT NULL,
  phone VARCHAR(20) NULL,
  min_order_cents INT UNSIGNED NOT NULL DEFAULT 0,
  prep_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 20,
  status ENUM('pending','live','suspended') NOT NULL DEFAULT 'pending',
  is_paused BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_restaurants_owner (owner_id),
  KEY idx_restaurants_status (status),
  CONSTRAINT fk_restaurants_owner FOREIGN KEY (owner_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS opening_hours (
  restaurant_id INT UNSIGNED NOT NULL,
  weekday TINYINT UNSIGNED NOT NULL,
  opens_at TIME NOT NULL,
  closes_at TIME NOT NULL,
  PRIMARY KEY (restaurant_id, weekday, opens_at),
  CONSTRAINT fk_hours_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE,
  CONSTRAINT chk_hours_weekday CHECK (weekday BETWEEN 1 AND 7),
  CONSTRAINT chk_hours_order CHECK (closes_at > opens_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS menu_categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  restaurant_id INT UNSIGNED NOT NULL,
  name VARCHAR(60) NOT NULL,
  position SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  KEY idx_categories_restaurant (restaurant_id, position),
  CONSTRAINT fk_categories_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS menu_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  restaurant_id INT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(300) NULL,
  price_cents INT UNSIGNED NOT NULL,
  image_path VARCHAR(255) NULL,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  KEY idx_items_restaurant (restaurant_id),
  CONSTRAINT fk_items_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants (id),
  CONSTRAINT fk_items_category FOREIGN KEY (category_id) REFERENCES menu_categories (id),
  CONSTRAINT chk_items_price CHECK (price_cents > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS settings (
  name VARCHAR(50) PRIMARY KEY,
  value VARCHAR(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS geocode_cache (
  query_hash CHAR(64) PRIMARY KEY,
  query_text VARCHAR(255) NOT NULL,
  lat DECIMAL(9,6) NOT NULL,
  lng DECIMAL(9,6) NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  address_json JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ref_code CHAR(5) NOT NULL,
  customer_id INT UNSIGNED NOT NULL,
  restaurant_id INT UNSIGNED NOT NULL,
  rider_id INT UNSIGNED NULL,
  status ENUM('placed','preparing','ready','picked_up','delivered','rejected','cancelled') NOT NULL DEFAULT 'placed',
  address_line VARCHAR(120) NOT NULL,
  city VARCHAR(80) NOT NULL,
  postcode VARCHAR(10) NOT NULL,
  delivery_lat DECIMAL(9,6) NOT NULL,
  delivery_lng DECIMAL(9,6) NOT NULL,
  distance_m INT UNSIGNED NOT NULL,
  phone VARCHAR(20) NOT NULL,
  rider_notes VARCHAR(200) NULL,
  subtotal_cents INT UNSIGNED NOT NULL,
  delivery_fee_cents INT UNSIGNED NOT NULL,
  commission_rate DECIMAL(5,4) NOT NULL,
  commission_cents INT UNSIGNED NOT NULL,
  total_cents INT UNSIGNED NOT NULL,
  payment_status ENUM('unpaid','paid','refunded','partly_refunded') NOT NULL DEFAULT 'unpaid',
  reject_reason VARCHAR(255) NULL,
  cancel_reason VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_orders_ref (ref_code),
  KEY idx_orders_customer (customer_id, created_at),
  KEY idx_orders_restaurant (restaurant_id, status),
  KEY idx_orders_rider (rider_id, status),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES users (id),
  CONSTRAINT fk_orders_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants (id),
  CONSTRAINT fk_orders_rider FOREIGN KEY (rider_id) REFERENCES users (id),
  CONSTRAINT chk_orders_total CHECK (total_cents = subtotal_cents + delivery_fee_cents)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  menu_item_id INT UNSIGNED NOT NULL,
  name_snapshot VARCHAR(100) NOT NULL,
  unit_price_cents INT UNSIGNED NOT NULL,
  quantity TINYINT UNSIGNED NOT NULL,
  KEY idx_order_items_order (order_id),
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT fk_order_items_item FOREIGN KEY (menu_item_id) REFERENCES menu_items (id),
  CONSTRAINT chk_order_items_quantity CHECK (quantity BETWEEN 1 AND 20)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_status_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  status ENUM('placed','preparing','ready','picked_up','delivered','rejected','cancelled') NOT NULL,
  changed_by INT UNSIGNED NULL,
  changed_by_role VARCHAR(20) NOT NULL,
  note VARCHAR(255) NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_history_order (order_id, changed_at),
  CONSTRAINT fk_history_order FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT fk_history_user FOREIGN KEY (changed_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Double-entry: the rows of each money movement sum to zero. Platform rows have no account_id.
-- Weekly payouts (BR-80): one run per week; the cut-off is Monday 00:00 local time, stored in UTC.
CREATE TABLE IF NOT EXISTS payout_runs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  week_start DATE NOT NULL,
  cutoff_at DATETIME NOT NULL,
  accounts_paid SMALLINT UNSIGNED NOT NULL,
  total_cents INT UNSIGNED NOT NULL,
  created_by INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payout_runs_week (week_start),
  CONSTRAINT fk_payout_runs_user FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS ledger_entries (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NULL,
  account_type ENUM('customer','merchant','rider','platform','bank') NOT NULL,
  account_id INT UNSIGNED NULL,
  amount_cents INT NOT NULL,
  kind ENUM('payment_held','merchant_share','rider_fee','commission','refund','payout') NOT NULL,
  payout_run_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ledger_account (account_type, account_id),
  KEY idx_ledger_order (order_id),
  CONSTRAINT fk_ledger_order FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT fk_ledger_payout_run FOREIGN KEY (payout_run_id) REFERENCES payout_runs (id),
  CONSTRAINT fk_ledger_user FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One saved delivery address per customer (BR-62).
CREATE TABLE IF NOT EXISTS customer_addresses (
  user_id INT UNSIGNED PRIMARY KEY,
  label VARCHAR(255) NOT NULL,
  lat DECIMAL(9,6) NOT NULL,
  lng DECIMAL(9,6) NOT NULL,
  address_line VARCHAR(120) NOT NULL DEFAULT '',
  city VARCHAR(80) NOT NULL DEFAULT '',
  postcode VARCHAR(10) NOT NULL DEFAULT '',
  rider_notes VARCHAR(200) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_addresses_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS rider_profiles (
  user_id INT UNSIGNED PRIMARY KEY,
  vehicle ENUM('bicycle','scooter','car') NOT NULL,
  is_online TINYINT(1) NOT NULL DEFAULT 0,
  lat DECIMAL(9,6) NULL,
  lng DECIMAL(9,6) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_rider_profiles_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Problems reported after delivery (BR-81 to BR-86): one per order.
CREATE TABLE IF NOT EXISTS problem_reports (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  customer_id INT UNSIGNED NOT NULL,
  kind ENUM('missing','wrong','damaged','not_arrived') NOT NULL,
  description VARCHAR(1000) NOT NULL,
  affected_items JSON NULL,
  status ENUM('open','refunded','declined') NOT NULL DEFAULT 'open',
  refund_cents INT UNSIGNED NULL,
  paid_by ENUM('platform','merchant') NULL,
  decision_note VARCHAR(255) NULL,
  resolved_by INT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_problem_reports_order (order_id),
  KEY idx_problem_reports_status (status, created_at),
  CONSTRAINT fk_problem_order FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT fk_problem_customer FOREIGN KEY (customer_id) REFERENCES users (id),
  CONSTRAINT fk_problem_resolved_by FOREIGN KEY (resolved_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Photos attached to a report (files on the API server, outside the web root).
CREATE TABLE IF NOT EXISTS problem_photos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  report_id INT UNSIGNED NOT NULL,
  file_name CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_problem_photos_file (file_name),
  KEY idx_problem_photos_report (report_id),
  CONSTRAINT fk_problem_photos_report FOREIGN KEY (report_id) REFERENCES problem_reports (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One-time password reset links. Only the SHA-256 of the token is stored, so a copy of the
-- database can't be used to reset anyone's password. used_at is set when the link is used or replaced.
CREATE TABLE IF NOT EXISTS password_resets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_password_resets_token (token_hash),
  KEY idx_password_resets_user (user_id, used_at),
  CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Reset requests, for rate limiting only (kept one day). The email is stored as a hash.
CREATE TABLE IF NOT EXISTS password_reset_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email_hash CHAR(64) NOT NULL,
  ip VARCHAR(45) NOT NULL,
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_reset_requests_email (email_hash, requested_at),
  KEY idx_reset_requests_ip (ip, requested_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;