// 株式会社オクノテのコラム一覧（https://okunote.tokyo/column）から新着を読み、data/columns.json に保存する。
// 読むだけで、okunote.tokyo には何も書き込まない。
// 取得や読み取りに失敗したときは、前回の data/columns.json をそのまま使う（ビルドは止めない）。
import { readFile, writeFile, appendFile } from 'node:fs/promises';

const URL_LIST = 'https://okunote.tokyo/column';
const OUT = new URL('../data/columns.json', import.meta.url);
const MAX = 6;

const decode = (s) =>
  String(s)
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** 一覧ページの HTML からコラムを取り出す（テスト用に export） */
export function parseColumns(html, max = MAX) {
  const items = [];
  const re = /<a class="c-list__link" href="(https:\/\/okunote\.tokyo\/column\/[^"#?]+)"[^>]*>([\s\S]*?)<\/a>/g;
  for (const m of html.matchAll(re)) {
    const [, url, inner] = m;
    const cat = inner.match(/<small class="list-cat">([\s\S]*?)<\/small>/);
    // 見出しは明朝（--f-serif）の span、抜粋は 14px の span
    const title = decode(inner.match(/<span style="[^"]*--f-serif[^"]*">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const excerpt = decode(inner.match(/<span style="[^"]*font-size:\s*14px[^"]*">([\s\S]*?)<\/span>/)?.[1] ?? '');
    if (!title) continue;
    items.push({ url, title, category: cat ? decode(cat[1]) : '', excerpt });
    if (items.length >= max) break;
  }
  return items;
}

async function summary(text) {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

async function main() {
  try {
    const res = await fetch(URL_LIST, { headers: { 'User-Agent': 'sotonote-build' }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const columns = parseColumns(await res.text());
    if (!columns.length) throw new Error('一覧からコラムを読み取れませんでした（ページの作りが変わった可能性）');
    const prev = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => null);
    if (JSON.stringify(prev?.columns) === JSON.stringify(columns)) {
      await summary(`### オクノテのコラム：変更なし（${columns.length}本）`);
      return;
    }
    await writeFile(OUT, `${JSON.stringify({ source: URL_LIST, fetchedAt: new Date().toISOString(), columns }, null, 2)}\n`);
    await summary(`### オクノテのコラム：${columns.length}本を取得`);
  } catch (err) {
    await summary(`### オクノテのコラム：取得できず、前回のデータを使います（${err.message}）`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
