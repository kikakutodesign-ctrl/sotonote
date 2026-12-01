import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isPublishable, normalizePage, checkSchema, toSlug, dedupeSlugs, FIELDS } from './card-rules.mjs';

const base = { status: '承認済み', published: true, testData: false };

test('承認済み かつ メディア掲載 のときだけ公開', () => {
  assert.equal(isPublishable(base), true);
  assert.equal(isPublishable({ ...base, published: false }), false);
  assert.equal(isPublishable({ ...base, status: '確認待ち' }), false);
  assert.equal(isPublishable({ ...base, status: '確認待ち', published: false }), false);
  assert.equal(isPublishable({ ...base, testData: true }), false);
  assert.equal(isPublishable({ ...base, published: 'true' }), false);
  assert.equal(isPublishable(null), false);
});

const rt = (s, href) => ({ type: 'rich_text', rich_text: s ? [{ plain_text: s, href: href ?? null }] : [] });
function page(over = {}) {
  const props = {
    [FIELDS.title.name]: rt('見出し'),
    [FIELDS.status.name]: { type: 'status', status: { name: '承認済み' } },
    [FIELDS.published.name]: { type: 'checkbox', checkbox: true },
    [FIELDS.date.name]: { type: 'date', date: null },
    [FIELDS.slug.name]: rt(''),
    [FIELDS.domestic.name]: rt('関連コラム', 'https://okunote.tokyo/column/x/'),
    [FIELDS.q1.name]: rt('問いA'),
    [FIELDS.q2.name]: rt(''),
    [FIELDS.q3.name]: rt('問いC'),
    ...over,
  };
  return { id: 'abcdef12-3456-7890-abcd-ef1234567890', properties: props };
}

test('掲載日が空なら前回の日付、無ければ当日', () => {
  assert.equal(normalizePage(page(), { today: '2026-12-02' }).date, '2026-12-02');
  const previous = { 'abcdef12-3456-7890-abcd-ef1234567890': { date: '2026-11-30' } };
  assert.equal(normalizePage(page(), { previous, today: '2026-12-02' }).date, '2026-11-30');
});

test('スラッグが空や不正ならページ ID の先頭8桁', () => {
  assert.equal(normalizePage(page(), { today: 'x' }).slug, 'abcdef12');
  assert.equal(toSlug('Nordic-Lamp', 'id'), 'nordic-lamp');
  assert.equal(toSlug('日本語', 'abcdef1234'), 'abcdef12');
  assert.deepEqual(dedupeSlugs([{ id: 'a1', slug: 'x' }, { id: 'b2b2b2b2', slug: 'x' }]).map((c) => c.slug), ['x', 'x-b2b2b2']);
});

test('問いは空欄を詰め、国内の動きのリンクを拾う', () => {
  const c = normalizePage(page(), { today: 'x' });
  assert.deepEqual(c.questions, ['問いA', '問いC']);
  assert.deepEqual(c.domesticLinks, ['https://okunote.tokyo/column/x/']);
});

test('項目名が違えば報告する', () => {
  const problems = checkSchema({ タイトル: { type: 'title' } });
  assert.ok(problems.some((p) => p.includes('カード状態')));
  assert.ok(problems.some((p) => p.includes('メディア掲載')));
});

test('キャッシュの全カードが公開条件を満たす', () => {
  const { cards } = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
  for (const c of cards) assert.equal(isPublishable(c), true, c.slug);
});

test('本番のビルドではサンプルデータを使わない', () => {
  const wf = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.equal(wf.includes('SOTONOTE_SAMPLE'), false);
});
