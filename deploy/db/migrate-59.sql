-- Run once on an existing database (as root), before grants.sql.
-- session_epoch goes up when a password is reset or changed; sessions from before end at once.
ALTER TABLE users ADD COLUMN session_epoch INT UNSIGNED NOT NULL DEFAULT 0 AFTER temp_password_expires_at;