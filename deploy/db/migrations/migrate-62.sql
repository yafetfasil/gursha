

SELECT 'before' AS step, name, description FROM menu_items
WHERE INSTR(CAST(CONCAT(name, IFNULL(description, '')) AS BINARY), X'C383') > 0
   OR INSTR(CAST(CONCAT(name, IFNULL(description, '')) AS BINARY), X'C382') > 0;

START TRANSACTION;

UPDATE menu_items
SET name = CONVERT(CAST(CONVERT(name USING latin1) AS BINARY) USING utf8mb4)
WHERE INSTR(CAST(name AS BINARY), X'C383') > 0 OR INSTR(CAST(name AS BINARY), X'C382') > 0;

UPDATE menu_items
SET description = CONVERT(CAST(CONVERT(description USING latin1) AS BINARY) USING utf8mb4)
WHERE INSTR(CAST(description AS BINARY), X'C383') > 0 OR INSTR(CAST(description AS BINARY), X'C382') > 0;

UPDATE menu_categories
SET name = CONVERT(CAST(CONVERT(name USING latin1) AS BINARY) USING utf8mb4)
WHERE INSTR(CAST(name AS BINARY), X'C383') > 0 OR INSTR(CAST(name AS BINARY), X'C382') > 0;

UPDATE order_items
SET name_snapshot = CONVERT(CAST(CONVERT(name_snapshot USING latin1) AS BINARY) USING utf8mb4)
WHERE INSTR(CAST(name_snapshot AS BINARY), X'C383') > 0 OR INSTR(CAST(name_snapshot AS BINARY), X'C382') > 0;

UPDATE restaurants
SET description = CONVERT(CAST(CONVERT(description USING latin1) AS BINARY) USING utf8mb4)
WHERE INSTR(CAST(description AS BINARY), X'C383') > 0 OR INSTR(CAST(description AS BINARY), X'C382') > 0;

-- "Sicilian / Seafood" is not one of the cuisines restaurants can choose; Seafood is.
UPDATE restaurants
SET cuisine = 'Seafood'
WHERE name = 'Trattoria dello Stretto' AND cuisine <> 'Seafood' AND INSTR(cuisine, 'Seafood') > 0;

COMMIT;

SELECT 'after' AS step, name, description FROM menu_items
WHERE name LIKE 'Arancino%' OR name = 'Tibs';
SELECT 'after' AS step, name, cuisine FROM restaurants WHERE name = 'Trattoria dello Stretto';