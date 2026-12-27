-- Run once on an existing database (as root), before grants.sql.
-- Weekly payouts: the runs table, a "bank" account for money leaving the platform, and a link
-- from each payout ledger row to its run.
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

ALTER TABLE ledger_entries
  MODIFY account_type ENUM('customer','merchant','rider','platform','bank') NOT NULL,
  ADD COLUMN payout_run_id INT UNSIGNED NULL AFTER kind,
  ADD CONSTRAINT fk_ledger_payout_run FOREIGN KEY (payout_run_id) REFERENCES payout_runs (id);