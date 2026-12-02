// 事例ごとの OGP 画像（1200×630 の PNG）をビルド時に書き出す。図柄は表紙と同じ。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import type { APIRoute } from 'astro';
import { cards, type Card } from '../../lib/cards';
import { ogSvg } from '../../lib/cover';
import { countryCode } from '../../lib/countries';
import { SITE } from '../../lib/site';
import { cardIllustration, illustrationDataUri } from '../../lib/illustrations';

const FONT = join(process.cwd(), 'assets/fonts/NotoSansJP-Bold-subset.ttf');

export function getStaticPaths() {
  return cards.map((card) => ({ params: { slug: card.slug }, props: { card } }));
}

function flagUri(name: string) {
  const code = countryCode(name);
  if (!code) return null;
  const svg = readFileSync(join(process.cwd(), 'node_modules/flag-icons/flags/4x3', `${code}.svg`));
  return `data:image/svg+xml;base64,${svg.toString('base64')}`;
}

export const GET: APIRoute = ({ props }) => {
  const card = (props as { card: Card }).card;
  const name = card.countries[0] || card.region || '';
  const ill = cardIllustration(card);
  const illustration = ill ? illustrationDataUri(ill, ill.color) : null;
  const svg = ogSvg(card, { flag: flagUri(name), countryName: name, siteName: SITE.name, illustration });
  const png = new Resvg(svg, {
    font: { fontFiles: [FONT], loadSystemFonts: false, defaultFontFamily: 'Noto Sans JP' },
    fitTo: { mode: 'width', value: 1200 },
  })
    .render()
    .asPng();
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
};
