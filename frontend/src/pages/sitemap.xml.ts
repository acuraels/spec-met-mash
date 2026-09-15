import type { APIRoute } from 'astro';

import { catalog } from '../data/catalog';

const staticRoutes = ['', 'catalog/', 'about/', 'contacts/'];

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export const GET: APIRoute = ({ site }) => {
  const baseUrl = import.meta.env.BASE_URL;
  const routes = [
    ...staticRoutes,
    ...catalog.categories.map((category) => `catalog/${category.slug}/`),
    ...catalog.products.map((product) => `catalog/${product.slug}/`),
  ];
  const urls = routes
    .map((route) => {
      const location = new URL(`${baseUrl}${route}`, site).href;
      return `  <url><loc>${escapeXml(location)}</loc></url>`;
    })
    .join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
