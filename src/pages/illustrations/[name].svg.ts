// 表紙のイラストを、事例の地域の色に塗り替えて書き出す（ビルド時）。
// 同じイラスト×同じ色は1ファイルにまとめる。
import type { APIRoute } from 'astro';
import { cards } from '../../lib/cards';
import { cardIllustration, readIllustration } from '../../lib/illustrations';

export function getStaticPaths() {
  const seen = new Map<string, { key: string; file: string; color: string }>();
  for (const card of cards) {
    const ill = cardIllustration(card);
    if (!ill) continue;
    const name = ill.src.replace(/^\/illustrations\//, '').replace(/\.svg$/, '');
    if (!seen.has(name)) seen.set(name, { key: ill.key, file: ill.file, color: ill.color });
  }
  return [...seen].map(([name, props]) => ({ params: { name }, props }));
}

export const GET: APIRoute = ({ props }) => {
  const { key, file, color } = props as { key: string; file: string; color: string };
  return new Response(readIllustration({ key, file }, color), { headers: { 'Content-Type': 'image/svg+xml' } });
};
