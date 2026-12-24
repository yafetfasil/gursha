FROM php:8.4-apache
RUN docker-php-ext-install pdo_mysql
RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
RUN sed -ri -e 's!/var/www/html!/var/www/api/public!g' /etc/apache2/sites-available/*.conf
COPY php.ini $PHP_INI_DIR/conf.d/gursha.ini
COPY apache.conf /etc/apache2/conf-enabled/zz-gursha.conf