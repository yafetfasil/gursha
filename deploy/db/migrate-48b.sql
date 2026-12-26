-- Run once on an existing database (as root), before schema.sql and grants.sql.
ALTER TABLE geocode_cache ADD COLUMN address_json JSON NULL AFTER display_name;
-- Old cache rows have no address parts; they are looked up again on demand.
DELETE FROM geocode_cache;