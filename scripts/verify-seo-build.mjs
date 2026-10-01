import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDirectory = process.env.FRONTEND_DIST_DIR
  ? resolve(process.env.FRONTEND_DIST_DIR)
  : join(repositoryRoot, 'frontend', 'dist');
const siteUrl = process.env.SITE_URL ?? 'https://smetmash.ru';
const basePath = normalizeBase(process.env.BASE_PATH ?? '/');
const indexable = process.env.SITE_INDEXABLE !== 'false';
const expectedRobots = indexable ? 'index, follow' : 'noindex, nofollow';
const categorySlugs = new Set([
  'kotelnye-truby',
  'besshovnye-truby',
  'elektrosvarnye-truby',
  'profilnye-truby',
  'listovoy-prokat',
  'lenta-i-polosa',
  'sortovoy-metalloprokat',
  'detali-truboprovodov',
  'svarochnye-materialy',
  'krepezh',
  'truboprovodnaya-armatura',
  'oborudovanie',
  'prochee',
]);
const errors = [];

for (const requiredFile of ['robots.txt', 'sitemap.xml', 'site.webmanifest']) {
  if (!existsSync(join(distDirectory, requiredFile))) errors.push(`Missing ${requiredFile}.`);
}

const sitemap = readFileSync(join(distDirectory, 'sitemap.xml'), 'utf8');
const robots = readFileSync(join(distDirectory, 'robots.txt'), 'utf8');
const manifest = JSON.parse(readFileSync(join(distDirectory, 'site.webmanifest'), 'utf8'));
const pages = [...walk(distDirectory)]
  .filter((file) => extname(file) === '.html')
  .map(readPage);
const catalogPages = pages.filter(({ route }) => route.startsWith('catalog/') && route !== 'catalog/');
const productPages = catalogPages.filter(({ slug }) => !categorySlugs.has(slug));
const categoryPages = catalogPages.filter(({ slug }) => categorySlugs.has(slug));

if (categoryPages.length !== categorySlugs.size) {
  errors.push(`Expected ${categorySlugs.size} category pages, found ${categoryPages.length}.`);
}

if (!manifest.name || !manifest.short_name || !Array.isArray(manifest.icons) || manifest.icons.length === 0) {
  errors.push('site.webmanifest is incomplete.');
}

if (indexable && (!robots.includes('Sitemap:') || !robots.includes('/sitemap.xml'))) {
  errors.push('Production robots.txt does not reference sitemap.xml.');
}
if (!indexable && robots.includes('Sitemap:')) errors.push('Preview robots.txt must not advertise a sitemap.');

for (const page of pages) {
  if (!page.title) errors.push(`${page.route}: missing title.`);
  if (!page.description) errors.push(`${page.route}: missing meta description.`);
  if (page.h1Count !== 1) errors.push(`${page.route}: expected one H1, found ${page.h1Count}.`);
  if (!page.robots.startsWith(expectedRobots)) errors.push(`${page.route}: unexpected robots policy "${page.robots}".`);
  if (page.canonical !== page.expectedUrl) {
    errors.push(`${page.route}: canonical is ${page.canonical || 'missing'}, expected ${page.expectedUrl}.`);
  }
  if (page.ogUrl !== page.canonical) errors.push(`${page.route}: og:url does not match canonical.`);
  if (!page.ogTitle || !page.ogDescription || !page.ogImage) errors.push(`${page.route}: incomplete Open Graph metadata.`);
  if (!page.twitterCard || !page.twitterTitle || !page.twitterDescription || !page.twitterImage) {
    errors.push(`${page.route}: incomplete Twitter Card metadata.`);
  }
  if (!sitemap.includes(`<loc>${page.expectedUrl}</loc>`)) errors.push(`${page.route}: missing from sitemap.`);

  for (const json of page.jsonLd) {
    try {
      JSON.parse(json);
    } catch (error) {
      errors.push(`${page.route}: invalid JSON-LD (${error.message}).`);
    }
  }

  if (page.route && !page.jsonLd.some((json) => json.includes('"@type":"BreadcrumbList"'))) {
    errors.push(`${page.route}: missing BreadcrumbList structured data.`);
  }
}

