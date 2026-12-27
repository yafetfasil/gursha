REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'gursha_app'@'%';
GRANT SELECT, INSERT, UPDATE ON gursha.users TO 'gursha_app'@'%';
-- Login attempts older than 30 days are deleted (privacy page).
GRANT SELECT, INSERT, DELETE ON gursha.login_attempts TO 'gursha_app'@'%';
-- Reset links are only ever marked used; old rows are deleted after a day.
GRANT SELECT, INSERT, UPDATE (used_at), DELETE ON gursha.password_resets TO 'gursha_app'@'%';
GRANT SELECT, INSERT, DELETE ON gursha.password_reset_requests TO 'gursha_app'@'%';
GRANT SELECT, INSERT ON gursha.activity_log TO 'gursha_app'@'%';
GRANT SELECT, INSERT, UPDATE (status, name, description, cuisine, phone, image_path, min_order_cents, prep_minutes, is_paused)
  ON gursha.restaurants TO 'gursha_app'@'%';
GRANT SELECT, INSERT, DELETE ON gursha.opening_hours TO 'gursha_app'@'%';
GRANT SELECT, INSERT, UPDATE (name), DELETE ON gursha.menu_categories TO 'gursha_app'@'%';
-- No DELETE on dishes: they are archived instead (orders will point at them).
GRANT SELECT, INSERT, UPDATE (category_id, name, description, price_cents, is_available, is_archived)
  ON gursha.menu_items TO 'gursha_app'@'%';
-- Only existing settings can be changed, never added or removed.
GRANT SELECT, UPDATE (value) ON gursha.settings TO 'gursha_app'@'%';
GRANT SELECT, INSERT ON gursha.geocode_cache TO 'gursha_app'@'%';
GRANT SELECT, INSERT, UPDATE (status, payment_status, reject_reason, cancel_reason, rider_id) ON gursha.orders TO 'gursha_app'@'%';
GRANT SELECT, INSERT ON gursha.order_items TO 'gursha_app'@'%';
GRANT SELECT, INSERT ON gursha.order_status_history TO 'gursha_app'@'%';
-- Append-only: no UPDATE or DELETE on money rows.
GRANT SELECT, INSERT ON gursha.ledger_entries TO 'gursha_app'@'%';
-- A payout run is written once; the unique week stops a second run for the same week.
GRANT SELECT, INSERT ON gursha.payout_runs TO 'gursha_app'@'%';
-- The customer's report itself never changes; only the admin's decision is written later.
GRANT SELECT, INSERT, UPDATE (status, refund_cents, paid_by, decision_note, resolved_by, resolved_at)
  ON gursha.problem_reports TO 'gursha_app'@'%';
GRANT SELECT, INSERT ON gursha.problem_photos TO 'gursha_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON gursha.customer_addresses TO 'gursha_app'@'%';
GRANT SELECT, INSERT, UPDATE (is_online, lat, lng) ON gursha.rider_profiles TO 'gursha_app'@'%';