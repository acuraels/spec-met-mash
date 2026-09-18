import type { APIRoute } from 'astro';

import { siteConfig } from '../config/site';

export const GET: APIRoute = ({ site }) => {
  const baseUrl = new URL(import.meta.env.BASE_URL, site);
  const manifest = {
    name: `${siteConfig.name} — металлопрокат и трубная продукция`,
    short_name: siteConfig.name,
    description: siteConfig.description,
    lang: siteConfig.language,
    start_url: baseUrl.pathname,
    scope: baseUrl.pathname,
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0b0c0d',
    icons: [{
      src: new URL(`${import.meta.env.BASE_URL}${siteConfig.logoFile}`, site).pathname,
      sizes: '1240x1240',
      type: 'image/png',
      purpose: 'any',
    }],
  };

  return new Response(JSON.stringify(manifest), {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
    },
  });
};
