REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'gursha_app'@'%';
GRANT SELECT, INSERT, UPDATE ON gursha.users TO 'gursha_app'@'%';
GRANT SELECT, INSERT ON gursha.login_attempts TO 'gursha_app'@'%';
GRANT SELECT, INSERT ON gursha.activity_log TO 'gursha_app'@'%';
GRANT SELECT, INSERT, UPDATE (status, name, description, cuisine, phone, min_order_cents, prep_minutes, is_paused)
  ON gursha.restaurants TO 'gursha_app'@'%';
GRANT SELECT, INSERT, DELETE ON gursha.opening_hours TO 'gursha_app'@'%';
GRANT SELECT ON gursha.menu_categories TO 'gursha_app'@'%';
GRANT SELECT ON gursha.menu_items TO 'gursha_app'@'%';
GRANT SELECT ON gursha.settings TO 'gursha_app'@'%';
GRANT SELECT, INSERT ON gursha.geocode_cache TO 'gursha_app'@'%';