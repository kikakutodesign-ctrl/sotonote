// 探索まわりの共通処理（事例番号・事業課題・特集・関連事例・検索用の索引）。
// どれも既存の分類（業種・素材・技術・テーマ・座組・国）から機械的に決める。人が記事ごとにレイアウトを直す必要はない。
import { cards, lede, tagPath, hasTagPage, type Card, type TagKind } from './cards';
import { countryCode } from './countries';

/* ---------- 事例番号 ---------- */

/** 掲載の古い順（同じ日はスラッグ順）に 1 から。新しい事例は後ろに足されるので、既存の番号は変わらない */
const order = [...cards].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.slug.localeCompare(b.slug)));
const numbers = new Map(order.map((c, i) => [c.slug, i + 1]));
export const caseNo = (card: Card) => numbers.get(card.slug) ?? 0;
export const caseNoLabel = (card: Card) => `No.${String(caseNo(card)).padStart(3, '0')}`;

/* ---------- 事業課題（読者の課題 → 既存の分類） ---------- */

type Rule = Partial<Record<'themes' | 'schemes' | 'materials' | 'industries', string[]>>;
export interface Challenge {
  key: string;
  label: string;
  /** 一覧のボタンや見出しに添える短い説明 */
  note: string;
  rule: Rule;
}

/** どの分類に当てはまれば、その課題の事例とみなすか（いずれか1つに当てはまればよい） */
export const CHALLENGES: Challenge[] = [
  { key: 'product', label: '新商品を開発したい', note: 'テーマ「新商品開発」', rule: { themes: ['新商品開発'] } },
  { key: 'brand', label: '自社ブランドを立ち上げたい', note: 'テーマ「自社ブランド」', rule: { themes: ['自社ブランド'] } },
  { key: 'channel', label: '新しい販路を見つけたい', note: 'テーマ「販路開拓」', rule: { themes: ['販路開拓'] } },
  { key: 'transfer', label: '自社技術を異業種に転用したい', note: '座組「異業種ブランドと協業」', rule: { schemes: ['異業種ブランドと協業'] } },
  { key: 'region', label: '産地・地域を活性化したい', note: 'テーマ「産地ブランディング」・座組「産地内連携」「行政・支援機関の事業を活用」', rule: { themes: ['産地ブランディング'], schemes: ['産地内連携', '行政・支援機関の事業を活用'] } },
  { key: 'collab', label: '異業種・デザイナーと組みたい', note: '座組「デザイナーと協業」「異業種ブランドと協業」', rule: { schemes: ['デザイナーと協業', '異業種ブランドと協業'] } },
  { key: 'waste', label: '廃材や副産物を活用したい', note: 'テーマ「サーキュラー」・素材「再生素材」', rule: { themes: ['サーキュラー'], materials: ['再生素材'] } },
  { key: 'craft', label: '技能・伝統を継承したい', note: 'テーマ「技能継承」', rule: { themes: ['技能継承'] } },
];

const matches = (card: Card, rule: Rule) =>
  (Object.keys(rule) as (keyof Rule)[]).some((k) => (rule[k] ?? []).some((v) => (card[k] as string[]).includes(v)));

export const challengesOf = (card: Card) => CHALLENGES.filter((ch) => matches(card, ch.rule)).map((ch) => ch.key);
export const cardsForChallenge = (key: string) => {
  const ch = CHALLENGES.find((c) => c.key === key);
  return ch ? cards.filter((c) => matches(c, ch.rule)) : [];
};
/** 事例が1件以上ある課題だけ（空の入口は出さない） */
export const activeChallenges = () => CHALLENGES.map((ch) => ({ ...ch, count: cardsForChallenge(ch.key).length })).filter((ch) => ch.count > 0);

/* ---------- 特集（複数の事例を横断する読み物の入口） ---------- */

export interface Collection {
  slug: string;
  title: string;
  /** 見出しの下の一文。どんな事例を集めたか（事実）を書く */
  lead: string;
  /** 集め方（ページに明記する） */
  ruleText: string;
  rule: Rule;
}

