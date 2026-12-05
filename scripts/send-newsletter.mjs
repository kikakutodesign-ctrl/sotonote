// 週次ニュースレターを Sendy（news.okunote.tokyo）で配信する。
// MODE=weekly   … 木曜18:00 の定期実行。①「ソトノテ_テスト」リスト（Secret SENDY_TEST_LIST_ID）に【テスト】付きで送り、
//                  ② 同じ中身で「ソトノテ」リスト（Secret SENDY_LIST_ID）宛てを、翌日（金曜）7:00 の予約付きで作る。
//                  送信は Sendy の CRON が行う（GitHub は金曜に何もしない）。予約できたら送信済みとして記録する。
//                  変数 NEWSLETTER_HOLD が true のときは予約せず、下書きだけ作る。
// MODE=schedule … ② だけ（手動。SEND_AT＝'YYYY-MM-DD HH:MM' で時刻を指定できる）
// MODE=test     … ① だけ（記録は変えない）
// MODE=draft    … 「ソトノテ」リスト宛ての下書きを作る（記録は変えない）
// MODE=preview  … 送らずに中身だけ作る（newsletter-preview.html）
// MODE=check    … API キーと宛先の件数を確かめる（送信しない）
// MODE=revert   … Sendy で予約を取り消した号（REVERT_DATE＝号の日付）を記録から外し、記事を翌週に回す
// 鍵やリスト ID は環境変数（GitHub Secrets）から読む。ログに値を出さない。
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import {
  pickIssue, buildEmail, campaignPlan, campaignFields, isSuccess, checkRecipients, scheduleFor, nextState, revertIssue,
  imageUrls, flagUrl, labelOf, jstParts, MAX_RECIPIENTS_DEFAULT, SITE_URL,
} from './newsletter.mjs';

const MODE = process.env.MODE || 'preview';
const SENDY_URL = process.env.SENDY_URL || 'https://news.okunote.tokyo';
const apiKey = (process.env.SENDY_API_KEY || '').trim();
const listId = (process.env.SENDY_LIST_ID || '').trim();
const testListId = (process.env.SENDY_TEST_LIST_ID || '').trim();
const hold = String(process.env.NEWSLETTER_HOLD || '').trim().toLowerCase() === 'true';
const maxRecipients = Number.parseInt(process.env.NEWSLETTER_MAX_RECIPIENTS || '', 10) || MAX_RECIPIENTS_DEFAULT;
const sendAt = (process.env.SEND_AT || '').trim();
// 画像の置き場（手元で見本を作るときだけ変える）
const ASSET_BASE = process.env.EMAIL_ASSET_BASE || SITE_URL;
const CARDS = new URL('../data/cards.json', import.meta.url);
const STATE = new URL('../data/newsletter-state.json', import.meta.url);
const secrets = [apiKey, listId, testListId].filter(Boolean);
const mask = (t) => secrets.reduce((acc, v) => acc.replaceAll(v, '***'), String(t));

async function summary(lines) {
  const text = lines.join('\n');
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}
const fail = async (lines) => {
  await summary(lines);
  process.exitCode = 1;
};

/** 画像の URL が 200 を返すものだけを集める（サイトの公開がまだの画像はメールに出さない） */
async function availableImages(items) {
  const urls = new Set();
  for (const c of items) {
    const u = imageUrls(c, ASSET_BASE);
    urls.add(u.wide).add(u.thumb);
    const code = labelOf(c).code;
    if (code) urls.add(flagUrl(code, ASSET_BASE));
  }
  const ok = new Set();
  await Promise.all(
    [...urls].map(async (u) => {
      try {
        const r = await fetch(u, { method: 'HEAD', signal: AbortSignal.timeout(15_000) });
        if (r.status === 200) ok.add(u);
      } catch {
        // 届かない画像は出さない
      }
    }),
  );
  return { ok, missing: [...urls].filter((u) => !ok.has(u)) };
}

