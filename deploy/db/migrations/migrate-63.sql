-- Run once on an existing database (as root).
-- A second, wide photo per restaurant for the home page slider and the restaurant page header.
ALTER TABLE restaurants ADD COLUMN hero_image_path VARCHAR(255) NULL AFTER image_path;

UPDATE restaurants SET hero_image_path = 'img/hero/faro.webp'    WHERE name = 'Pizzeria del Faro';
UPDATE restaurants SET hero_image_path = 'img/hero/habesha.webp' WHERE name = 'Habesha Kitchen';
UPDATE restaurants SET hero_image_path = 'img/hero/peloro.webp'  WHERE name = 'Arancineria Peloro';
UPDATE restaurants SET hero_image_path = 'img/hero/granita.webp' WHERE name = 'Granita & Brioche';

SELECT name, image_path, hero_image_path FROM restaurants ORDER BY name;