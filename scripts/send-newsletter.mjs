// 週次ニュースレターを Sendy（news.okunote.tokyo）で配信する。
// MODE=preview … 送らずに中身だけ作る（newsletter-preview.html）
// MODE=test    … 木曜18:00。「ソトノテ_テスト」リスト（Secret SENDY_TEST_LIST_ID）に送る。件名に【テスト】。
//                 選んだ記事の組み合わせを data/newsletter-state.json の pending に置く（送信済みの記録は変えない）
// MODE=send    … 金曜7:00。木曜の pending と同じ組み合わせを「ソトノテ」リストに送る。
//                 変数 NEWSLETTER_HOLD が true のときは送らず、下書きだけ作る
// MODE=draft   … 「ソトノテ」リスト宛ての下書きを作る（送信は Sendy の画面で）
// MODE=check   … API キーが使えるか、購読者数を問い合わせて確かめる（送信しない）
// API キーなどは環境変数（GitHub Secrets）から読む。ログに値を出さない。
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { pickIssue, pickPending, buildEmail, campaignPlan, nextState, imageUrls, flagUrl, labelOf, SENDER, SITE_URL } from './newsletter.mjs';

const MODE = process.env.MODE || 'preview';
const SENDY_URL = process.env.SENDY_URL || 'https://news.okunote.tokyo';
const apiKey = process.env.SENDY_API_KEY;
const testListId = (process.env.SENDY_TEST_LIST_ID || '').trim();
const hold = String(process.env.NEWSLETTER_HOLD || '').trim().toLowerCase() === 'true';
// 画像の置き場（手元で見本を作るときだけ変える）
const ASSET_BASE = process.env.EMAIL_ASSET_BASE || SITE_URL;
const CARDS = new URL('../data/cards.json', import.meta.url);
const STATE = new URL('../data/newsletter-state.json', import.meta.url);
const secrets = [apiKey, testListId].filter(Boolean);
const mask = (t) => secrets.reduce((acc, v) => acc.replaceAll(v, '***'), String(t));

async function summary(lines) {
  const text = lines.join('\n');
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

const todayJST = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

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

async function main() {
  if (!['preview', 'test', 'draft', 'send', 'check'].includes(MODE)) throw new Error(`MODE が不正です：${MODE}`);
  if (MODE === 'check') {
    if (!apiKey) throw new Error('SENDY_API_KEY が未登録です。');
    const res = await fetch(`${SENDY_URL}/api/subscribers/active-subscriber-count.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ api_key: apiKey, list_id: SENDER.listId }),
      signal: AbortSignal.timeout(30_000),
    });
    const answer = mask((await res.text()).trim());
    const ok = res.ok && /^\d+$/.test(answer);
    await summary([`### ニュースレター：接続確認 ${ok ? 'OK' : '失敗'}`, ok ? `「ソトノテ」リストの購読者：${answer} 人` : `Sendy の応答：${answer.slice(0, 200)}`]);
    if (!ok) process.exitCode = 1;
    return;
  }
  const { source, cards = [] } = JSON.parse(await readFile(CARDS, 'utf8'));
  if (source !== 'notion') {
    await summary(['### ニュースレター：中止', 'data/cards.json が Notion から取得したデータではありません（サンプルのまま）。']);
    return;
  }
  const state = JSON.parse(await readFile(STATE, 'utf8').catch(() => '{"sentIds":[],"issues":[]}'));
  const today = process.env.TODAY || todayJST();
  const plan = campaignPlan({ mode: MODE, hold, testListId });

  // 金曜（send）は木曜に決めた組み合わせを使う。木曜の記録が無いとき（木曜が失敗した等）はその場で選ぶ
  let items = [];
  let from = '';
  // 3日より古い組み合わせ（先週分など）は使わない
  const fresh = state.pending?.decidedOn && Date.parse(today) - Date.parse(state.pending.decidedOn) <= 3 * 86_400_000;
  if (MODE === 'send' && fresh && state.pending?.ids?.length) {
    items = pickPending(cards, state.pending, { sentIds: state.sentIds });
    from = `木曜（${state.pending.decidedOn}）に決めた組み合わせ`;
  }
  if (!items.length) {
    items = pickIssue(cards, { today, sentIds: state.sentIds });
    from = `${today} 時点で未送信の記事`;
  }

  if (items.length === 0) {
    await summary(['### ニュースレター：今週はお休み', `配信開始日以降に掲載された未送信の記事がありません（${today}）。`]);
    if (plan.savePending && state.pending) {
      delete state.pending;
      await writeFile(STATE, `${JSON.stringify(state, null, 2)}\n`);
    }
    return;
  }

  const { ok: images, missing } = await availableImages(items);
  const mail = buildEmail(items, { today, images, assetBase: ASSET_BASE, subjectPrefix: plan.subjectPrefix });
  await writeFile(new URL('../newsletter-preview.html', import.meta.url), mail.html);
  const head = [
    `件名：${mail.subject}`,
    `記事の選び方：${from}`,
    ...items.map((c) => `- ${c.date} ${c.title}`),
    ...(missing.length ? [`表示しなかった画像（200 を返さない）：${missing.length} 件`, ...missing.map((u) => `  - ${u}`)] : []),
  ];

  if (MODE === 'preview') {
    await summary(['### ニュースレター：プレビュー（送信していません）', ...head]);
    return;
  }
  if (MODE === 'test' && !testListId) {
    // テスト用リストが無くても、金曜に同じ組み合わせを送れるよう pending は保存する
    await writeFile(STATE, `${JSON.stringify(nextState(state, { plan, items, today, subject: mail.subject, sent: false }), null, 2)}\n`);
    await summary(['### ニュースレター：テスト送信を飛ばしました', 'テスト用リストが未登録です（Secret SENDY_TEST_LIST_ID）。金曜の本番送信は止めません。', ...head]);
    return;
  }
  if (!apiKey) {
    await summary(['### ニュースレター：中止', 'SENDY_API_KEY が未登録です。']);
    process.exitCode = 1;
    return;
  }

  const body = new URLSearchParams({
    api_key: apiKey,
    from_name: SENDER.fromName,
    from_email: SENDER.fromEmail,
    reply_to: SENDER.replyTo,
    title: mail.title,
    subject: mail.subject,
    plain_text: mail.text,
    html_text: mail.html,
    list_ids: plan.listId,
    brand_id: SENDER.brandId,
    send_campaign: plan.sendCampaign,
  });
  const res = await fetch(`${SENDY_URL}/api/campaigns/create.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(60_000),
  });
  const answer = mask((await res.text()).trim());
  const ok = res.ok && /^Campaign created/i.test(answer);
  if (!ok) {
    await summary(['### ニュースレター：失敗', `Sendy の応答：${answer.slice(0, 200)}`, ...head]);
    process.exitCode = 1;
    return;
  }

  const sent = plan.sendCampaign === '1';
  const updated = nextState(state, { plan, items, today, subject: mail.subject, sent });
  if (JSON.stringify(updated) !== JSON.stringify(state)) await writeFile(STATE, `${JSON.stringify(updated, null, 2)}\n`);
  const label =
    MODE === 'test' ? 'テスト用リストに送りました（記録は変えていません）'
    : MODE === 'send' && hold ? 'NEWSLETTER_HOLD が true のため、送らずに下書きを作りました'
    : sent ? '送信しました' : '下書きを作りました';
  await summary([`### ニュースレター：${label}`, `Sendy の応答：${answer}`, ...head]);
}

main().catch(async (err) => {
  await summary(['### ニュースレター：失敗', mask(err.message)]);
  process.exitCode = 1;
});