/** 3件以上集まったものだけ公開する（空・少なすぎる特集は出さない） */
export const MIN_COLLECTION = 3;
export const COLLECTIONS: Collection[] = [
  {
    slug: 'waste-to-business',
    title: '廃材から始まる、新しい商い',
    lead: 'コーヒーの殻、工房の残毛、車両の部品、廃プラスチック。捨てられるはずだったものを素材に変えた事例を集めました。',
    ruleText: 'テーマ「サーキュラー」または素材・技術「再生素材」に分類した事例',
    rule: { themes: ['サーキュラー'], materials: ['再生素材'] },
  },
  {
    slug: 'design-partnership',
    title: 'デザイナーと組む、という選択',
    lead: '作り手が外のデザイナーと組んだとき、何が変わったのか。座組と転換点を並べて読み比べられます。',
    ruleText: '座組「デザイナーと協業」に分類した事例',
    rule: { schemes: ['デザイナーと協業'] },
  },
  {
    slug: 'new-channels',
    title: '売り場をつくり直す',
    lead: '店の奥の工房、大使館の特注品、航空会社の客室。これまでと違う出口を見つけた事例です。',
    ruleText: 'テーマ「販路開拓」に分類した事例',
    rule: { themes: ['販路開拓'] },
  },
  {
    slug: 'region-together',
    title: '産地で組む、地域で育てる',
    lead: '一社ではなく、産地や行政・支援機関と組んで進めた事例を集めました。',
    ruleText: 'テーマ「産地ブランディング」、座組「産地内連携」「行政・支援機関の事業を活用」に分類した事例',
    rule: { themes: ['産地ブランディング'], schemes: ['産地内連携', '行政・支援機関の事業を活用'] },
  },
];

export const cardsForCollection = (c: Collection) => cards.filter((card) => matches(card, c.rule));
export const activeCollections = () =>
  COLLECTIONS.map((c) => ({ ...c, cards: cardsForCollection(c) })).filter((c) => c.cards.length >= MIN_COLLECTION);
export const collectionsOf = (card: Card) => activeCollections().filter((c) => c.cards.some((x) => x.slug === card.slug));

/* ---------- 注目の事例 ---------- */

/**
 * 編集部の注目（Notion の任意項目「編集部の注目」）があればそれを使う。
 * 無いあいだは、決まったルールで自動で選び、そのルールを画面に明記する（編集部の推薦とは書かない）。
 * ルール：座組図まで描けた事例を、新しい順に。同じ日のものは事例番号の大きい順。
 */
export function picks(n = 3): { cards: Card[]; editorial: boolean; rule: string } {
  const chosen = cards.filter((c) => c.featured);
  if (chosen.length) return { cards: chosen.slice(0, n), editorial: true, rule: '' };
  const withFlow = cards.filter((c) => c.teamFlow.length >= 3).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : caseNo(b) - caseNo(a)));
  return { cards: withFlow.slice(0, n), editorial: false, rule: '座組図（誰と組み、何が生まれたか）まで描けた事例を、新しい順に自動で選んでいます。' };
}

/* ---------- 関連事例（観点ごと） ---------- */

export interface RelatedGroup {
  key: string;
  label: string;
  /** なぜ関連するか（共通する分類） */
  reason: string;
  cards: Card[];
}

const shared = (a: string[], b: string[]) => a.filter((v) => b.includes(v));