for (const page of productPages) {
  if (!page.title.includes('купить в Екатеринбурге — цена, наличие | СПЕЦМЕТМАШ')) {
    errors.push(`${page.route}: product title does not match the SEO template.`);
  }
  const productJson = page.jsonLd.find((json) => json.includes('"@type":"Product"'));
  if (!productJson || !productJson.includes('"sku":') || !productJson.includes('"brand":')) {
    errors.push(`${page.route}: incomplete Product structured data.`);
  }
}

const sitemapLocations = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
if (new Set(sitemapLocations).size !== sitemapLocations.length) errors.push('sitemap.xml contains duplicate URLs.');
if (sitemapLocations.length !== pages.length) {
  errors.push(`Sitemap has ${sitemapLocations.length} URLs, but build has ${pages.length} HTML pages.`);
}
for (const lastmod of sitemap.matchAll(/<lastmod>(.*?)<\/lastmod>/g)) {
  if (Number.isNaN(Date.parse(lastmod[1]))) errors.push(`Invalid sitemap lastmod: ${lastmod[1]}.`);
}

findDuplicates(pages, 'canonical', errors);
findDuplicates(pages, 'title', errors);
findDuplicates(pages, 'description', errors);

if (errors.length > 0) throw new Error(`SEO build verification failed:\n- ${errors.join('\n- ')}`);

console.log(`SEO build verified: ${pages.length} HTML pages, ${productPages.length} products, ${categoryPages.length} categories (${indexable ? 'indexable' : 'preview noindex'}).`);

function readPage(file) {
  const html = readFileSync(file, 'utf8');
  const route = routeFromFile(file);
  const segments = route.split('/').filter(Boolean);
  return {
    route,
    slug: segments.at(-1) ?? '',
    title: capture(html, /<title>(.*?)<\/title>/s),
    description: metaContent(html, 'name', 'description'),
    robots: metaContent(html, 'name', 'robots'),
    canonical: capture(html, /<link rel="canonical" href="(.*?)"/s),
    ogUrl: metaContent(html, 'property', 'og:url'),
    ogTitle: metaContent(html, 'property', 'og:title'),
    ogDescription: metaContent(html, 'property', 'og:description'),
    ogImage: metaContent(html, 'property', 'og:image'),
    twitterCard: metaContent(html, 'name', 'twitter:card'),
    twitterTitle: metaContent(html, 'name', 'twitter:title'),
    twitterDescription: metaContent(html, 'name', 'twitter:description'),
    twitterImage: metaContent(html, 'name', 'twitter:image'),
    h1Count: html.match(/<h1(?:\s|>)/g)?.length ?? 0,
    jsonLd: [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((match) => match[1]),
    expectedUrl: new URL(`${basePath}${route}`, siteUrl).toString(),
  };
}

function routeFromFile(file) {
  const path = relative(distDirectory, file).replaceAll(sep, '/');
  return path === 'index.html' ? '' : path.replace(/index\.html$/, '');
}

function metaContent(html, attribute, value) {
  return capture(html, new RegExp(`<meta ${attribute}="${escapeRegExp(value)}" content="(.*?)"`, 's'));
}

function capture(value, pattern) {
  return value.match(pattern)?.[1]?.trim() ?? '';
}

function findDuplicates(items, field, failures) {
  const values = new Map();
  for (const item of items) {
    const routes = values.get(item[field]) ?? [];
    routes.push(item.route || '/');
    values.set(item[field], routes);
  }
  for (const [value, routes] of values) {
    if (value && routes.length > 1) failures.push(`Duplicate ${field} for: ${routes.join(', ')}.`);
  }
}

function* walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    if (entry.isFile()) yield path;
  }
}

function normalizeBase(value) {
  const withLeadingSlash = value.startsWith('/') ? value : `/${value}`;
  return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
