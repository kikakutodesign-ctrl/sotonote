// メールの1本目に大きく出す画像（1200×630）。表紙の図柄に、事例名と国旗だけを載せる（カード見出しは入れない）。
import type { APIRoute } from 'astro';
import { cards, type Card } from '../../../lib/cards';
import { ogSvg } from '../../../lib/cover';
import { SITE } from '../../../lib/site';
import { flagUri, illustrationOf, plateBackground, shortCaseName, toPng, pngResponse } from '../../../lib/email-images';

export function getStaticPaths() {
  return cards.map((card) => ({ params: { slug: card.slug }, props: { card } }));
}

export const GET: APIRoute = ({ props }) => {
  const card = (props as { card: Card }).card;
  const name = card.countries[0] || card.region || '';
  const svg = ogSvg({ ...card, title: shortCaseName(card) }, { flag: flagUri(name), countryName: name, siteName: SITE.name, illustration: illustrationOf(card), background: plateBackground(card, 1200, 630) });
  return pngResponse(toPng(svg, 1200));
};
