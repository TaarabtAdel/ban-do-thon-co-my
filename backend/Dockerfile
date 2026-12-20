FROM php:8.1-cli
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
RUN apt-get update && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/*
RUN docker-php-ext-install pdo_mysql
COPY --from=mysql:8.4 /usr/bin/mysqldump /usr/local/bin/mysqldump
RUN mysqldump --version
WORKDIR /app
