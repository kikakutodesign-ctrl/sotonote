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

import { pickIssue, buildEmail } from './newsletter.mjs';

test('ニュースレター：直近7日・未送信・公開条件を満たす記事だけ', () => {
  const ok = { status: '承認済み', published: true, testData: false, title: 't', application: 'a', region: '北欧', industries: [], slug: 's' };
  const cards = [
    { ...ok, id: 'a', date: '2026-12-04' },
    { ...ok, id: 'b', date: '2026-11-28' },
    { ...ok, id: 'c', date: '2026-11-27' }, // 8日前
    { ...ok, id: 'd', date: '2026-12-03', published: false },
    { ...ok, id: 'e', date: '2026-12-02' },
    { ...ok, id: 'f', date: '2026-12-05' }, // 未来
  ];
  const picked = pickIssue(cards, { today: '2026-12-04', sentIds: ['e'] }).map((c) => c.id);
  assert.deepEqual(picked, ['a', 'b']);
});

test('ニュースレター：配信停止のリンクと運営者の表示がある', () => {
  const c = { id: 'a', slug: 's', title: '<見出し>', application: '本文', region: '北欧', industries: ['木工'], date: '2026-12-04' };
  const m = buildEmail([c], { today: '2026-12-04' });
  assert.ok(m.html.includes('[unsubscribe]') && m.text.includes('[unsubscribe]'));
  assert.ok(m.html.includes('株式会社オクノテ') && m.html.includes('西五反田'));
  assert.ok(m.html.includes('&lt;見出し&gt;'));
});

import { parseTeamFlow, OPTIONAL_FIELDS } from './card-rules.mjs';
import { countryCode, areaOf, countrySlug, COUNTRIES } from './countries.mjs';

test('座組図：「｜」で役割と名前に分け、ない行は役割なし、空行は飛ばす', () => {
  assert.deepEqual(parseTeamFlow('発注｜SNCF（仏国鉄）\n\n  デザイン｜ジャン・クヴルール \nマックス・ラム\n｜\n'), [
    { role: '発注', name: 'SNCF（仏国鉄）' },
    { role: 'デザイン', name: 'ジャン・クヴルール' },
    { role: '', name: 'マックス・ラム' },
  ]);
  assert.deepEqual(parseTeamFlow(''), []);
  assert.deepEqual(parseTeamFlow(undefined), []);
  assert.deepEqual(parseTeamFlow('素材｜A｜B'), [{ role: '素材', name: 'A｜B' }]);
});

test('国・座組図が空でも、今までどおり読めて公開条件も変わらない', () => {
  const c = normalizePage(page(), { today: '2026-12-02' });
  assert.deepEqual(c.countries, []);
  assert.deepEqual(c.teamFlow, []);
  assert.equal(isPublishable(c), true);
  const filled = normalizePage(
    page({
      [OPTIONAL_FIELDS.countries.name]: { type: 'multi_select', multi_select: [{ name: 'イタリア' }, { name: 'イギリス' }] },
      [OPTIONAL_FIELDS.teamFlow.name]: rt('発注｜在英イタリア大使館\n出口｜ABASK'),
    }),
    { today: 'x' },
  );
  assert.deepEqual(filled.countries, ['イタリア', 'イギリス']);
  assert.equal(filled.teamFlow.length, 2);
  // 項目が無くても checkSchema は止めない（任意項目）
  assert.ok(!checkSchema({}).some((p) => p.includes('「国」') || p.includes('座組図')));
});

test('国名 → 国コード：「その他」と未登録の国はコードなし', () => {
  assert.equal(countryCode('イタリア'), 'it');
  assert.equal(countryCode('イギリス'), 'gb');
  assert.equal(countryCode('アメリカ'), 'us');
  assert.equal(countryCode('台湾'), 'tw');
  assert.equal(countryCode('その他'), null);
  assert.equal(countryCode('ペルー'), null);
  assert.equal(countryCode(''), null);
  assert.equal(areaOf('ペルー'), 'その他');
  assert.equal(countrySlug('その他'), 'other');
  assert.equal(Object.keys(COUNTRIES).length, 21); // Notion の選択肢22件から「その他」を除いた数
  for (const { code } of Object.values(COUNTRIES)) assert.match(code, /^[a-z]{2}$/);
});

