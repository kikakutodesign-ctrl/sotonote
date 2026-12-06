// カードの公開判定と、Notion のページを cards.json の形へ変える処理。
// ビルド時（src/lib/cards.ts）と取得時（fetch-notion.mjs）の両方から使う。
import { parseEmbeds } from './embeds.mjs';

// Notion の項目名。実際の DB と違う場合は、ここを推測で書き換えず、まず代表に確認する。
export const FIELDS = {
  title: { name: 'カード見出し', type: 'rich_text' },
  caseName: { name: '事例名', type: 'rich_text' },
  region: { name: '国・地域', type: 'select' },
  industries: { name: '業種', type: 'multi_select' },
  materials: { name: '素材・技術', type: 'multi_select' },
  themes: { name: 'テーマ', type: 'multi_select' },
  schemes: { name: '座組', type: 'multi_select' },
  breakdown: { name: '事例の分解', type: 'rich_text' },
  application: { name: '日本で応用するなら', type: 'rich_text' },
  domestic: { name: '近い国内の動き', type: 'rich_text' },
  q1: { name: '問い1', type: 'rich_text' },
  q2: { name: '問い2', type: 'rich_text' },
  q3: { name: '問い3', type: 'rich_text' },
  sourceUrl: { name: '元記事URL', type: 'url' },
  primaryUrl: { name: '一次情報URL', type: 'url' },
  status: { name: 'カード状態', type: 'status' },
  published: { name: 'メディア掲載', type: 'checkbox' },
  date: { name: '掲載日', type: 'date' },
  slug: { name: 'スラッグ', type: 'rich_text' },
};

// 任意項目（無くても動く）。テストデータにチェックがあるものは出さない。
export const OPTIONAL_FIELDS = {
  testData: { name: 'テストデータ', type: 'checkbox' },
  countries: { name: '国', type: 'multi_select' }, // 1つ目を主な国として国旗を出す
  teamFlow: { name: '座組図', type: 'rich_text' }, // 1行に1者、「役割｜名前」
  embeds: { name: 'SNS埋め込み', type: 'rich_text' }, // 1行に1件、「URL｜発信者」。当事者の公式投稿だけ（embeds.mjs）
  featured: { name: '編集部の注目', type: 'checkbox' }, // トップの「注目の事例」に出す（無いあいだは自動で選び、そのルールを明記する）
  featuredNote: { name: '注目の理由', type: 'rich_text' }, // 「注目の事例」に添える一文
  supportCase: { name: '関連する支援実績', type: 'url' }, // okunote.tokyo/case/<番号> の URL。「日本で応用するなら」に文字だけのカードで出す
};

