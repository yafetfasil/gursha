#!/bin/sh
# Rebuilds the gursha database from the files in this folder: schema, settings, seed data, photos
# and the app user's grants. Every account, order, payout and log entry is deleted. A backup of the
# old data is saved first in ~/backups, readable only by this user.
#
# Run on vm-db:  cd ~/gursha/deploy/db && sh rebuild.sh
set -eu
cd "$(dirname "$0")"

printf 'This deletes ALL data in the gursha database. Type gursha to continue: '
read -r answer
if [ "$answer" != "gursha" ]; then
  echo "Stopped. Nothing was changed."
  exit 1
fi

# Runs the mysql client as root inside the container; extra arguments go to mysql.
mysql_root() {
  sudo docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" --default-character-set=utf8mb4 "$@"' mysql "$@"
}

umask 077
mkdir -p "$HOME/backups"
backup="$HOME/backups/gursha-$(date +%Y%m%d-%H%M%S).sql"
sudo docker compose exec -T db sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --default-character-set=utf8mb4 gursha' < /dev/null > "$backup"
echo "Backup saved: $backup"

echo "DROP DATABASE IF EXISTS gursha; CREATE DATABASE gursha CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;" | mysql_root
for file in schema.sql settings.sql seed.sql seed-images.sql grants.sql; do
  echo "Loading $file"
  mysql_root gursha < "$file"
done

mysql_root -t gursha <<'SQL'
SELECT (SELECT COUNT(*) FROM users) AS accounts,
       (SELECT COUNT(*) FROM restaurants) AS restaurants,
       (SELECT COUNT(*) FROM menu_items) AS dishes,
       (SELECT COUNT(*) FROM orders) AS orders,
       (SELECT COUNT(*) FROM menu_items
         WHERE INSTR(CAST(CONCAT(name, IFNULL(description, '')) AS BINARY), X'C383') > 0
            OR INSTR(CAST(CONCAT(name, IFNULL(description, '')) AS BINARY), X'C382') > 0) AS broken_text;
SQL
echo "Done. Next: clear the API's photos and sessions, then create the accounts."