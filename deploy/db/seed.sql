SET NAMES utf8mb4;


START TRANSACTION;

CREATE TEMPORARY TABLE weekdays (d TINYINT UNSIGNED NOT NULL);
INSERT INTO weekdays (d) VALUES (1), (2), (3), (4), (5), (6), (7);

-- 1. Arancineria Peloro
INSERT INTO users (name, email, phone, password_hash, role, status)
VALUES ('Arancineria Peloro', 'merchant.peloro@example.com', '+39 000 0000000', '!', 'merchant', 'active');
SET @owner = LAST_INSERT_ID();
INSERT INTO restaurants (owner_id, name, description, cuisine, address, lat, lng, min_order_cents, prep_minutes, status)
VALUES (@owner, 'Arancineria Peloro', 'Arancini fried to order, the Messina way.', 'Sicilian',
        'Via Garibaldi 120, Messina', 38.197200, 15.552400, 800, 15, 'live');
SET @r = LAST_INSERT_ID();
INSERT INTO opening_hours (restaurant_id, weekday, opens_at, closes_at)
SELECT @r, d, '11:00', '23:00' FROM weekdays;
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Arancini', 1);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Arancino al ragù', 'Saffron rice, slow-cooked meat ragù and peas.', 300),
  (@r, @c, 'Arancino al burro', 'Ham, mozzarella and béchamel.', 300),
  (@r, @c, 'Arancino al pistacchio', 'Pistachio cream and mortadella.', 350);
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Fried', 2);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Pidone', 'Messina''s folded pastry with escarole, tuma cheese and anchovy.', 400);
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Drinks', 3);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Chinotto', 'Bitter citrus soda, 33 cl.', 250);

-- 2. Habesha Kitchen
INSERT INTO users (name, email, phone, password_hash, role, status)
VALUES ('Habesha Kitchen', 'merchant.habesha@example.com', '+39 000 0000000', '!', 'merchant', 'active');
SET @owner = LAST_INSERT_ID();
INSERT INTO restaurants (owner_id, name, description, cuisine, address, lat, lng, min_order_cents, prep_minutes, status)
VALUES (@owner, 'Habesha Kitchen', 'Ethiopian stews and injera, made for sharing.', 'Ethiopian',
        'Viale San Martino 45, Messina', 38.190500, 15.556000, 1000, 25, 'live');
SET @r = LAST_INSERT_ID();
INSERT INTO opening_hours (restaurant_id, weekday, opens_at, closes_at)
SELECT @r, d, '12:00', '22:30' FROM weekdays;
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Mains', 1);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Doro wat', 'Chicken slow-cooked in berbere and spiced butter, with a boiled egg and injera.', 1350),
  (@r, @c, 'Tibs', 'Sautéed beef with onion, rosemary and green chilli.', 1200),
  (@r, @c, 'Shiro', 'Creamy spiced chickpea stew. Vegan.', 900);
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Sides', 2);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents, is_available) VALUES
  (@r, @c, 'Extra injera', 'One more sourdough flatbread.', 300, TRUE),
  (@r, @c, 'Sambusa', 'Crisp pastries filled with spiced lentils. Two pieces.', 550, FALSE);
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Drinks', 3);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Buna', 'Ethiopian coffee, freshly roasted.', 350);

-- 3. Pizzeria del Faro
INSERT INTO users (name, email, phone, password_hash, role, status)
VALUES ('Pizzeria del Faro', 'merchant.faro@example.com', '+39 000 0000000', '!', 'merchant', 'active');
SET @owner = LAST_INSERT_ID();
INSERT INTO restaurants (owner_id, name, description, cuisine, address, lat, lng, min_order_cents, prep_minutes, status)
VALUES (@owner, 'Pizzeria del Faro', 'Wood-fired pizza near the lighthouse.', 'Pizza',
        'Via Consolare Pompea 310, Messina', 38.206800, 15.558500, 800, 20, 'live');
SET @r = LAST_INSERT_ID();
INSERT INTO opening_hours (restaurant_id, weekday, opens_at, closes_at)
SELECT @r, d, '18:30', '23:30' FROM weekdays;
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Pizza', 1);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Margherita', 'Tomato, fior di latte, basil.', 700),
  (@r, @c, 'Diavola', 'Tomato, fior di latte, spicy salami.', 850),
  (@r, @c, 'Norma', 'Tomato, fried aubergine, salted ricotta.', 900);
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Drinks', 2);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Still water', '50 cl.', 150);

