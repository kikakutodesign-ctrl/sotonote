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

import { pickIssue, pickPending, buildEmail, subjectFor, excerptOf, labelOf, campaignPlan, campaignFields, isSuccess, checkRecipients, scheduleFor, sendyDateTime, nextState, revertIssue, NEWSLETTER_START, SENDER } from './newsletter.mjs';

const nlCard = (over = {}) => ({ status: '承認済み', published: true, testData: false, title: '見出し前半　見出し後半', caseName: '事例', breakdown: '起点：A社が新しい取り組みを始めた。\n座組：B', application: '応用の本文', region: '北欧', countries: [], industries: ['木工'], slug: over.id || 's', date: '2026-12-02', ...over });

test('ニュースレター：未送信・公開条件・配信開始日〜今日の記事だけ。未来の記事は入らない', () => {
  const cards = [
    nlCard({ id: 'a', date: '2026-12-04' }),
    nlCard({ id: 'b', date: '2026-12-01' }), // 配信開始日ちょうど
    nlCard({ id: 'c', date: '2026-11-30' }), // 配信開始日より前
    nlCard({ id: 'd', date: '2026-12-03', published: false }),
    nlCard({ id: 'e', date: '2026-12-02' }), // 送信済み
    nlCard({ id: 'f', date: '2026-12-05' }), // 未来
    nlCard({ id: 'g', date: '2026-12-03', status: '確認待ち' }),
    nlCard({ id: 'h', date: '2026-12-03', testData: true }),
  ];
  assert.equal(NEWSLETTER_START, '2026-12-01');
  assert.deepEqual(pickIssue(cards, { today: '2026-12-04', sentIds: ['e'] }).map((c) => c.id), ['a', 'b']);
});

test('ニュースレター：同じ日に12本出たら、1週目に10本、2週目に残り2本（7日を過ぎても繰り越す）', () => {
  const cards = Array.from({ length: 12 }, (_, i) => nlCard({ id: `k${String(i).padStart(2, '0')}`, date: '2026-12-02' }));
  const w1 = pickIssue(cards, { today: '2026-12-04' });
  assert.equal(w1.length, 10);
  const w2 = pickIssue(cards, { today: '2026-12-11', sentIds: w1.map((c) => c.id) });
  assert.deepEqual(w2.map((c) => c.id), ['k10', 'k11']);
  assert.equal(pickIssue(cards, { today: '2026-12-18', sentIds: [...w1, ...w2].map((c) => c.id) }).length, 0);
});

test('ニュースレター：金曜は木曜の組み合わせを使い、その後に外れた記事・送信済みは落とす', () => {
  const cards = [nlCard({ id: 'a' }), nlCard({ id: 'b', published: false }), nlCard({ id: 'c' }), nlCard({ id: 'new', date: '2026-12-04' })];
  assert.deepEqual(pickPending(cards, { decidedOn: '2026-12-03', ids: ['a', 'b', 'c', 'gone'] }, { sentIds: ['c'] }).map((c) => c.id), ['a']);
  assert.deepEqual(pickPending(cards, null), []);
});

test('ニュースレター：抜粋は「起点」の本文。無ければ「日本で応用するなら」で、空にならない', () => {
  assert.equal(excerptOf(nlCard()), 'A社が新しい取り組みを始めた。');
  assert.equal(excerptOf(nlCard({ breakdown: '起点：X社が発表した（媒体による。原文は未確認）。続き' })), 'X社が発表した。続き');
  assert.equal(excerptOf(nlCard({ breakdown: '座組：だけ' })), '応用の本文');
  assert.ok(excerptOf(nlCard({ breakdown: '', application: '' })).startsWith('見出し前半'));
  const long = excerptOf(nlCard({ breakdown: `起点：${'あ'.repeat(60)}。${'い'.repeat(60)}。` }));
  assert.equal(long, `${'あ'.repeat(60)}。`);
  assert.ok(excerptOf(nlCard({ breakdown: `起点：${'う'.repeat(150)}` })).length <= 100);
});

test('ニュースレター：ラベルは主な国＋業種1つ、国が無ければ国・地域', () => {
  assert.deepEqual(labelOf(nlCard({ countries: ['メキシコ', 'アメリカ'], industries: ['工芸', '繊維'] })), { country: 'メキシコ', code: 'mx', text: 'メキシコ／工芸' });
  assert.deepEqual(labelOf(nlCard({ countries: [], region: 'その他', industries: [] })), { country: 'その他', code: null, text: 'その他' });
});

