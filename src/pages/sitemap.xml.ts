import type { APIRoute } from 'astro';
import { cards, TAG_KINDS, tagValues, MIN_TAG_CARDS, tagPath } from '../lib/cards';
import { features } from '../lib/data';
import { absolute } from '../lib/site';

export const GET: APIRoute = ({ site }) => {
  const latest = cards[0]?.date;
  const entries: { path: string; lastmod?: string }[] = [
    { path: '/', lastmod: latest },
    { path: '/cards/', lastmod: latest },
    { path: '/features/' },
    { path: '/events/' },
    { path: '/about/' },
    ...cards.map((c) => ({ path: `/cards/${c.slug}/`, lastmod: c.date })),
    ...features().map((f) => ({ path: `/features/${f.slug}/`, lastmod: f.date })),
    ...TAG_KINDS.flatMap((k) => tagValues(k.key).filter((v) => v.count >= MIN_TAG_CARDS).map((v) => ({ path: tagPath(k.key, v.value) }))),
  ];
  const body = entries
    .map((e) => `<url><loc>${absolute(e.path, site)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}</url>`)
    .join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
