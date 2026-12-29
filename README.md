# Gursha (ጉርሻ)

A food delivery marketplace: customers order from local restaurants, restaurants manage their own menus and orders, riders deliver, and an admin runs the platform. *Gursha* is the Ethiopian gesture of feeding someone a bite out of care.

Web Programming project WP8, University of Messina, built by Yafet Fasil.

Live: https://gursha.duckdns.org

## Features

- **Customers:** restaurants found by distance, food search, cart, simulated card payment, live order tracking, cancelling before the restaurant accepts, problem reports with photos within 24 hours.
- **Restaurants:** application and approval, profile and cover photo, opening hours, menu, pause switch, orders board, weekly earnings and statements.
- **Riders:** application and approval, going online with the phone's location, nearby orders on a map, claim, pick up and deliver, weekly earnings.
- **Admin:** dashboard, applications, orders, problem decisions with refunds, money and weekly payouts, users and restaurants, activity log, fee and commission settings, password reset for users.
- **Accounts:** one login for every role, password reset by email, change password, account page.

## Stack

- Frontend: HTML, CSS and JavaScript with jQuery, Leaflet maps (self-hosted), no build step.
- Backend: plain PHP 8.4 API (PDO, prepared statements), sessions with CSRF tokens.
- Database: MySQL 8.4.
- Web server: Nginx (HTTPS with Let's Encrypt) in front of Apache + PHP.
- Everything runs in Docker containers.

## Architecture

Three virtual machines on Azure (Austria East), in one private network:

| Server | Runs | Reachable from |
|---|---|---|
| gursha-web | Nginx: the static frontend, HTTPS, reverse proxy for `/api/` | the internet (ports 80 and 443) |
| gursha-api | Apache + PHP: the API | gursha-web only |
| gursha-db | MySQL | gursha-api only |

Only gursha-web has a public IP address. Firewall rules (Azure network security groups) allow each server to be reached only by the one in front of it.

## Repository layout

```
api/            PHP API: public/index.php is the single entry point, src/ holds the code and routes
api/bin/        command-line tools (create-admin.php, set-password.php)
frontend/       the website: HTML pages, css/, js/, img/ (photo credits in img/CREDITS.md)
deploy/web/     Nginx configuration and compose file for gursha-web
deploy/api/     Dockerfile, PHP and Apache settings, compose file for gursha-api
deploy/db/      database schema, grants, seed data, rebuild script and compose file for gursha-db
```

## Setting up the database

Each server reads its secrets from a `.env` file next to its `compose.yaml`; copy `.env.example` and fill it in. `.env` files are never committed.

The database is built from these files, in this order:

1. `schema.sql`: every table.
2. `settings.sql`: default delivery fee, distance and commission settings.
3. `seed.sql` and `seed-images.sql`: demo restaurants, their owners and menus.
4. `grants.sql`: what the app's database account may do, table by table (least privilege).

On gursha-db, `sh rebuild.sh` (in `deploy/db/`) does all of this in one go. It asks for confirmation and saves a backup of the old data, then deletes all of it, so use it only to start over.

After a rebuild, on gursha-api:

- the admin account is created with `api/bin/create-admin.php`;
- the demo restaurant owners get their passwords with `api/bin/set-password.php`.

Both print a random password once; it is never stored in the repository.

## Security

- HTTPS only, with HSTS, a strict Content Security Policy and other security headers.
- Passwords hashed with Argon2id and checked against common, easy-to-guess choices (following NIST SP 800-63B); login attempts limited; sessions end after a password change.
- Every SQL query uses prepared statements; the database account has only the rights each feature needs.
- CSRF tokens on every change; every request checks the user's role and that the order, report or restaurant belongs to them.
- Uploaded photos are checked, decoded and saved again, which removes hidden data such as GPS location.
- An append-only activity log of the important restaurant, rider and admin actions and of accounts locked after repeated failed logins.