// ---- 表紙のイラスト ----
import { illustrationOf, assignIllustrations, recolor, loadLibrary } from './illustrations.mjs';

test('イラスト：合う種類のフォルダと common から選び、同じ事例には同じものを当てる', () => {
  const lib = { weave: ['a.svg', 'b.svg'], common: ['c.svg'], wood: [] };
  const knit = { slug: 'knit-1', materials: ['織り・編み'], industries: [] };
  const wood = { slug: 'wood-1', materials: [], industries: ['木工'] };
  const a = illustrationOf(knit, lib);
  assert.ok(['weave', 'common'].includes(a.key));
  assert.deepEqual(illustrationOf(knit, lib), a);
  assert.equal(illustrationOf(wood, lib).key, 'common');
  assert.equal(illustrationOf(wood, lib).file, 'c.svg');
  assert.equal(illustrationOf(wood, { common: [] }), null);
  assert.equal(illustrationOf(wood, {}), null);
});

test('イラスト：差し色を置き換え、危ない要素と外部参照を外す', () => {
  const src = '<?xml version="1.0"?><svg width="800" height="600" viewBox="0 0 800 600" onload="x()"><script>x()</script><rect fill="#6C63FF"/><image href="https://example.com/a.png"/><use href="#p"/></svg>';
  const out = recolor(src, '#2f4a68');
  assert.match(out, /^<svg viewBox="0 0 800 600">/);
  assert.match(out, /fill="#2f4a68"/);
  assert.doesNotMatch(out, /script|onload|example\.com|width=|6c63ff/i);
  assert.match(out, /href="#p"/);
});

test('イラスト：フォルダが無くても空の一覧になる', () => {
  const lib = loadLibrary(new URL('./no-such-dir/', import.meta.url));
  assert.ok(Object.values(lib).every((v) => Array.isArray(v) && v.length === 0));
});

test('イラスト：全事例に割り当てるとき、同じ絵に偏らず、事例が増えても既存の事例の絵は変わらない', () => {
  const lib = { dots: ['d.svg'], common: ['c1.svg', 'c2.svg', 'c3.svg'] };
  const mk = (n, date) => ({ slug: `s${n}`, date, materials: ['再生素材'], industries: [] });
  const cards = [1, 2, 3, 4].map((n) => mk(n, `2026-01-0${n}`));
  const m = assignIllustrations(cards, lib);
  assert.equal(new Set([...m.values()].map((v) => v.id)).size, 4);
  const m2 = assignIllustrations([...cards, mk(9, '2026-02-01')], lib);
  for (const c of cards) assert.equal(m2.get(c.slug).id, m.get(c.slug).id);
});

// ---- オクノテのコラム一覧の読み取り ----
import { parseColumns } from './fetch-columns.mjs';

test('コラム：一覧の HTML から見出し・分類・URL を読み、上限で止める', () => {
  const item = (slug, t) => `<li class="reveal"><a class="c-list__link" href="https://okunote.tokyo/column/${slug}" style="align-items:flex-start"><span style="display:flex"><small class="list-cat">BRAND STRATEGY</small><span style="font-family:var(--f-serif);font-size:20px">${t}</span><span style="font-size:14px;color:var(--c-ink-2)">抜粋&amp;続き</span></span><span class="c-arrow">→</span></a></li>`;
  const html = item('a', '見出しA') + item('b', '見出し&#12354;B') + '<a class="c-list__link" href="https://example.com/x">外部</a>' + item('c', 'C');
  const cols = parseColumns(html, 2);
  assert.equal(cols.length, 2);
  assert.deepEqual(cols[0], { url: 'https://okunote.tokyo/column/a', title: '見出しA', category: 'BRAND STRATEGY', excerpt: '抜粋&続き' });
  assert.equal(cols[1].title, '見出しあB');
  assert.deepEqual(parseColumns('<p>なし</p>'), []);
});

import { parseEmbedUrl, parseEmbeds, embedFrameSrc } from './embeds.mjs';

