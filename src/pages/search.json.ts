// 検索・保存ページ用の索引（公開中の事例だけ。ビルド時に作る静的ファイル）
import type { APIRoute } from 'astro';
import { cards } from '../lib/cards';
import { indexEntry } from '../lib/explore';

export const GET: APIRoute = () =>
  new Response(JSON.stringify(cards.map(indexEntry)), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
