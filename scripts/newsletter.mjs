// 週次ニュースレターの中身をつくる（純粋な関数だけ。送信は send-newsletter.mjs）。
import { isPublishable } from './card-rules.mjs';

export const SITE_URL = 'https://media.okunote.tokyo';
export const SENDER = {
  fromName: 'ソトノテ｜株式会社オクノテ',
  fromEmail: 'news@okunote.tokyo',
  replyTo: 'info@okunote.tokyo',
  brandId: '1',
  listId: 'yGJeop8763bY763IJKfJjXPGuQ', // Sendy の「ソトノテ」リスト（公開フォームにも載る値）
  address: '〒141-0031 東京都品川区西五反田8丁目4番13号',
  contact: 'https://okunote.tokyo/contact/',
};
export const MAX_ITEMS = 10;
/** 配信開始日。これより前に掲載された記事は送らない（古い記事を一度に送らないため） */
export const NEWSLETTER_START = '2026-12-01';
/** 件名の前半（1本目の見出しの全角スペースより前）がこれを超えるときだけ、読点で切る */
export const SUBJECT_HEAD_MAX = 28;

import { countryCode } from './countries.mjs';

const byNewest = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : String(a.slug).localeCompare(String(b.slug)));

/**
 * 公開条件を満たし、まだ送っていない、掲載日が配信開始日〜今日の記事を、新しい順に最大10本。
 * 11本目以降は残り、翌週の号に回る（送った記事は sentIds に入るので、次は残りから選ばれる）。
 */
export function pickIssue(cards, { today, sentIds = [], start = NEWSLETTER_START, max = MAX_ITEMS }) {
  const sent = new Set(sentIds);
  return cards
    .filter(isPublishable)
    .filter((c) => !sent.has(c.id))
    .filter((c) => c.date && c.date <= today && c.date >= start)
    .sort(byNewest)
    .slice(0, max);
}

