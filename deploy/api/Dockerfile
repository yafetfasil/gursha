FROM php:8.4-apache
RUN docker-php-ext-install pdo_mysql
# GD re-encodes uploaded photos (JPEG, PNG and WebP in, JPEG out); exif reads the camera rotation.
RUN apt-get update \
 && apt-get install -y --no-install-recommends libjpeg62-turbo-dev libpng-dev libwebp-dev \
 && docker-php-ext-configure gd --with-jpeg --with-webp \
 && docker-php-ext-install gd exif \
 && rm -rf /var/lib/apt/lists/*
RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
RUN sed -ri -e 's!/var/www/html!/var/www/api/public!g' /etc/apache2/sites-available/*.conf
# Uploaded photos live outside the code (which is mounted read-only) and outside the web root.
RUN mkdir -p /var/www/uploads && chown www-data:www-data /var/www/uploads && chmod 750 /var/www/uploads
COPY php.ini $PHP_INI_DIR/conf.d/gursha.ini
COPY apache.conf /etc/apache2/conf-enabled/zz-gursha.conf
