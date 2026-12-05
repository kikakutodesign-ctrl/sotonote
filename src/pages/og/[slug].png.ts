// 事例ごとの OGP 画像（1200×630 の PNG）をビルド時に書き出す。図柄は表紙と同じ。
import type { APIRoute } from 'astro';
import { cards, type Card } from '../../lib/cards';
import { ogSvg } from '../../lib/cover';
import { SITE } from '../../lib/site';
import { flagUri, illustrationOf, plateBackground, toPng, pngResponse } from '../../lib/email-images';

export function getStaticPaths() {
  return cards.map((card) => ({ params: { slug: card.slug }, props: { card } }));
}

export const GET: APIRoute = ({ props }) => {
  const card = (props as { card: Card }).card;
  const name = card.countries[0] || card.region || '';
  const svg = ogSvg(card, { flag: flagUri(name), countryName: name, siteName: SITE.name, illustration: illustrationOf(card), background: plateBackground(card, 1200, 630) });
  return pngResponse(toPng(svg, 1200));
};
