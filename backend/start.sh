set -eu
test -f .env || cp .env.example .env
composer install --no-interaction --prefer-dist
grep -q '^APP_KEY=base64:' .env || php artisan key:generate --force
php artisan migrate --force
php artisan db:seed --force
exec php artisan serve --no-reload --host=0.0.0.0 --port=8000