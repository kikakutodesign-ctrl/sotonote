// メール用の国旗（表示 19×14px・2倍の 38×28px の PNG）。サイトで使う国旗と同じ flag-icons から作る。
import type { APIRoute } from 'astro';
import { COUNTRIES } from '../../../lib/countries';
import { flagSvg, toPng, pngResponse } from '../../../lib/email-images';

export function getStaticPaths() {
  return [...new Set(Object.values(COUNTRIES).map((c) => c.code))].map((code) => ({ params: { code } }));
}

export const GET: APIRoute = ({ params }) => {
  const svg = flagSvg(String(params.code)).toString('utf8').replace(/<svg\b([^>]*)>/, (m, a) => `<svg${a.replace(/\s(?:width|height)="[^"]*"/g, '')} width="38" height="28" preserveAspectRatio="none">`);
  return pngResponse(toPng(svg, 38));
};
