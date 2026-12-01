import type { APIRoute } from 'astro';
import { cards, excerpt } from '../lib/cards';
import { SITE, absolute } from '../lib/site';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const GET: APIRoute = ({ site }) => {
  const items = cards.slice(0, 30).map((c) => {
    const link = absolute(`/cards/${c.slug}/`, site);
    return `<item><title>${esc(c.title)}</title><link>${link}</link><guid isPermaLink="false">${esc(c.id)}</guid><pubDate>${new Date(`${c.date}T06:00:00+09:00`).toUTCString()}</pubDate><description>${esc(excerpt(c, 200))}</description>${[c.region, ...c.themes].filter(Boolean).map((t) => `<category>${esc(t)}</category>`).join('')}</item>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${esc(SITE.name)}</title><link>${absolute('/', site)}</link><description>${esc(SITE.description)}</description><language>ja</language><atom:link href="${absolute('/feed.xml', site)}" rel="self" type="application/rss+xml"/>${items.join('')}</channel></rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
