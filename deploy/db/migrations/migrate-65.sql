-- Run once on an existing database (as root).
-- The demo phone number in the format every new number is now saved in.
UPDATE users SET phone = '+39 000 000 0000' WHERE phone = '+39 000 0000000';
UPDATE restaurants SET phone = '+39 000 000 0000' WHERE phone = '+39 000 0000000';

SELECT id, email, phone FROM users ORDER BY id;