test('ニュースレター：件名は見出しの前半。28字を超えるときだけ読点で切り、「…」を使わない', () => {
  assert.equal(subjectFor([nlCard({ title: '航空会社の新客室に、230人超の手刺繍タグ　自国の工芸を「部材」として組み込む' }), nlCard()]), '【ソトノテ】航空会社の新客室に、230人超の手刺繍タグ ほか1本');
  assert.equal(subjectFor([nlCard({ title: 'デザイナーが職人の工房に10日間滞在し、廃材の硬木で椅子37脚' })]), '【ソトノテ】デザイナーが職人の工房に10日間滞在し'); // 31字なので読点で切る
  assert.equal(subjectFor([nlCard({ title: `${'あ'.repeat(20)}、${'い'.repeat(20)}` })]), `【ソトノテ】${'あ'.repeat(20)}`);
  assert.equal(subjectFor([nlCard({ title: 'あ'.repeat(40) })]), `【ソトノテ】${'あ'.repeat(40)}`);
  // 実際のカードすべてで「…」が入らない
  const { cards } = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
  for (const c of cards) assert.ok(!subjectFor([c, c]).includes('…'), c.slug);
});

const jst = (iso) => new Date(`${iso}+09:00`);
const mailOf = { title: 't', subject: 's', text: 'x', html: '<p>x</p>' };

test('ニュースレター：予約は木曜の実行から見て翌日（金曜）7:00am、分は5の倍数。年末年始もずれない', () => {
  assert.equal(scheduleFor(jst('2026-12-10T12:07:00')).text, 'December 11, 2026 7:00am');
  assert.equal(scheduleFor(jst('2026-12-10T18:07:00')).text, 'December 11, 2026 7:00am');
  assert.equal(scheduleFor(jst('2026-12-31T18:07:00')).text, 'January 1, 2027 7:00am');
  assert.equal(scheduleFor(jst('2026-12-31T18:07:00')).date, '2027-01-01');
  assert.equal(scheduleFor(jst('2026-12-10T23:59:00')).date, '2026-12-11'); // 木曜の深夜でも翌日
  assert.equal(scheduleFor(jst('2026-12-11T00:17:00')).text, 'December 11, 2026 7:00am'); // 遅れて金曜の未明に動いたとき
  assert.equal(scheduleFor(jst('2026-12-11T06:45:00')), null); // 遅れすぎ（間に合わない）
  assert.equal(scheduleFor(jst('2026-12-12T09:00:00')), null); // 木・金以外
  // 手動で時刻を指定：5分刻みに切り上げ。15分より先でなければ予約しない
  assert.equal(scheduleFor(jst('2026-12-05T10:00:00'), '2026-12-05 13:02').text, 'December 5, 2026 1:05pm');
  assert.equal(scheduleFor(jst('2026-12-05T10:00:00'), '2026-12-05 10:10'), null);
  assert.equal(scheduleFor(jst('2026-12-05T10:00:00'), 'あした'), null);
  assert.equal(sendyDateTime('2026-12-31', 23, 58).text, 'January 1, 2027 12:00am');
  for (const m of [0, 1, 7, 33, 55]) assert.equal(sendyDateTime('2026-12-11', 7, m).minute % 5, 0);
});

test('ニュースレター：宛先が 0 件・上限以上・オクノテ本体のリストなら作らない', () => {
  assert.equal(checkRecipients({ listId: 'L', count: 2 }).ok, true);
  assert.equal(checkRecipients({ listId: 'L', count: 0 }).ok, false);
  assert.equal(checkRecipients({ listId: 'L', count: 100 }).ok, false); // 既定の上限 100
  assert.equal(checkRecipients({ listId: 'L', count: 1932 }).ok, false);
  assert.equal(checkRecipients({ listId: 'L', count: 150, max: 200 }).ok, true); // 変数で上限を変えられる
  assert.equal(checkRecipients({ listId: 'L', count: null }).ok, false); // 件数が取れない
  assert.equal(checkRecipients({ listId: '', count: 2 }).ok, false); // Secret 未登録
  assert.equal(checkRecipients({ listId: 'SDsU4xxxxxxxx', count: 2 }).ok, false); // オクノテ本体のリスト
  // 送信の処理は、件数の確認より前にキャンペーン作成の API を呼ばない
  const src = readFileSync(new URL('./send-newsletter.mjs', import.meta.url), 'utf8');
  const tail = src.slice(src.indexOf('// ② 本番'));
  assert.ok(tail.indexOf('checkRecipients') < tail.indexOf('/api/campaigns/create.php'));
});

