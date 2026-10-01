# Запуск и deployment

## Локальный Docker-запуск

1. Создайте локальный файл окружения:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Замените `POSTGRES_PASSWORD` в `.env` на длинное случайное значение.
3. Соберите и запустите три сервиса:

   ```powershell
   docker compose up -d --build
   docker compose ps
   ```

4. Создайте первого владельца:

   ```powershell
   docker compose exec backend npm run admin:create --workspace @spec-met-mash/backend -- --username owner --role owner
   ```

5. Откройте сайт `http://localhost:8080/`, кабинет —
   `http://localhost:8080/admin/`.

После входа владелец создаёт остальных пользователей через раздел
«Администраторы». Обычный администратор может работать с прайсом, но не может
управлять аккаунтами.

## Обновление каталога

1. В кабинете выберите `.xls` или `.xlsx`.
2. Backend проверит сигнатуру, размер и структуру файла общим Excel-парсером.
3. После успешной проверки нажмите «Опубликовать».
4. Backend соберёт новый статический Astro-сайт во временный release-каталог,
   запустит SEO-проверку и только затем атомарно переключит Nginx.

При ошибке действующая версия сайта не меняется. Сохраняются пять последних
релизов и история всех загрузок.

Исходные загрузки не записываются во frontend. Docker хранит их в named volume
`catalog_uploads` (`/srv/uploads` внутри backend-контейнера). Готовые статические
релизы находятся в volume `site_data` (`/srv/site`). PostgreSQL использует
отдельный volume `postgres_data`. Эти каталоги переживают пересборку контейнеров.

## Production VPS

В `.env` задайте:

```env
HTTP_PORT=8080
SITE_URL=https://реальный-домен.ru
SITE_INDEXABLE=true
COOKIE_SECURE=true
POSTGRES_PASSWORD=случайный-длинный-пароль
```

Docker-порт привязан только к `127.0.0.1`. Установите на VPS Nginx и Certbot,
скопируйте `infra/nginx/host-site.conf.example`, замените домен и получите
Let's Encrypt сертификат. Системный Nginx принимает HTTPS и передаёт запросы на
`127.0.0.1:8080`.

Первый владелец создаётся той же Docker-командой, что и локально. Публичной
регистрации нет.

## Обновление приложения

```bash
git pull
docker compose up -d --build
docker compose ps
```

Volumes не удаляются. Если каталог уже публиковался через кабинет, backend при
изменении исходного кода автоматически пересоберёт последнюю опубликованную
версию новым frontend-кодом.

## Резервные копии

Перед обновлением сервера сохраните дамп PostgreSQL и Docker volumes. Минимальный
дамп базы:

```bash
docker compose exec -T db pg_dump -U specmetmash specmetmash > specmetmash.sql
```

Не используйте `docker compose down -v`: ключ `-v` удаляет базу, загруженные
файлы и опубликованные релизы.
