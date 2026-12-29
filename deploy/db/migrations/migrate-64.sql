-- Run once on an existing database (as root).
-- Demo accounts move from @example.com to @gursha.com; passwords stay the same.
UPDATE users SET email = CONCAT(SUBSTRING_INDEX(email, '@', 1), '@gursha.com')
WHERE email LIKE '%@example.com';

SELECT id, email, role, status FROM users ORDER BY id;