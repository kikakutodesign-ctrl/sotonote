// Notion の情報ソース管理DB から、公開してよいカードだけを読み出して data/cards.json に保存する。
// 失敗したときは cards.json を書き換えずに終了コード 0 で終える（前回のデータでビルドを続けるため）。
// トークンは環境変数（GitHub Secrets）から読む。ログに値を出さない。
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { FIELDS, OPTIONAL_FIELDS, APPROVED_STATUS, checkSchema, isPublishable, normalizePage, dedupeSlugs } from './card-rules.mjs';

const CACHE = new URL('../data/cards.json', import.meta.url);
const API = 'https://api.notion.com/v1';
const NOTION_VERSION = '2025-09-03';

const token = process.env.NOTION_TOKEN;
const dataSourceId = process.env.NOTION_DATA_SOURCE_ID;

async function summary(lines) {
  const text = lines.join('\n');
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

async function notion(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Notion API ${res.status}: ${detail.slice(0, 300)}`);
  }
  return res.json();
}

async function readCache() {
  try {
    return JSON.parse(await readFile(CACHE, 'utf8'));
  } catch {
    return { source: 'none', cards: [] };
  }
}

function todayJST() {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

async function main() {
  if (!token || !dataSourceId) {
    await summary(['### Notion 取得：スキップ', 'NOTION_TOKEN または NOTION_DATA_SOURCE_ID が未登録のため、data/cards.json をそのまま使います。']);
    return;
  }

  const cache = await readCache();
  const previous = Object.fromEntries((cache.cards || []).map((c) => [c.id, c]));

  const ds = await notion(`/data_sources/${dataSourceId}`);
  const problems = checkSchema(ds.properties || {});
  if (problems.length) {
    await summary(['### Notion 取得：中止（項目名の不一致）', '推測で読み替えず、前回のデータでビルドします。DB の項目を確認してください。', ...problems.map((p) => `- ${p}`)]);
    return;
  }

  const filters = [
    { property: FIELDS.status.name, status: { equals: APPROVED_STATUS } },
    { property: FIELDS.published.name, checkbox: { equals: true } },
  ];
  if (ds.properties[OPTIONAL_FIELDS.testData.name]?.type === 'checkbox') {
    filters.push({ property: OPTIONAL_FIELDS.testData.name, checkbox: { equals: false } });
  }

  const pages = [];
  let cursor;
  do {
    const res = await notion(`/data_sources/${dataSourceId}/query`, {
      filter: { and: filters },
      page_size: 100,
      start_cursor: cursor,
    });
    pages.push(...res.results.filter((r) => r.object === 'page' && !r.in_trash && !r.archived));
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);

  const today = todayJST();
  // API の絞り込みに加えて、こちらでも公開条件を確かめる（二重の確認）
  const cards = dedupeSlugs(
    pages
      .map((p) => normalizePage(p, { previous, today, onSkip: (url, why) => console.warn(`SNS埋め込みを飛ばしました（${why}）：${url}`) }))
      .filter(isPublishable)
      .filter((c) => c.title)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug))),
  );

  // 中身が前回と同じなら書き換えない（取得時刻だけのコミットを毎日増やさない）
  if (cache.source === 'notion' && JSON.stringify(cache.cards) === JSON.stringify(cards)) {
    await summary([`### Notion 取得：成功（変更なし）`, `公開対象の事例：${cards.length} 件`]);
    return;
  }
  await writeFile(CACHE,`${JSON.stringify({ source: 'notion', fetchedAt: new Date().toISOString(), cards }, null, 2)}\n`);
  await summary([`### Notion 取得：成功`, `公開対象の事例：${cards.length} 件（取得 ${pages.length} 件）`]);
}

main().catch(async (err) => {
  await summary(['### Notion 取得：失敗', '前回の data/cards.json でビルドを続けます。', `理由：${String(err.message).replace(token || '\u0000', '***')}`]);
  process.exitCode = 0;
});
