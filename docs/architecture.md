# Архитектура

Репозиторий организован как npm workspace с явными границами:

- `frontend` — текущее Astro-приложение;
- `backend` — будущий Fastify server;
- `packages/catalog` — будущая общая data-логика;
- `infra` — deployment и production infrastructure.

Astro является главным framework и генерирует публичные страницы в статический
HTML. Маршруты определяются файлами в `src/pages`; React Router не используется.

React разрешён только для изолированных интерактивных компонентов в
`frontend/src/components/islands`. Обычный контент и layout реализуются
Astro-компонентами без клиентской hydration.

## Deployment

Production-сборка по умолчанию рассчитана на `https://smetmash.ru/`. Временный
GitHub Pages preview задаёт `SITE_URL` и `BASE_PATH` через environment variables.
Публичные ссылки должны учитывать `import.meta.env.BASE_URL` или helper
`frontend/src/lib/paths.ts`, а не содержать `/spec-met-mash/` вручную.

GitHub Pages не определяет production-архитектуру. SPA fallback и `404.html`
redirect hacks не используются.

## Будущий backend

Fastify backend будет самостоятельной частью системы. Его контракт и структура
будут определены отдельной задачей после утверждения frontend и анализа Excel.
