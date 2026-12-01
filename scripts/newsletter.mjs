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

const DAY = 86_400_000;

/** 直近7日（今日を含む）に掲載され、まだ送っていない公開済みの記事を、新しい順に */
export function pickIssue(cards, { today, sentIds = [] }) {
  const end = Date.parse(today);
  const sent = new Set(sentIds);
  return cards
    .filter(isPublishable)
    .filter((c) => !sent.has(c.id))
    .filter((c) => {
      const d = Date.parse(c.date);
      return d <= end && d > end - 7 * DAY;
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, MAX_ITEMS);
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s, n) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};
const jpDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}年${m}月${d}日`;
};

export function subjectFor(items) {
  const head = clip(items[0].title, 34);
  return items.length > 1 ? `【ソトノテ】${head} ほか${items.length - 1}本` : `【ソトノテ】${head}`;
}

export function buildEmail(items, { today }) {
  const url = (c) => `${SITE_URL}/cards/${c.slug}/`;
  const subject = subjectFor(items);
  const title = `ソトノテ ${today} 号`;

  const rows = items
    .map(
      (c) => `
      <tr><td style="padding:22px 0;border-top:1px solid #dcd8cc">
        <p style="margin:0 0 6px;font-size:12px;color:#164845;font-weight:bold;letter-spacing:.06em">${esc([c.region, ...c.industries.slice(0, 2)].filter(Boolean).join('／'))}</p>
        <p style="margin:0 0 10px;font-size:18px;line-height:1.6;font-weight:bold"><a href="${url(c)}" style="color:#1a1d21;text-decoration:none">${esc(c.title)}</a></p>
        <p style="margin:0 0 10px;font-size:14px;line-height:1.9;color:#4b5058">${esc(clip(c.application, 120))}</p>
        <p style="margin:0;font-size:14px"><a href="${url(c)}" style="color:#1f5f5b">続きを読む</a></p>
      </td></tr>`,
    )
    .join('');

  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#f6f4ee">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f4ee"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;font-family:'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP','Yu Gothic',Meiryo,sans-serif;color:#1a1d21">
<tr><td style="padding:28px 28px 8px">
  <p style="margin:0;font-size:22px;letter-spacing:.24em;font-family:'Hiragino Mincho ProN','Yu Mincho',serif">ソトノテ</p>
  <p style="margin:4px 0 0;font-size:12px;color:#4b5058">海外のものづくり事例を、日本の町工場・産地の言葉で</p>
</td></tr>
<tr><td style="padding:12px 28px 4px">
  <p style="margin:0;font-size:15px;line-height:1.9">${esc(jpDate(today))}号。今週は ${items.length} 本の事例を掲載しました。</p>
</td></tr>
<tr><td style="padding:0 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>
<tr><td style="padding:8px 28px 28px">
  <p style="margin:0;font-size:14px"><a href="${SITE_URL}/cards/" style="color:#1f5f5b">これまでの事例をすべて見る</a></p>
</td></tr>
<tr><td style="padding:20px 28px 28px;border-top:1px solid #dcd8cc;font-size:12px;line-height:1.8;color:#4b5058">
  このメールは、ソトノテのニュースレターに登録された方にお送りしています。<br>
  配信の停止は <a href="[unsubscribe]" style="color:#4b5058">こちら</a> から。<br><br>
  発行：ソトノテ（${SITE_URL}/）<br>
  運営：株式会社オクノテ　${esc(SENDER.address)}<br>
  お問い合わせ：${SENDER.contact}
</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    `ソトノテ ${jpDate(today)}号`,
    `今週は ${items.length} 本の事例を掲載しました。`,
    '',
    ...items.flatMap((c) => [`■ ${c.title}`, clip(c.application, 120), url(c), '']),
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
