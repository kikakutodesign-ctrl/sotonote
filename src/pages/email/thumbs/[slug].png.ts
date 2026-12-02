// メールの2本目以降に出す正方形のサムネイル（表示96px・2倍の192px）。表紙の図柄とイラストだけ。
import type { APIRoute } from 'astro';
import { cards, type Card } from '../../../lib/cards';
import { coverSvg } from '../../../lib/cover';
import { illustrationOf, toPng, pngResponse } from '../../../lib/email-images';

export function getStaticPaths() {
  return cards.map((card) => ({ params: { slug: card.slug }, props: { card } }));
}

export const GET: APIRoute = ({ props }) => {
  const card = (props as { card: Card }).card;
  const S = 192;
  const ill = illustrationOf(card);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
${coverSvg(card, { w: S, h: S, idPrefix: 'th', inner: true, light: Boolean(ill) })}
${ill ? `<image href="${ill}" x="14" y="14" width="${S - 28}" height="${S - 28}" preserveAspectRatio="xMidYMid meet"/>` : ''}
</svg>`;
  return pngResponse(toPng(svg, S));
};
