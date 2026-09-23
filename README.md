# СПЕЦМЕТМАШ

Монорепозиторий сайта ООО «СПЕЦМЕТМАШ»: статический Astro frontend, Fastify-кабинет
для публикации Excel-прайса, PostgreSQL и контейнерный Nginx.

## Структура

```text
frontend/           Astro static frontend
backend/            Fastify admin/backend
packages/catalog/   общая логика Excel-каталога
infra/              Nginx и production infrastructure
docs/               архитектурная документация
.github/workflows/  CI и временный GitHub Pages preview
```

Корень — npm workspace и единая точка запуска команд. Зависимости устанавливаются
один раз из корня, `package-lock.json` общий для всего репозитория.

## Команды

```bash
npm install
npm run dev
npm run check
npm run build
npm run preview
```

Development server по умолчанию доступен на `http://localhost:4321/`.
Полный Docker-контур и кабинет описаны в [инструкции deployment](docs/deployment.md).

## Frontend

- Astro — основной framework и файловый routing;
- TypeScript в strict mode;
- React — только для интерактивных islands;
- Tailwind CSS 4 через официальный Vite plugin;
- статический HTML без React Router и SSR.

Frontend находится в `frontend/`. Его внутренние директории:

```text
src/components/          Astro-компоненты
src/components/islands/  интерактивные React islands
src/config/              конфигурация сайта
src/layouts/             HTML-layouts
src/lib/                 frontend/data helpers
src/pages/               файловые маршруты Astro
src/styles/              глобальные стили и Tailwind
public/                  статические файлы
```

## Deployment configuration

| Переменная | По умолчанию | Назначение |
| --- | --- | --- |
| `SITE_URL` | `https://smetmash.ru` | Origin для canonical URL и sitemap |
| `BASE_PATH` | `/` | Path, под которым публикуется сайт |
| `SITE_INDEXABLE` | `true` | Разрешает индексацию production-сборки |
| `GOOGLE_SITE_VERIFICATION` | пусто | Код подтверждения Google Search Console |
| `YANDEX_VERIFICATION` | пусто | Код подтверждения Яндекс Вебмастера |

GitHub Pages workflow использует `SITE_URL=https://acuraels.github.io` и
`BASE_PATH=/spec-met-mash/`, а также `SITE_INDEXABLE=false`. Компоненты не должны содержать этот preview path
вручную: для ссылок используется Astro `BASE_URL` или `withBase()`.

SEO-настройки и действия после запуска production описаны в [SEO-инструкции](docs/seo.md).

Для `.astro` файлов используйте официальное Astro extension для VS Code.
Workspace настроен на TypeScript из корневого `node_modules`.

Подробнее: [архитектура](docs/architecture.md).