test('ニュースレター：NEWSLETTER_HOLD=true なら send_campaign=0 で予約時刻を渡さない。予約は「Campaign scheduled」だけ成功', () => {
  const at = scheduleFor(jst('2026-12-10T18:07:00'));
  const held = campaignPlan({ mode: 'schedule', hold: true, listId: 'L', at });
  const f = campaignFields(held, mailOf);
  assert.equal(f.send_campaign, '0');
  assert.equal(f.brand_id, '1');
  assert.equal(f.schedule_date_time, undefined);
  assert.equal(f.schedule_timezone, undefined);
  assert.equal(isSuccess(held, 'Campaign created'), true);

  const plan = campaignPlan({ mode: 'schedule', hold: false, listId: 'L', at });
  const g = campaignFields(plan, mailOf);
  assert.equal(g.send_campaign, '1');
  assert.equal(g.list_ids, 'L');
  assert.equal(g.schedule_date_time, 'December 11, 2026 7:00am');
  assert.equal(g.schedule_timezone, 'Asia/Tokyo');
  assert.equal(g.track_opens, '1');
  assert.equal(g.track_clicks, '1');
  assert.equal(isSuccess(plan, 'Campaign scheduled'), true);
  for (const a of ['Campaign created', 'Campaign created and now sending', 'Invalid API key', 'List ID(s) not passed', '']) assert.equal(isSuccess(plan, a), false, a);
  assert.equal(campaignPlan({ mode: 'schedule', listId: 'L', at: null }).sendCampaign, null); // 時刻が決まらなければ作らない
});

test('ニュースレター：テスト送信は記録を変えない。予約できたら送信済みとして記録し、取り消した号は戻せる', () => {
  const items = [nlCard({ id: 'a' }), nlCard({ id: 'b' })];
  const state = { sentIds: ['x'], issues: [] };
  const test = campaignPlan({ mode: 'test', testListId: 'T' });
  assert.equal(test.listId, 'T');
  assert.equal(test.subjectPrefix, '【テスト】');
  assert.deepEqual(nextState(state, { plan: test, items, issueDate: '2026-12-11', title: 't', subject: 's', done: true }), state);
  assert.equal(campaignPlan({ mode: 'test', testListId: '' }).sendCampaign, null); // 未登録なら送らない

  const held = campaignPlan({ mode: 'schedule', hold: true, listId: 'L', at: scheduleFor(jst('2026-12-10T18:07:00')) });
  assert.deepEqual(nextState(state, { plan: held, items, issueDate: '2026-12-11', title: 't', subject: 's', done: true }).sentIds, ['x']);

  const plan = campaignPlan({ mode: 'schedule', listId: 'L', at: scheduleFor(jst('2026-12-10T18:07:00')) });
  const after = nextState(state, { plan, items, issueDate: '2026-12-11', title: 'ソトノテ 2026-12-11 号', subject: 's', done: true });
  assert.deepEqual(after.sentIds, ['x', 'a', 'b']);
  assert.equal(after.issues[0].title, 'ソトノテ 2026-12-11 号');
  assert.equal(after.issues[0].scheduledFor, 'December 11, 2026 7:00am');
  const back = revertIssue(after, '2026-12-11');
  assert.deepEqual(back.sentIds, ['x']);
  assert.deepEqual(back.issues, []);
  assert.equal(revertIssue(after, '2026-12-18'), null);
});

