UPDATE restaurants SET image_path = 'img/restaurants/peloro.webp'  WHERE name = 'Arancineria Peloro';
UPDATE restaurants SET image_path = 'img/restaurants/habesha.webp' WHERE name = 'Habesha Kitchen';
UPDATE restaurants SET image_path = 'img/restaurants/faro.webp'    WHERE name = 'Pizzeria del Faro';
UPDATE restaurants SET image_path = 'img/restaurants/stretto.webp' WHERE name = 'Trattoria dello Stretto';
UPDATE restaurants SET image_path = 'img/restaurants/granita.webp' WHERE name = 'Granita & Brioche';
UPDATE restaurants SET image_path = 'img/restaurants/sushi.webp'   WHERE name = 'Sushi dello Stretto';

-- Wide photos for the home page slider and the restaurant page header
UPDATE restaurants SET hero_image_path = 'img/hero/faro.webp'    WHERE name = 'Pizzeria del Faro';
UPDATE restaurants SET hero_image_path = 'img/hero/habesha.webp' WHERE name = 'Habesha Kitchen';
UPDATE restaurants SET hero_image_path = 'img/hero/peloro.webp'  WHERE name = 'Arancineria Peloro';
UPDATE restaurants SET hero_image_path = 'img/hero/granita.webp' WHERE name = 'Granita & Brioche';