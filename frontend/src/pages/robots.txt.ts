import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) => {
  const sitemapUrl = new URL(`${import.meta.env.BASE_URL}sitemap.xml`, site);
  const isIndexable = process.env.SITE_INDEXABLE !== 'false';
  const body = isIndexable
    ? `User-agent: *\nAllow: /\nSitemap: ${sitemapUrl.href}\n`
    : 'User-agent: *\nAllow: /\n';

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