/** 観点ごとに最大 n 件。共通の分類がない事例は出さない。ひとつの事例は一度だけ出す */
export function relatedGroups(card: Card, n = 3): RelatedGroup[] {
  const others = cards.filter((c) => c.id !== card.id);
  const used = new Set<string>();
  const groups: RelatedGroup[] = [];
  const add = (key: string, label: string, pick: (c: Card) => string[]) => {
    const list = others
      .map((c) => ({ c, common: pick(c) }))
      .filter((x) => x.common.length > 0 && !used.has(x.c.slug))
      .sort((a, b) => b.common.length - a.common.length || (a.c.date < b.c.date ? 1 : -1))
      .slice(0, n);
    if (!list.length) return;
    list.forEach((x) => used.add(x.c.slug));
    const commons = [...new Set(list.flatMap((x) => x.common))];
    groups.push({ key, label, reason: commons.slice(0, 3).join('・'), cards: list.map((x) => x.c) });
  };
  const myCh = challengesOf(card);
  const chLabel = (k: string) => CHALLENGES.find((c) => c.key === k)?.label ?? k;
  add('challenge', '同じ事業課題', (c) => shared(challengesOf(c), myCh).map(chLabel));
  add('material', '同じ素材・技術', (c) => shared(c.materials, card.materials));
  // 業種が重ならないのに、同じテーマに取り組んでいる事例
  add('cross', '異業種の似たアプローチ', (c) => (shared(c.industries, card.industries).length ? [] : shared(c.themes, card.themes)));
  add('scheme', '似た座組', (c) => shared(c.schemes, card.schemes));
  add('country', '同じ国', (c) => shared(c.countries, card.countries));
  return groups;
}

/* ---------- 検索用の索引（一覧・検索・保存で使う） ---------- */

export interface IndexEntry {
  slug: string;
  no: string;
  title: string;
  caseName: string;
  lede: string;
  date: string;
  countries: string[];
  codes: string[];
  industries: string[];
  materials: string[];
  themes: string[];
  schemes: string[];
  challenges: string[];
  /** キーワード検索の対象（本文の要約部分） */
  text: string;
}

export function indexEntry(c: Card): IndexEntry {
  return {
    slug: c.slug,
    no: caseNoLabel(c),
    title: c.title,
    caseName: c.caseName,
    lede: lede(c, 110),
    date: c.date,
    countries: c.countries.length ? c.countries : c.region ? [c.region] : [],
    codes: c.countries.map((n) => countryCode(n) ?? '').filter(Boolean),
    industries: c.industries,
    materials: c.materials,
    themes: c.themes,
    schemes: c.schemes,
    challenges: challengesOf(c),
    text: [c.title, c.caseName, c.breakdown, c.application, c.questions.join(' ')].join(' ').replace(/\s+/g, ' '),
  };
}

/* ---------- 分類の一覧（件数つき、多い順） ---------- */

export const FACETS: { key: string; label: string; pick: (c: Card) => string[]; kind?: TagKind }[] = [
  { key: 'challenge', label: '事業課題', pick: (c) => challengesOf(c) },
  { key: 'industry', label: '業種', pick: (c) => c.industries, kind: 'industry' },
  { key: 'material', label: '素材・技術', pick: (c) => c.materials, kind: 'material' },
  { key: 'theme', label: 'テーマ', pick: (c) => c.themes, kind: 'theme' },
  { key: 'scheme', label: '座組', pick: (c) => c.schemes, kind: 'scheme' },
  { key: 'country', label: '国', pick: (c) => (c.countries.length ? c.countries : c.region ? [c.region] : []), kind: 'country' },
];

export function facetValues(key: string) {
  const f = FACETS.find((x) => x.key === key)!;
  const counts = new Map<string, number>();
  for (const c of cards) for (const v of f.pick(c)) counts.set(v, (counts.get(v) || 0) + 1);
  const values = [...counts.entries()].map(([value, count]) => ({ value, count }));
  if (key === 'challenge') return CHALLENGES.filter((ch) => counts.get(ch.key)).map((ch) => ({ value: ch.key, label: ch.label, count: counts.get(ch.key)! }));
  return values.sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'ja')).map((v) => ({ ...v, label: v.value }));
}

/** 分類の値から、その一覧へのリンク（タグページがあればそちら） */
export function facetHref(key: string, value: string) {
  const f = FACETS.find((x) => x.key === key);
  if (f?.kind && hasTagPage(f.kind, value)) return tagPath(f.kind, value);
  return `/cards/?${key}=${encodeURIComponent(value)}`;
}