/** 木曜に決めた組み合わせ（pending）を金曜に使う。公開条件を外れた記事・送信済みの記事は落とす */
export function pickPending(cards, pending, { sentIds = [] } = {}) {
  if (!pending?.ids?.length) return [];
  const byId = new Map(cards.map((c) => [c.id, c]));
  const sent = new Set(sentIds);
  return pending.ids.map((id) => byId.get(id)).filter((c) => c && isPublishable(c) && !sent.has(c.id));
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const jpDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}年${m}月${d}日`;
};

/** 長い文を、文の切れ目（。）で max 字以内に収める。1文目が長すぎるときは読点で切って「…」 */
export function clipSentences(text, max = 100) {
  const t = squash(text);
  if (t.length <= max) return t;
  const sentences = t.match(/[^。]+。?/g) || [t];
  let out = '';
  for (const s of sentences) {
    if ((out + s).length > max) break;
    out += s;
  }
  if (out) return out;
  const cut = t.slice(0, max);
  const i = cut.lastIndexOf('、');
  return `${i > max / 2 ? cut.slice(0, i) : cut.slice(0, max - 1)}…`;
}

/** 抜粋：「事例の分解」の「起点：」の行（出典の注記の括弧は除く）。無ければ「日本で応用するなら」の冒頭 */
export function excerptOf(card, max = 100) {
  const line = String(card.breakdown ?? '')
    .split(/\r?\n|<br\s*\/?>/i)
    .map((l) => l.trim())
    .find((l) => /^起点[：:]/.test(l));
  const body = line ? line.replace(/^起点[：:]\s*/, '').replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '') : '';
  return clipSentences(squash(body) || card.application || card.title, max);
}

/** ラベル：主な国（1つ目）＋業種1つ。国が無ければ従来の「国・地域」 */
export function labelOf(card) {
  const country = (card.countries || [])[0] || card.region || '';
  return { country, code: countryCode(country), text: [country, (card.industries || [])[0]].filter(Boolean).join('／') };
}

/** 件名：1本目の見出しの前半（全角スペースより前）。28字を超えるときだけ読点で切る。「…」は使わない */
export function subjectFor(items) {
  let head = squash(String(items[0].title).split('　')[0]);
  if (head.length > SUBJECT_HEAD_MAX) {
    const commas = [...head.matchAll(/、/g)].map((m) => m.index).filter((i) => i > 0 && i <= SUBJECT_HEAD_MAX);
    if (commas.length) head = head.slice(0, commas.at(-1));
  }
  return items.length > 1 ? `【ソトノテ】${head} ほか${items.length - 1}本` : `【ソトノテ】${head}`;
}

/** メールに使う画像の URL（サイトの公開時に書き出したもの） */
export const imageUrls = (card, base = SITE_URL) => ({
  wide: `${base}/og/cards/${card.slug}.png`,
  thumb: `${base}/email/thumbs/${card.slug}.png`,
});
export const flagUrl = (code, base = SITE_URL) => `${base}/email/flags/${code}.png`;

/**
 * 配信の動き。test＝テスト用リストへ（件名に【テスト】、記録は sentIds を更新しない）、
 * send＝本番リストへ（hold のときは下書きだけ）、draft＝本番リスト宛ての下書き。
 */
export function campaignPlan({ mode, hold = false, testListId = '' }) {
  if (mode === 'test') return { listId: testListId, sendCampaign: testListId ? '1' : null, subjectPrefix: '【テスト】', recordSent: false, savePending: true };
  if (mode === 'send') return hold ? { listId: SENDER.listId, sendCampaign: '0', subjectPrefix: '', recordSent: false, savePending: false } : { listId: SENDER.listId, sendCampaign: '1', subjectPrefix: '', recordSent: true, savePending: false };
  if (mode === 'draft') return { listId: SENDER.listId, sendCampaign: '0', subjectPrefix: '', recordSent: false, savePending: false };
  return { listId: SENDER.listId, sendCampaign: null, subjectPrefix: '', recordSent: false, savePending: false };
}

/** 記録の更新（純粋な関数）。送ったときだけ sentIds・issues を足し、木曜の組み合わせは pending に置く */
export function nextState(state, { plan, items, today, subject, sent }) {
  const s = { sentIds: [], issues: [], ...state };
  if (plan.savePending) s.pending = { decidedOn: today, ids: items.map((c) => c.id) };
  if (plan.recordSent && sent) {
    s.sentIds = [...new Set([...s.sentIds, ...items.map((c) => c.id)])];
    s.issues = [...s.issues, { date: today, subject, ids: items.map((c) => c.id) }];
    delete s.pending;
  }
  return s;
}

const FONT = "'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP','Yu Gothic',Meiryo,sans-serif";

/**
 * images：表示してよい画像の URL の集合（実行前に 200 を確かめたもの）。無い画像は出さず文字だけにする。
 * assetBase：画像の置き場（既定は本番サイト。手元の見本づくりだけ変える）
 */
export function buildEmail(items, { today, images = null, assetBase = SITE_URL, subjectPrefix = '' }) {
  const url = (c) => `${SITE_URL}/cards/${c.slug}/`;
  const subject = `${subjectPrefix}${subjectFor(items)}`;
  const title = `ソトノテ ${today} 号${subjectPrefix ? '（テスト）' : ''}`;
  const can = (u) => !images || images.has(u);

  const labelHtml = (c) => {
    const l = labelOf(c);
    const f = l.code ? flagUrl(l.code, assetBase) : null;
    const flag = f && can(f) ? `<img src="${f}" width="19" height="14" alt="${esc(l.country)}" style="display:inline-block;width:19px;height:14px;border:1px solid #dcd8cc;vertical-align:-2px;margin-right:6px">` : '';
    return `<p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#164845;font-weight:bold;letter-spacing:.06em">${flag}${esc(l.text)}</p>`;
  };
  const titleHtml = (c, size) => `<p style="margin:0 0 8px;font-size:${size}px;line-height:1.6;font-weight:bold"><a href="${url(c)}" style="color:#1a1d21;text-decoration:none">${esc(c.title)}</a></p>`;
  const excerptHtml = (c, size) => `<p style="margin:0 0 8px;font-size:${size}px;line-height:1.85;color:#4b5058">${esc(excerptOf(c))}</p>`;
  const more = (c) => `<p style="margin:0;font-size:13px"><a href="${url(c)}" style="color:#1f5f5b">続きを読む</a></p>`;

  const [lead, ...rest] = items;
  const leadImg = imageUrls(lead, assetBase).wide;
  const leadRow = `
      <tr><td style="padding:18px 0 22px">
        ${can(leadImg) ? `<a href="${url(lead)}"><img src="${leadImg}" width="552" height="290" alt="${esc(lead.caseName || lead.title)}" style="display:block;width:100%;max-width:552px;height:auto;border:0;border-radius:8px;margin:0 0 14px"></a>` : ''}
        ${labelHtml(lead)}${titleHtml(lead, 19)}${excerptHtml(lead, 14)}${more(lead)}
      </td></tr>`;
  const restRows = rest
    .map((c) => {
      const t = imageUrls(c, assetBase).thumb;
      const thumb = can(t) ? `<td width="96" valign="top" style="width:96px;padding:0 14px 0 0"><a href="${url(c)}"><img src="${t}" width="96" height="96" alt="${esc(c.caseName || c.title)}" style="display:block;width:96px;height:96px;border:0;border-radius:6px"></a></td>` : '';
      return `
      <tr><td style="padding:18px 0;border-top:1px solid #dcd8cc">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${thumb}<td valign="top">${labelHtml(c)}${titleHtml(c, 16)}${excerptHtml(c, 13)}${more(c)}</td></tr></table>
      </td></tr>`;
    })
    .join('');

  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#f6f4ee">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f4ee"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;font-family:${FONT};color:#1a1d21">
