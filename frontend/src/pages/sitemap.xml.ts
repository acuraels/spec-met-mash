import type { APIRoute } from 'astro';

import { catalog } from '../data/catalog';

const staticRoutes = ['', 'about/', 'contacts/'];

type SitemapRoute = {
  route: string;
  lastmod?: string;
};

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
  const routes: SitemapRoute[] = [
    ...staticRoutes.map((route) => ({ route })),
    { route: 'catalog/', lastmod: catalog.updatedAt },
    ...catalog.categories.map((category) => ({
      route: `catalog/${category.slug}/`,
      lastmod: catalog.updatedAt,
    })),
    ...catalog.products.map((product) => ({
      route: `catalog/${product.slug}/`,
      lastmod: catalog.updatedAt,
    })),
  ];
  const urls = routes
    .map(({ route, lastmod }) => {
      const location = new URL(`${baseUrl}${route}`, site).href;
      const modified = lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : '';
      return `  <url><loc>${escapeXml(location)}</loc>${modified}</url>`;
    })
    .join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
