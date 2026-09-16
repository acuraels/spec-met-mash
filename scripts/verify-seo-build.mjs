import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const catalogDirectory = join(process.cwd(), 'frontend', 'dist', 'catalog');
const categorySlugs = new Set([
  'kotelnye-truby',
  'besshovnye-truby',
  'listovoy-prokat',
  'sortovoy-metalloprokat',
  'krany-i-klapany',
  'oborudovanie',
  'svarochnye-materialy',
]);
const sitemap = readFileSync(join(process.cwd(), 'frontend', 'dist', 'sitemap.xml'), 'utf8');
const robots = readFileSync(join(process.cwd(), 'frontend', 'dist', 'robots.txt'), 'utf8');
const pages = readdirSync(catalogDirectory, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const html = readFileSync(join(catalogDirectory, entry.name, 'index.html'), 'utf8');
    return {
      slug: entry.name,
      title: capture(html, /<title>(.*?)<\/title>/s),
      description: capture(html, /<meta name="description" content="(.*?)"/s),
      h1Count: html.match(/<h1(?:\s|>)/g)?.length ?? 0,
    };
  });

const errors = [];
const productPages = pages.filter(({ slug }) => !categorySlugs.has(slug));
const categoryPages = pages.filter(({ slug }) => categorySlugs.has(slug));

if (categoryPages.length !== categorySlugs.size) {
  errors.push(`Expected ${categorySlugs.size} category pages, found ${categoryPages.length}.`);
}

if (!robots.includes('Sitemap:') || !robots.includes('/sitemap.xml')) {
  errors.push('robots.txt does not reference sitemap.xml.');
}

for (const page of pages) {
  if (!page.title) errors.push(`${page.slug}: missing title.`);
  if (!page.description) errors.push(`${page.slug}: missing meta description.`);
  if (page.h1Count !== 1) errors.push(`${page.slug}: expected one H1, found ${page.h1Count}.`);
  if (!sitemap.includes(`/catalog/${page.slug}/`)) errors.push(`${page.slug}: missing from sitemap.`);
}

for (const page of productPages) {
  if (!page.title.includes('купить в Екатеринбурге — цена, наличие | СПЕЦМЕТМАШ')) {
    errors.push(`${page.slug}: product title does not match the SEO template.`);
  }

  const html = readFileSync(join(catalogDirectory, page.slug, 'index.html'), 'utf8');
  if (!html.includes('"@type":"Product"') || !html.includes('"sku":') || !html.includes('"brand":')) {
    errors.push(`${page.slug}: incomplete Product structured data.`);
  }
}

findDuplicates(pages, 'title', errors);
findDuplicates(pages, 'description', errors);

if (errors.length > 0) {
  throw new Error(`SEO build verification failed:\n- ${errors.join('\n- ')}`);
}

console.log(`SEO build verified: ${productPages.length} product pages, ${categoryPages.length} category pages.`);

function capture(value, pattern) {
  return value.match(pattern)?.[1]?.trim() ?? '';
}

function findDuplicates(items, field, errors) {
  const values = new Map();

  for (const item of items) {
    const slugs = values.get(item[field]) ?? [];
    slugs.push(item.slug);
    values.set(item[field], slugs);
  }

  for (const [value, slugs] of values) {
    if (value && slugs.length > 1) {
      errors.push(`Duplicate ${field} for: ${slugs.join(', ')}.`);
    }
  }
}