/** 「関連する支援実績」の URL を https://okunote.tokyo/case/<番号> の形にそろえる。ほかのサイトや形の違う URL は空にする */
export function normalizeSupportCase(raw) {
  const m = String(raw ?? '').trim().match(/^https?:\/\/(?:www\.)?okunote\.tokyo\/case\/(\d+)\/?(?:[?#].*)?$/);
  return m ? `https://okunote.tokyo/case/${m[1]}` : '';
}

/** 座組図の文字を、流れの順の [{ role, name }] にする。「｜」がない行は役割なし。空行は飛ばす */
export function parseTeamFlow(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const i = line.indexOf('｜');
      if (i < 0) return { role: '', name: line };
      return { role: line.slice(0, i).trim(), name: line.slice(i + 1).trim() };
    })
    .filter((s) => s.name);
}

export const APPROVED_STATUS = '承認済み';

// Notion の「テキスト」は API 上 rich_text。タイトル型で作られていても読めるようにする。
const TYPE_ALIASES = { rich_text: ['rich_text', 'title'] };

/** DB のスキーマに必要な項目がそろっているか確かめ、足りないものを返す */
export function checkSchema(properties) {
  const problems = [];
  for (const { name, type } of Object.values(FIELDS)) {
    const prop = properties[name];
    const okTypes = TYPE_ALIASES[type] || [type];
    if (!prop) problems.push(`項目がありません：「${name}」（${type}）`);
    else if (!okTypes.includes(prop.type)) problems.push(`種類が違います：「${name}」は ${prop.type}（期待：${type}）`);
  }
  const status = properties[FIELDS.status.name];
  if (status?.type === 'status') {
    const names = status.status?.options?.map((o) => o.name) || [];
    if (names.length && !names.includes(APPROVED_STATUS)) problems.push(`「${FIELDS.status.name}」に「${APPROVED_STATUS}」の選択肢がありません`);
  }
  return problems;
}

/** 公開してよいカードか。どんな経路のデータでも、最後に必ずこれを通す */
export function isPublishable(card) {
  return Boolean(card) && card.status === APPROVED_STATUS && card.published === true && card.testData !== true;
}

const plain = (rich) => (Array.isArray(rich) ? rich.map((r) => r.plain_text ?? '').join('') : '');

function readProp(prop) {
  if (!prop) return undefined;
  switch (prop.type) {
    case 'title': return plain(prop.title).trim();
    case 'rich_text': return plain(prop.rich_text).trim();
    case 'select': return prop.select?.name ?? '';
    case 'multi_select': return (prop.multi_select || []).map((o) => o.name);
    case 'status': return prop.status?.name ?? '';
    case 'checkbox': return prop.checkbox === true;
    case 'url': return prop.url ?? '';
    case 'date': return prop.date?.start ?? '';
    default: return undefined;
  }
}

function linksIn(prop) {
  const rich = prop?.rich_text || prop?.title || [];
  return rich.map((r) => r.href).filter(Boolean);
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function toSlug(raw, pageId) {
  const s = String(raw || '').trim().toLowerCase();
  if (SLUG_RE.test(s)) return s;
  return String(pageId).replace(/-/g, '').slice(0, 8);
}

/** Notion のページ 1 件を cards.json の 1 件へ */
export function normalizePage(page, { previous = {}, today, onSkip } = {}) {
  const p = page.properties || {};
  const get = (key) => readProp(p[FIELDS[key].name]);
  const prev = previous[page.id];
  return {
    id: page.id,
    slug: toSlug(get('slug'), page.id),
    title: get('title') || '',
    caseName: get('caseName') || '',
    region: get('region') || '',
    countries: [].concat(readProp(p[OPTIONAL_FIELDS.countries.name]) || []).filter(Boolean),
    industries: get('industries') || [],
    materials: get('materials') || [],
    themes: get('themes') || [],
    schemes: get('schemes') || [],
    teamFlow: parseTeamFlow(readProp(p[OPTIONAL_FIELDS.teamFlow.name])),
    embeds: parseEmbeds(readProp(p[OPTIONAL_FIELDS.embeds.name]), { onSkip }),
    featured: readProp(p[OPTIONAL_FIELDS.featured.name]) === true,
    featuredNote: String(readProp(p[OPTIONAL_FIELDS.featuredNote.name]) ?? '').trim(),
    supportCase: normalizeSupportCase(readProp(p[OPTIONAL_FIELDS.supportCase.name])),
    breakdown: get('breakdown') || '',
    application: get('application') || '',
    domestic: get('domestic') || '',
    domesticLinks: [...new Set(linksIn(p[FIELDS.domestic.name]))],
    questions: [get('q1'), get('q2'), get('q3')].filter(Boolean),
    sourceUrl: get('sourceUrl') || '',
    primaryUrl: get('primaryUrl') || '',
    status: get('status') || '',
    published: get('published') === true,
    testData: readProp(p[OPTIONAL_FIELDS.testData.name]) === true,
    // 掲載日が空なら、前回キャッシュの日付を引き継ぎ、それも無ければ当日
    date: get('date') || prev?.date || today,
    dateIsAuto: !get('date'),
    updatedAt: page.last_edited_time || '',
  };
}

/** スラッグが重なったら、後ろにページ ID を付けて区別する */
export function dedupeSlugs(cards) {
  const seen = new Set();
  return cards.map((c) => {
    let slug = c.slug;
    if (seen.has(slug)) slug = `${slug}-${c.id.replace(/-/g, '').slice(0, 6)}`;
    seen.add(slug);
    return { ...c, slug };
  });
}
