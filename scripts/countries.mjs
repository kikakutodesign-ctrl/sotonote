// 国名（Notion の「国」の選択肢）→ ISO 3166-1 alpha-2 と、表紙の図柄の地域。
// サイト（src/lib/countries.ts）と OGP 画像の両方から使う。
// 「その他」と、ここにない国はコードなし（国旗の代わりに地球のアイコン）。

/** @type {Record<string, { code: string, area: string }>} */
export const COUNTRIES = {
  イタリア: { code: 'it', area: '南欧' },
  スペイン: { code: 'es', area: '南欧' },
  ポルトガル: { code: 'pt', area: '南欧' },
  フランス: { code: 'fr', area: '西欧' },
  ドイツ: { code: 'de', area: '西欧' },
  オランダ: { code: 'nl', area: '西欧' },
  デンマーク: { code: 'dk', area: '北欧' },
  スウェーデン: { code: 'se', area: '北欧' },
  ノルウェー: { code: 'no', area: '北欧' },
  フィンランド: { code: 'fi', area: '北欧' },
  イギリス: { code: 'gb', area: '英国' },
  アメリカ: { code: 'us', area: '北米' },
  メキシコ: { code: 'mx', area: '中南米' },
  ブラジル: { code: 'br', area: '中南米' },
  インドネシア: { code: 'id', area: 'アジア' },
  インド: { code: 'in', area: 'アジア' },
  ネパール: { code: 'np', area: 'アジア' },
  中国: { code: 'cn', area: 'アジア' },
  台湾: { code: 'tw', area: 'アジア' },
  韓国: { code: 'kr', area: 'アジア' },
  オーストラリア: { code: 'au', area: 'その他' },
};

/** 表紙の背景色（彩度を抑えた地色）と模様の色 */
export const AREAS = {
  南欧: { bg: '#9c5a43', line: 'rgba(255,240,228,.34)' }, // テラコッタ
  西欧: { bg: '#2f4a68', line: 'rgba(225,235,250,.30)' }, // 藍
  北欧: { bg: '#5b6e7a', line: 'rgba(235,242,246,.32)' }, // 灰青
  英国: { bg: '#2f5546', line: 'rgba(226,240,232,.30)' }, // 深緑
  北米: { bg: '#a07f2e', line: 'rgba(255,246,222,.36)' }, // からし
  中南米: { bg: '#a8492f', line: 'rgba(255,232,220,.34)' }, // 朱
  アジア: { bg: '#34373c', line: 'rgba(236,236,236,.26)' }, // 墨
  その他: { bg: '#e8e2d2', line: 'rgba(40,36,28,.20)' }, // 生成り
};

/** 国名 → 2文字のコード。「その他」や未登録の国は null */
export function countryCode(name) {
  return COUNTRIES[String(name ?? '').trim()]?.code ?? null;
}

/** 国名 → 表紙の地域。未登録は「その他」 */
export function areaOf(name) {
  return COUNTRIES[String(name ?? '').trim()]?.area ?? 'その他';
}

/** タグページの URL に使う値（/tags/country/<code>/） */
export function countrySlug(name) {
  return countryCode(name) ?? (name === 'その他' ? 'other' : String(name));
}
