// 週次ニュースレターを Sendy（news.okunote.tokyo）で配信する。
// MODE=preview … 送らずに中身だけ作る（newsletter-preview.html）
// MODE=draft   … Sendy に下書きを作る（送信は Sendy の画面で）
// MODE=check   … API キーが使えるか、購読者数を問い合わせて確かめる（送信しない）
// MODE=send    … Sendy で送信する。送った記事は data/newsletter-state.json に記録し、二度と送らない
// API キーは環境変数 SENDY_API_KEY（GitHub Secrets）から読む。ログに値を出さない。
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { pickIssue, buildEmail, SENDER } from './newsletter.mjs';

const MODE = process.env.MODE || 'preview';
const SENDY_URL = process.env.SENDY_URL || 'https://news.okunote.tokyo';
const apiKey = process.env.SENDY_API_KEY;
const CARDS = new URL('../data/cards.json', import.meta.url);
const STATE = new URL('../data/newsletter-state.json', import.meta.url);

async function summary(lines) {
  const text = lines.join('\n');
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

const todayJST = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

async function main() {
  if (!['preview', 'draft', 'send', 'check'].includes(MODE)) throw new Error(`MODE が不正です：${MODE}`);
  if (MODE === 'check') {
    if (!apiKey) throw new Error('SENDY_API_KEY が未登録です。');
    const res = await fetch(`${SENDY_URL}/api/subscribers/active-subscriber-count.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ api_key: apiKey, list_id: SENDER.listId }),
      signal: AbortSignal.timeout(30_000),
    });
    const answer = (await res.text()).trim().replaceAll(apiKey, '***');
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
  const items = pickIssue(cards, { today, sentIds: state.sentIds });

  if (items.length === 0) {
    await summary(['### ニュースレター：今週はお休み', `直近7日（${today} まで）に掲載された未送信の記事がありません。`]);
    return;
  }

  const mail = buildEmail(items, { today });
  await writeFile(new URL('../newsletter-preview.html', import.meta.url), mail.html);
  const head = [`件名：${mail.subject}`, ...items.map((c) => `- ${c.date} ${c.title}`)];

  if (MODE === 'preview') {
    await summary(['### ニュースレター：プレビュー（送信していません）', ...head]);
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
    list_ids: SENDER.listId,
    brand_id: SENDER.brandId,
    send_campaign: MODE === 'send' ? '1' : '0',
  });
  const res = await fetch(`${SENDY_URL}/api/campaigns/create.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(60_000),
  });
  const answer = (await res.text()).trim();
  const ok = res.ok && /^Campaign created/i.test(answer);
  if (!ok) {
    await summary(['### ニュースレター：失敗', `Sendy の応答：${answer.replaceAll(apiKey, '***').slice(0, 200)}`, ...head]);
    process.exitCode = 1;
    return;
  }

  if (MODE === 'send') {
    state.sentIds = [...new Set([...state.sentIds, ...items.map((c) => c.id)])];
    state.issues = [...(state.issues || []), { date: today, subject: mail.subject, ids: items.map((c) => c.id) }];
    await writeFile(STATE, `${JSON.stringify(state, null, 2)}\n`);
  }
  await summary([`### ニュースレター：${MODE === 'send' ? '送信しました' : '下書きを作りました'}`, `Sendy の応答：${answer}`, ...head]);
}

main().catch(async (err) => {
  await summary(['### ニュースレター：失敗', String(err.message).replaceAll(apiKey || '\u0000', '***')]);
  process.exitCode = 1;
});
