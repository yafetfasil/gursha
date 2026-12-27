-- Run once on an existing database (as root), before grants.sql.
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