<tr><td style="padding:26px 24px 6px">
  <p style="margin:0;font-size:22px;letter-spacing:.24em;font-family:'Hiragino Mincho ProN','Yu Mincho',serif">ソトノテ</p>
  <p style="margin:4px 0 0;font-size:12px;color:#4b5058">海の向こうの、ものづくり企業たち</p>
</td></tr>
<tr><td style="padding:10px 24px 0">
  <p style="margin:0;font-size:15px;line-height:1.9">${esc(jpDate(today))}号。今週は ${items.length} 本の海外事例をお届けします。</p>
</td></tr>
<tr><td style="padding:0 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${leadRow}${restRows}</table></td></tr>
<tr><td style="padding:6px 24px 26px;border-top:1px solid #dcd8cc">
  <p style="margin:14px 0 0;font-size:14px"><a href="${SITE_URL}/cards/" style="color:#1f5f5b">これまでの事例をすべて見る</a></p>
</td></tr>
<tr><td style="padding:18px 24px 26px;border-top:1px solid #dcd8cc;font-size:12px;line-height:1.8;color:#4b5058">
  このメールは、ソトノテのニュースレターに登録された方にお送りしています。<br>
  配信の停止は <a href="[unsubscribe]" style="color:#4b5058">こちら</a> から。<br><br>
  発行：ソトノテ（${SITE_URL}/）<br>
  運営：株式会社オクノテ　${esc(SENDER.address)}<br>
  お問い合わせ：${SENDER.contact}
</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    `ソトノテ ${jpDate(today)}号`,
    `今週は ${items.length} 本の海外事例をお届けします。`,
    '',
    ...items.flatMap((c) => [`■ ${c.title}`, `［${labelOf(c).text}］`, excerptOf(c), url(c), '']),
    `これまでの事例：${SITE_URL}/cards/`,
    '',
    '----',
    '配信の停止：[unsubscribe]',
    `発行：ソトノテ（${SITE_URL}/）`,
    `運営：株式会社オクノテ ${SENDER.address}`,
    `お問い合わせ：${SENDER.contact}`,
  ].join('\n');

  return { subject, title, html, text };
}