test('ニュースレター：宛先リストの ID はコードに書かず Secret から読む。定期実行は木曜だけ', () => {
  assert.equal(SENDER.listId, undefined);
  const wf = readFileSync(new URL('../.github/workflows/newsletter.yml', import.meta.url), 'utf8');
  assert.ok(wf.includes('secrets.SENDY_LIST_ID') && wf.includes('secrets.SENDY_TEST_LIST_ID') && wf.includes('vars.NEWSLETTER_HOLD'));
  const crons = [...wf.matchAll(/cron: '([^']+)'/g)].map((m) => m[1]);
  assert.ok(crons.length > 0);
  for (const c of crons) {
    const [min, hourUtc, , , dow] = c.split(' ');
    assert.equal(dow, '4', c); // UTC の木曜（日本時間の木曜 9:00〜金曜 9:00）
    assert.notEqual(min, '0', c); // 毎時0分は避ける
    assert.ok(Number(hourUtc) < 22, c); // 金曜 7:00 JST（木曜 22:00 UTC）より前
  }
  for (const f of ['scripts/newsletter.mjs', 'scripts/send-newsletter.mjs', '.github/workflows/newsletter.yml']) {
    assert.ok(!/yGJeo[A-Za-z0-9]{10,}/.test(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')), f);
  }
});

test('ニュースレター：画像は確かめたものだけ出し、幅・高さ・alt を付ける。冒頭の一文', () => {
  const items = [nlCard({ id: 'a', slug: 'a', countries: ['メキシコ'] }), nlCard({ id: 'b', slug: 'b' })];
  const all = buildEmail(items, { today: '2026-12-04' });
  assert.ok(all.html.includes('/og/cards/a.png') && all.html.includes('/email/thumbs/b.png') && all.html.includes('/email/flags/mx.png'));
  for (const img of all.html.match(/<img [^>]+>/g)) assert.match(img, /width="\d+" height="\d+" alt="[^"]+"/);
  assert.ok(all.html.includes('号｜今週の海外事例 2本') && all.text.includes('今週の海外事例 2本'));
  const none = buildEmail(items, { today: '2026-12-04', images: new Set() });
  assert.equal(none.html.includes('<img'), false);
  assert.ok(none.html.includes('メキシコ／木工')); // 国旗が無くても国名は残る
});

test('ニュースレター：配信停止のリンクと運営者の表示がある', () => {
  const c = nlCard({ id: 'a', title: '<見出し>' });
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

import { parseCases, lastPage } from './fetch-cases.mjs';
import { normalizeSupportCase, OPTIONAL_FIELDS as OPT } from './card-rules.mjs';

test('支援実績：一覧の HTML から URL・実績名・分類を読み、ページ送りの最後を返す', () => {
  const html = `<a class="c-tile reveal" href="https://okunote.tokyo/case/941" data-cats="cat-13"><div class="c-tile__media"><img src="x.jpg" alt=""></div>
<p class="c-tile__meta">ブランド開発 / 商品開発</p><p class="c-tile__title"><span>江戸べっ甲ワイングラス&#12300;TOWA GLASS&#12301;</span></p></a>
<a class="page-numbers" href="https://okunote.tokyo/case/page/2">2</a><a class="page-numbers" href="https://okunote.tokyo/case/page/6">6</a>`;
  assert.deepEqual(parseCases(html), [{ url: 'https://okunote.tokyo/case/941', title: '江戸べっ甲ワイングラス「TOWA GLASS」', categories: ['ブランド開発', '商品開発'] }]);
  assert.equal(lastPage(html), 6);
  assert.equal(lastPage('<p>なし</p>'), 1);
  assert.deepEqual(parseCases('<p>なし</p>'), []);
});

test('関連する支援実績：okunote.tokyo/case/番号 だけを受け付け、形をそろえる。空でも公開条件は変わらない', () => {
  assert.equal(normalizeSupportCase('https://okunote.tokyo/case/941/'), 'https://okunote.tokyo/case/941');
  assert.equal(normalizeSupportCase(' https://okunote.tokyo/case/941?x=1 '), 'https://okunote.tokyo/case/941');
  assert.equal(normalizeSupportCase('https://example.com/case/941'), '');
  assert.equal(normalizeSupportCase('https://okunote.tokyo/column/abc'), '');
  assert.equal(normalizeSupportCase(null), '');
  const page = (extra) => ({ id: 'p1', properties: {
    [FIELDS.status.name]: { type: 'status', status: { name: '承認済み' } },
    [FIELDS.published.name]: { type: 'checkbox', checkbox: true },
    ...extra } });
  const withUrl = normalizePage(page({ [OPT.supportCase.name]: { type: 'url', url: 'https://okunote.tokyo/case/941' } }), { today: '2026-12-07' });
  assert.equal(withUrl.supportCase, 'https://okunote.tokyo/case/941');
  const without = normalizePage(page({}), { today: '2026-12-07' });
  assert.equal(without.supportCase, '');
  assert.equal(isPublishable(withUrl), isPublishable(without));
  assert.ok(!checkSchema({}).some((p) => p.includes('関連する支援実績')));
});
