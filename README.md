# СПЕЦМЕТМАШ

Монорепозиторий нового сайта ООО «СПЕЦМЕТМАШ». Текущий этап — статический
frontend-прототип; backend и Excel parser пока не реализуются.

## Структура

```text
frontend/           Astro static frontend
backend/            будущий Fastify backend
packages/catalog/   будущая общая логика Excel-каталога
infra/              будущая production-инфраструктура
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

GitHub Pages workflow использует `SITE_URL=https://acuraels.github.io` и
`BASE_PATH=/spec-met-mash/`. Компоненты не должны содержать этот preview path
вручную: для ссылок используется Astro `BASE_URL` или `withBase()`.

Для `.astro` файлов используйте официальное Astro extension для VS Code.
Workspace настроен на TypeScript из корневого `node_modules`.

Подробнее: [архитектура](docs/architecture.md).
