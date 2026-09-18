# SEO и индексация

## Режимы окружения

Production индексируется по умолчанию. Для production должны использоваться:

```env
SITE_URL=https://smetmash.ru
BASE_PATH=/
SITE_INDEXABLE=true
```

Временный GitHub Pages preview собирается с `SITE_INDEXABLE=false`. Каждая его
HTML-страница содержит `noindex`, а `robots.txt` не рекламирует preview sitemap.
Это не даёт временному домену конкурировать с будущим production-доменом.

## Что формируется автоматически

- уникальные `title` и `description` для основных, категорийных и товарных страниц;
- self-referencing canonical URL;
- Open Graph и Twitter Card метаданные;
- Schema.org `Organization`, `WebSite`, `WebPage`, `BreadcrumbList`,
  `CollectionPage` и `Product`/`Offer`;
- `robots.txt`, XML sitemap и `site.webmanifest`;
- статические HTML-страницы всех категорий и товаров;
- `lastmod` каталога, категорий и товаров из даты текущего прайс-листа.

Команда `npm run verify:seo` проверяет собранный сайт: количество страниц,
canonical, robots, sitemap, метаданные, H1, JSON-LD и отсутствие дублей.

## После публикации на smetmash.ru

1. Указать production-переменные и выполнить `npm run check`, `npm run build`,
   `npm run verify:seo`.
2. Подтвердить домен в Google Search Console через DNS. Если выбран meta-tag,
   записать только значение `content` в `GOOGLE_SITE_VERIFICATION` и пересобрать сайт.
3. Подтвердить домен в Яндекс Вебмастере. Для meta-tag использовать
   `YANDEX_VERIFICATION` аналогичным образом.
4. Отправить в обе системы `https://smetmash.ru/sitemap.xml`.
5. Проверить главную и несколько товарных страниц через URL Inspection,
   Rich Results Test и валидатор микроразметки Яндекса.
6. После первого обхода контролировать отчёты об индексировании, дубликатах,
   Core Web Vitals и ошибках структурированных данных.

Не следует включать индексацию GitHub Pages, добавлять в sitemap URL с
параметрами поиска или размечать несуществующие отзывы, рейтинги и условия доставки.
