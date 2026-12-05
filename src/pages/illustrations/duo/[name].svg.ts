// 事例の図版に使うイラストの2色版（墨〜紙の濃淡＋差し色）を書き出す（ビルド時）。
import type { APIRoute } from 'astro';
import { cards } from '../../../lib/cards';
import { plateIllustration, readDuotone, type Tone } from '../../../lib/plate';

export function getStaticPaths() {
  const seen = new Map<string, { key: string; file: string; tone: Tone }>();
  for (const card of cards) {
    const ill = plateIllustration(card);
    if (!ill) continue;
    const name = `${ill.id}-${ill.tone}`;
    if (!seen.has(name)) seen.set(name, { key: ill.key, file: ill.file, tone: ill.tone });
  }
  return [...seen].map(([name, props]) => ({ params: { name }, props }));
}

export const GET: APIRoute = ({ props }) => {
  const { key, file, tone } = props as { key: string; file: string; tone: Tone };
  return new Response(readDuotone(key, file, tone), { headers: { 'Content-Type': 'image/svg+xml' } });
};
