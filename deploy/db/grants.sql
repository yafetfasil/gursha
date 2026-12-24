REVOKE ALL PRIVILEGES ON gursha.* FROM 'gursha_app'@'%';
GRANT SELECT, INSERT, UPDATE ON gursha.users TO 'gursha_app'@'%';
GRANT SELECT, INSERT ON gursha.login_attempts TO 'gursha_app'@'%';
GRANT SELECT, INSERT ON gursha.activity_log TO 'gursha_app'@'%';