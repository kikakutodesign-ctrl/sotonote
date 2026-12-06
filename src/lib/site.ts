export const SITE = {
  name: 'ソトノテ',
  tagline: '海の向こうの、ものづくり企業たち',
  description:
    '海外のものづくり・工芸・デザインの事例を紹介する専門メディア。日本の中小製造業や産地に向けて、新商品開発や事業づくりのヒントを届けます。',
  publisher: {
    name: '株式会社オクノテ',
    url: 'https://okunote.tokyo/',
  },
  contactUrl: 'https://okunote.tokyo/contact/',
  /** アクセス解析：okunote.tokyo と同じ Google タグ（同じ GA で、ホスト名 media.okunote.tokyo として見る）。公開用の ID で秘密情報ではない */
  googleTagId: 'GT-5TPGZ6M',
  columnUrl: 'https://okunote.tokyo/column/',
  /** サイト内の登録ページ（href() を通して使う） */
  newsletterPath: '/newsletter/',
  /** Sendy（news.okunote.tokyo）の「ソトノテ」リスト。リスト ID は公開フォーム用の値で、秘密情報ではない */
  sendy: {
    subscribeAction: 'https://news.okunote.tokyo/subscribe',
    listId: 'yGJeop8763bY763IJKfJjXPGuQ',
  },
  /** 特定電子メール法の表示用（メールのフッター・登録ページ） */
  publisherAddress: '〒141-0031 東京都品川区西五反田8丁目4番13号',
  lang: 'ja',
};

/** base（仮公開時の /sotonote/ など）を前に付けた内部リンク */
export function href(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${base}${p}`;
}

/** 正規 URL（canonical・RSS・サイトマップ用） */
export function absolute(path: string, site: URL | undefined): string {
  return new URL(href(path), site ?? 'https://media.okunote.tokyo').toString();
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y) return '';
  return `${y}年${m}月${d}日`;
}
