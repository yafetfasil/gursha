-- Run once on an existing database (as root), before grants.sql.
-- The rider's own position while online (cleared when going offline).
ALTER TABLE rider_profiles ADD COLUMN lat DECIMAL(9,6) NULL AFTER is_online, ADD COLUMN lng DECIMAL(9,6) NULL AFTER lat;