async function sendy(path, fields) {
  const res = await fetch(`${SENDY_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ api_key: apiKey, ...fields }),
    signal: AbortSignal.timeout(60_000),
  });
  return { ok: res.ok, answer: mask((await res.text()).trim()) };
}

/** リストの購読者数（確かめられなければ null。そのときの Sendy の応答は lastCountAnswer に残す） */
let lastCountAnswer = '';
async function countOf(id) {
  if (!id) return null;
  const r = await sendy('/api/subscribers/active-subscriber-count.php', { list_id: id });
  lastCountAnswer = r.answer.slice(0, 120);
  return r.ok && /^\d+$/.test(r.answer) ? Number(r.answer) : null;
}

async function main() {
  if (!['preview', 'weekly', 'schedule', 'test', 'draft', 'check', 'revert'].includes(MODE)) throw new Error(`MODE が不正です：${MODE}`);
  const state = JSON.parse(await readFile(STATE, 'utf8').catch(() => '{"sentIds":[],"issues":[]}'));
  const saveState = async (next) => {
    if (JSON.stringify(next) !== JSON.stringify(state)) await writeFile(STATE, `${JSON.stringify(next, null, 2)}\n`);
  };

  if (MODE === 'revert') {
    const date = (process.env.REVERT_DATE || '').trim();
    const next = revertIssue(state, date);
    if (!next) return fail(['### ニュースレター：記録を戻せませんでした', `「${date}」の号は記録にありません。記録にある号：${state.issues.map((i) => i.date).join('、') || 'なし'}`]);
    await saveState(next);
    return summary(['### ニュースレター：記録を戻しました', `${date} 号の記事（${state.issues.find((i) => i.date === date).ids.length} 本）を未送信に戻しました。翌週以降の号に入ります。`]);
  }

  if (!apiKey && MODE !== 'preview') return fail(['### ニュースレター：中止', 'SENDY_API_KEY が未登録です。']);

  if (MODE === 'check') {
    const n = await countOf(listId);
    const c = checkRecipients({ listId, count: n, max: maxRecipients });
    const nAnswer = lastCountAnswer;
    const t = testListId ? await countOf(testListId) : null;
    const tAnswer = lastCountAnswer;
    await summary([
      `### ニュースレター：接続確認 ${c.ok ? 'OK' : '要確認'}`,
      `「ソトノテ」リストの購読者：${n ?? `不明（Sendy の応答：${nAnswer || 'なし'}）`} 人（上限 ${maxRecipients} 人）${c.ok ? '' : `：${c.reason}`}`,
      `テスト用リストの購読者：${testListId ? `${t ?? `不明（Sendy の応答：${tAnswer || 'なし'}）`} 人` : '未登録'}`,
    ]);
    if (!c.ok) process.exitCode = 1;
    return;
  }

  const { source, cards = [] } = JSON.parse(await readFile(CARDS, 'utf8'));
  if (source !== 'notion') return summary(['### ニュースレター：中止', 'data/cards.json が Notion から取得したデータではありません（サンプルのまま）。']);

  const now = new Date(process.env.NOW || Date.now());
  const today = jstParts(now).date;
  const at = MODE === 'weekly' || MODE === 'schedule' ? scheduleFor(now, MODE === 'schedule' ? sendAt : '') : null;
  // 号の日付は送る日（予約した金曜）。予約しないときは今日
  const issueDate = at?.date ?? today;

  // 同じ号をもう作っていたら、何もしない（予備の定期実行や再実行で二重に予約しないため）
  if ((MODE === 'weekly' || MODE === 'schedule') && state.issues.some((i) => i.date === issueDate)) {
    return summary(['### ニュースレター：作成済み', `${issueDate} 号はすでに予約済みとして記録されています。何もしませんでした。`]);
  }

  // 定期実行が遅れすぎて金曜 7:00 に間に合わないときは、テスト送信もしないで止める
  if (MODE === 'weekly' && !hold && !at) {
    return fail(['### ニュースレター：予約しませんでした', '定期実行が遅れ、金曜 7:00 に間に合いません（木曜か、金曜 6:30 より前の実行だけ予約します）。代表に確認のうえ、手動実行（schedule と送る時刻）で予約してください。']);
  }

  const items = pickIssue(cards, { today, sentIds: state.sentIds });
  if (items.length === 0) return summary(['### ニュースレター：今週はお休み', `配信開始日以降に掲載された未送信の記事がありません（${today}）。`]);

  const { ok: images, missing } = await availableImages(items);
  const make = (prefix) => buildEmail(items, { today: issueDate, images, assetBase: ASSET_BASE, subjectPrefix: prefix });
  const main = make('');
  await writeFile(new URL('../newsletter-preview.html', import.meta.url), main.html);
  const head = [
    `件名：${main.subject}`,
    `記事：${items.length} 本（${today} 時点で未送信の記事）`,
    ...items.map((c) => `- ${c.date} ${c.title}`),
    ...(missing.length ? [`表示しなかった画像（200 を返さない）：${missing.length} 件`, ...missing.map((u) => `  - ${u}`)] : []),
  ];
  if (MODE === 'preview') return summary(['### ニュースレター：プレビュー（送信していません）', ...head]);

  const out = [];
  // ① テスト送信（失敗しても本番の予約は止めない）
  if (MODE === 'weekly' || MODE === 'test') {
    if (!testListId) out.push('#### ① テスト送信：飛ばしました（テスト用リストが未登録：Secret SENDY_TEST_LIST_ID）');
    else if (testListId === listId) out.push('#### ① テスト送信：飛ばしました（テスト用リストが本番のリストと同じです）');
    else {
      const n = await countOf(testListId);
      const c = checkRecipients({ listId: testListId, count: n, max: 6 });
      if (!c.ok) out.push(`#### ① テスト送信：飛ばしました（テスト用リスト：${c.reason}${n === null ? `。Sendy の応答：${lastCountAnswer}` : ''}）`);
      else {
        const plan = campaignPlan({ mode: 'test', testListId });
        const r = await sendy('/api/campaigns/create.php', campaignFields(plan, make(plan.subjectPrefix)));
        out.push(r.ok && isSuccess(plan, r.answer) ? `#### ① テスト送信：送りました（${n} 件、Sendy の応答：${r.answer}）` : `#### ① テスト送信：失敗（Sendy の応答：${r.answer.slice(0, 200)}）`);
        if (MODE === 'test' && !(r.ok && isSuccess(plan, r.answer))) process.exitCode = 1;
      }
    }
    if (MODE === 'test') return summary(['### ニュースレター：テスト送信（記録は変えていません）', ...out, ...head]);
  }

  // ② 本番（予約）または下書き。作る前に宛先の件数を確かめる
  const n = await countOf(listId);
  const c = checkRecipients({ listId, count: n, max: maxRecipients });
  if (!c.ok) return fail(['### ニュースレター：中止（宛先の安全確認）', `「ソトノテ」リスト：${c.reason}。キャンペーンは作っていません。`, ...out, ...head]);
  out.push(`宛先：「ソトノテ」リスト ${n} 件（上限 ${maxRecipients} 件）`);

  const plan = campaignPlan({ mode: MODE === 'draft' ? 'draft' : 'schedule', hold, listId, at });
  if (plan.sendCampaign === null) {
    return fail(['### ニュースレター：予約しませんでした', sendAt ? `SEND_AT（${sendAt}）が正しくないか、15分以内です。` : '木曜（または金曜 6:30 より前）の実行ではないため、金曜 7:00 に間に合いません。代表に確認のうえ、手動実行（schedule と送る時刻）で予約してください。', ...out, ...head]);
  }
  const r = await sendy('/api/campaigns/create.php', campaignFields(plan, main));
  if (!(r.ok && isSuccess(plan, r.answer))) {
    return fail(['### ニュースレター：失敗', `Sendy の応答：${r.answer.slice(0, 200)}`, ...out, ...head]);
  }
  await saveState(nextState(state, { plan, items, issueDate, title: main.title, subject: main.subject, done: true }));
  const label = MODE === 'draft' ? '下書きを作りました（記録は変えていません）'
    : hold ? 'NEWSLETTER_HOLD が true のため、予約せずに下書きを作りました（記録は変えていません）'
    : `${plan.schedule.text}（日本時間）に予約しました。送信済みとして記録しました`;
  await summary([`### ニュースレター：${label}`, `Sendy の応答：${r.answer}`, `キャンペーン名：${main.title}`, ...out, ...head]);
}

main().catch(async (err) => {
  await summary(['### ニュースレター：失敗', mask(err.message)]);
  process.exitCode = 1;
});