test('SNS埋め込み：対応する5つの SNS の URL だけを受け取る', () => {
  assert.deepEqual(parseEmbedUrl('https://www.instagram.com/p/C1a2B3c4D5e/?igsh=xyz'), { platform: 'instagram', id: 'C1a2B3c4D5e', kind: 'p', url: 'https://www.instagram.com/p/C1a2B3c4D5e/' });
  assert.equal(parseEmbedUrl('https://www.instagram.com/materdesign/reel/DAbcdEFgh12/').id, 'DAbcdEFgh12');
  assert.equal(parseEmbedUrl('https://youtu.be/dQw4w9WgXcQ?t=10').id, 'dQw4w9WgXcQ');
  assert.equal(parseEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x').id, 'dQw4w9WgXcQ');
  assert.equal(parseEmbedUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ').id, 'dQw4w9WgXcQ');
  assert.deepEqual(parseEmbedUrl('https://twitter.com/SNCF/status/1234567890123456789?s=20'), { platform: 'x', id: '1234567890123456789', user: 'SNCF', url: 'https://x.com/SNCF/status/1234567890123456789' });
  assert.equal(parseEmbedUrl('https://vimeo.com/123456789/abcdef1234').hash, 'abcdef1234');
  assert.equal(parseEmbedUrl('https://www.linkedin.com/posts/mater-design_coffee-activity-7123456789012345678-AbCd').id, 'urn:li:activity:7123456789012345678');
  assert.equal(parseEmbedUrl('https://www.linkedin.com/feed/update/urn:li:share:7123456789012345678/').id, 'urn:li:share:7123456789012345678');
  // 対応外・形の崩れたもの
  for (const bad of ['', 'not a url', 'javascript:alert(1)', 'https://www.instagram.com/materdesign/', 'https://evil.example/instagram.com/p/abc', 'https://www.youtube.com/watch?v=short', 'https://x.com/home', 'https://www.facebook.com/x/posts/1', 'https://instagram.com.evil.example/p/C1a2B3c4D5e/']) {
    assert.equal(parseEmbedUrl(bad), null, bad);
  }
});

test('SNS埋め込み：1行1件、「｜」の後ろは発信者。重複は1件、上限は3件', () => {
  const skipped = [];
  const list = parseEmbeds(
    ['https://youtu.be/dQw4w9WgXcQ｜Mater 公式', '', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://example.com/x', 'https://vimeo.com/123456', 'https://x.com/a/status/123456', 'https://www.instagram.com/p/AAAAAA/'].join('\n'),
    { onSkip: (u, why) => skipped.push(why) },
  );
  assert.deepEqual(list.map((e) => e.platform), ['youtube', 'vimeo', 'x']);
  assert.equal(list[0].by, 'Mater 公式');
  assert.equal(list[1].by, '');
  assert.deepEqual(skipped, ['対応していない URL', '1事例3件まで']);
  assert.deepEqual(parseEmbeds(''), []);
  assert.deepEqual(parseEmbeds(undefined), []);
});

test('SNS埋め込み：読み込み先は id から組み立てる（YouTube は Cookie を抑えたドメイン）', () => {
  assert.equal(embedFrameSrc(parseEmbedUrl('https://youtu.be/dQw4w9WgXcQ')), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
  assert.equal(embedFrameSrc(parseEmbedUrl('https://vimeo.com/123456789')), 'https://player.vimeo.com/video/123456789?dnt=1');
  assert.equal(embedFrameSrc(parseEmbedUrl('https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/')), 'https://www.linkedin.com/embed/feed/update/urn:li:activity:7123456789012345678');
  assert.equal(embedFrameSrc(parseEmbedUrl('https://www.instagram.com/p/C1a2B3c4D5e/')), null);
});

test('SNS埋め込み：Notion の項目から読み、無ければ空', () => {
  const withEmbeds = normalizePage(page({ 'SNS埋め込み': rt('https://youtu.be/dQw4w9WgXcQ｜公式') }), { today: '2026-12-02' });
  assert.equal(withEmbeds.embeds.length, 1);
  assert.equal(normalizePage(page(), { today: '2026-12-02' }).embeds.length, 0);
});
