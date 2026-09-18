# Infrastructure

Production-контур состоит из трёх Docker-сервисов:

- `frontend`: Nginx, статический Astro frontend и reverse proxy;
- `backend`: Fastify, кабинет и безопасная пересборка каталога;
- `db`: PostgreSQL для пользователей, сессий, аудита и истории загрузок.

Снаружи публикуется только `frontend` на `127.0.0.1:8080`. На VPS TLS
завершается системным Nginx, пример конфигурации находится в
`infra/nginx/host-site.conf.example`. Backend и PostgreSQL доступны только во
внутренней Docker-сети.

Данные сохраняются в именованных volumes `postgres_data`, `catalog_uploads` и
`site_data`. Команда `docker compose down` их не удаляет; не используйте ключ
`-v`, если не требуется полностью стереть production-данные.