-- 4. Trattoria dello Stretto
INSERT INTO users (name, email, phone, password_hash, role, status)
VALUES ('Trattoria dello Stretto', 'merchant.stretto@example.com', '+39 000 0000000', '!', 'merchant', 'active');
SET @owner = LAST_INSERT_ID();
INSERT INTO restaurants (owner_id, name, description, cuisine, address, lat, lng, min_order_cents, prep_minutes, status)
VALUES (@owner, 'Trattoria dello Stretto', 'Fish from the Strait, cooked simply.', 'Seafood',
        'Via Cesare Battisti 88, Messina', 38.185900, 15.561200, 1500, 30, 'live');
SET @r = LAST_INSERT_ID();
INSERT INTO opening_hours (restaurant_id, weekday, opens_at, closes_at)
SELECT @r, d, '12:00', '15:00' FROM weekdays WHERE d <> 1;
INSERT INTO opening_hours (restaurant_id, weekday, opens_at, closes_at)
SELECT @r, d, '19:00', '23:00' FROM weekdays WHERE d <> 1;
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Pasta', 1);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Spaghetti alle vongole', 'Clams, garlic, parsley, white wine.', 1400),
  (@r, @c, 'Pasta alla Norma', 'Tomato, fried aubergine, salted ricotta.', 1100);
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Fish', 2);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Pesce spada alla ghiotta', 'Swordfish with tomato, capers and olives.', 1600);
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Desserts', 3);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Cannolo', 'Filled to order with sheep''s ricotta.', 400);

-- 5. Granita & Brioche (paused: not taking orders)
INSERT INTO users (name, email, phone, password_hash, role, status)
VALUES ('Granita & Brioche', 'merchant.granita@example.com', '+39 000 0000000', '!', 'merchant', 'active');
SET @owner = LAST_INSERT_ID();
INSERT INTO restaurants (owner_id, name, description, cuisine, address, lat, lng, min_order_cents, prep_minutes, status, is_paused)
VALUES (@owner, 'Granita & Brioche', 'Sicilian breakfast, any time of day.', 'Desserts',
        'Corso Cavour 60, Messina', 38.193700, 15.554100, 500, 10, 'live', TRUE);
SET @r = LAST_INSERT_ID();
INSERT INTO opening_hours (restaurant_id, weekday, opens_at, closes_at)
SELECT @r, d, '07:00', '21:00' FROM weekdays;
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Granita', 1);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Almond granita', 'Made with Sicilian almonds.', 350),
  (@r, @c, 'Coffee granita with cream', 'With whipped cream on top.', 400);
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Bakery', 2);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Brioche col tuppo', 'Soft brioche, for dipping in granita.', 150);

-- 6. Sushi dello Stretto (evenings only)
INSERT INTO users (name, email, phone, password_hash, role, status)
VALUES ('Sushi dello Stretto', 'merchant.sushi@example.com', '+39 000 0000000', '!', 'merchant', 'active');
SET @owner = LAST_INSERT_ID();
INSERT INTO restaurants (owner_id, name, description, cuisine, address, lat, lng, min_order_cents, prep_minutes, status)
VALUES (@owner, 'Sushi dello Stretto', 'Sushi made with fish from the Strait.', 'Japanese',
        'Via dei Mille 210, Messina', 38.181200, 15.552800, 1500, 30, 'live');
SET @r = LAST_INSERT_ID();
INSERT INTO opening_hours (restaurant_id, weekday, opens_at, closes_at)
SELECT @r, d, '19:00', '23:30' FROM weekdays;
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Nigiri', 1);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'Salmon nigiri', 'Two pieces.', 450),
  (@r, @c, 'Swordfish nigiri', 'Two pieces, lightly seared.', 500);
INSERT INTO menu_categories (restaurant_id, name, position) VALUES (@r, 'Rolls', 2);
SET @c = LAST_INSERT_ID();
INSERT INTO menu_items (restaurant_id, category_id, name, description, price_cents) VALUES
  (@r, @c, 'California roll', 'Crab, avocado, cucumber. Eight pieces.', 900),
  (@r, @c, 'Spicy tuna roll', 'Tuna, chilli mayo, spring onion. Eight pieces.', 1000);

DROP TEMPORARY TABLE weekdays;

COMMIT;