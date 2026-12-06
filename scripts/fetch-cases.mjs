// 株式会社オクノテの支援実績の一覧（https://okunote.tokyo/case）を読み、data/cases.json に保存する。
// 事例ページの「日本で応用するなら」に、Notion の「関連する支援実績」で指定した実績を文字だけのカードで出すため。
// 読むだけで、okunote.tokyo には何も書き込まない。画像は取り込まない。
// 取得や読み取りに失敗したときは、前回の data/cases.json をそのまま使う（ビルドは止めない）。
import { readFile, writeFile, appendFile } from 'node:fs/promises';

const BASE = 'https://okunote.tokyo/case';
const OUT = new URL('../data/cases.json', import.meta.url);
const MAX_PAGES = 20; // ページ送りの上限（念のため）

const decode = (s) =>
  String(s)
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** 一覧ページの HTML から実績を取り出す（テスト用に export） */
export function parseCases(html) {
  const items = [];
  const re = /<a class="c-tile[^"]*" href="(https:\/\/okunote\.tokyo\/case\/\d+)\/?"[^>]*>([\s\S]*?)<\/a>/g;
  for (const [, url, inner] of html.matchAll(re)) {
    const title = decode(inner.match(/<p class="c-tile__title">([\s\S]*?)<\/p>/)?.[1] ?? '');
    const meta = decode(inner.match(/<p class="c-tile__meta">([\s\S]*?)<\/p>/)?.[1] ?? '');
    if (!title) continue;
    items.push({ url, title, categories: meta ? meta.split(/\s*\/\s*/).filter(Boolean) : [] });
  }
  return items;
}

/** ページ送りの最後の番号（無ければ 1） */
export function lastPage(html) {
  const nums = [...html.matchAll(/okunote\.tokyo\/case\/page\/(\d+)/g)].map((m) => Number(m[1]));
  return Math.min(MAX_PAGES, Math.max(1, ...nums));
}

async function summary(text) {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

const get = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'sotonote-build' }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}（${url}）`);
  return res.text();
};

async function main() {
  try {
    const first = await get(BASE);
    const pages = [first];
    for (let i = 2; i <= lastPage(first); i++) pages.push(await get(`${BASE}/page/${i}`));
    const seen = new Set();
    const cases = pages.flatMap(parseCases).filter((c) => !seen.has(c.url) && seen.add(c.url));
    if (!cases.length) throw new Error('一覧から実績を読み取れませんでした（ページの作りが変わった可能性）');
    const prev = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => null);
    if (JSON.stringify(prev?.cases) === JSON.stringify(cases)) {
      await summary(`### オクノテの支援実績：変更なし（${cases.length}件）`);
      return;
    }
    await writeFile(OUT, `${JSON.stringify({ source: BASE, fetchedAt: new Date().toISOString(), cases }, null, 2)}\n`);
    await summary(`### オクノテの支援実績：${cases.length}件を取得`);
  } catch (err) {
    await summary(`### オクノテの支援実績：取得できず、前回のデータを使います（${err.message}）`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
