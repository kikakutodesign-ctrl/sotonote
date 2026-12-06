import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isPublishable } from '../../scripts/card-rules.mjs';
import { countrySlug } from './countries';
import type { Embed } from './embeds';

export interface TeamStep {
  role: string;
  name: string;
}

export interface Card {
  id: string;
  slug: string;
  title: string;
  caseName: string;
  region: string;
  /** 国（1つ目が主な国）。Notion の「国」。空のこともある */
  countries: string[];
  industries: string[];
  materials: string[];
  themes: string[];
  schemes: string[];
  /** 座組図（流れの順）。空のこともある */
  teamFlow: TeamStep[];
  /** 当事者の公式 SNS 投稿（クリックで読み込む）。空のこともある */
  embeds: Embed[];
  /** 編集部の注目（Notion の任意項目）。無ければ false */
  featured?: boolean;
  featuredNote?: string;
  /** 関連する支援実績（okunote.tokyo/case の URL）。Notion の任意項目。空のこともある */
  supportCase?: string;
  updatedAt?: string;
  breakdown: string;
  application: string;
  domestic: string;
  domesticLinks: string[];
  questions: string[];
  sourceUrl: string;
  primaryUrl: string;
  status: string;
  published: boolean;
  testData?: boolean;
  date: string;
}

// SOTONOTE_SAMPLE=1 は手元の表示確認用。GitHub Actions では設定しない。
const file = process.env.SOTONOTE_SAMPLE === '1' ? 'sample-cards.json' : 'cards.json';
const raw = JSON.parse(readFileSync(join(process.cwd(), 'data', file), 'utf8'));

export const DATA_SOURCE: string = (raw as { source?: string }).source ?? 'none';
/** サンプルデータのときは検索に載せない */
export const IS_SAMPLE = DATA_SOURCE !== 'notion';

const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

// キャッシュがどこから来たものでも、公開条件を満たさないカードは必ず落とす
export const cards: Card[] = ((raw as { cards: Card[] }).cards || [])
  .filter(isPublishable)
  .map((c) => ({ ...c, countries: c.countries ?? [], teamFlow: c.teamFlow ?? [], embeds: c.embeds ?? [], date: c.date || today }))
  .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug)));

export const TAG_KINDS = [
  { key: 'country', label: '国', pick: (c: Card) => c.countries },
  { key: 'region', label: '国・地域', pick: (c: Card) => (c.region ? [c.region] : []) },
  { key: 'industry', label: '業種', pick: (c: Card) => c.industries },
  { key: 'material', label: '素材・技術', pick: (c: Card) => c.materials },
  { key: 'theme', label: 'テーマ', pick: (c: Card) => c.themes },
  { key: 'scheme', label: '連携体制', pick: (c: Card) => c.schemes },
] as const;

export type TagKind = (typeof TAG_KINDS)[number]['key'];

/** 公開数が少ないうちは、2件以上あるタグだけページを作る */
export const MIN_TAG_CARDS = 2;

// メニューに出す国・地域（Notion の選択肢と同じ順）
export const REGIONS = ['イタリア', '北欧', 'ドイツ', 'イギリス', 'フランス', 'オランダ', 'スペイン', 'アメリカ', '台湾', '韓国'];

export const THEMES = ['自社ブランド', '新商品開発', '販路開拓', '産地ブランディング', '技能継承', 'サーキュラー', 'デザイン経営'];

export function tagValues(kind: TagKind) {
  const def = TAG_KINDS.find((k) => k.key === kind)!;
  const counts = new Map<string, number>();
  for (const c of cards) for (const v of def.pick(c)) counts.set(v, (counts.get(v) || 0) + 1);
  return [...counts.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'ja'));
}

export function cardsWithTag(kind: TagKind, value: string) {
  const def = TAG_KINDS.find((k) => k.key === kind)!;
  return cards.filter((c) => def.pick(c).includes(value));
}

export function hasTagPage(kind: TagKind, value: string) {
  return cardsWithTag(kind, value).length >= MIN_TAG_CARDS;
}

/** タグページの URL の末尾。国は /tags/country/it/ のように国コードにする */
export function tagSlug(kind: TagKind, value: string) {
  return kind === 'country' ? countrySlug(value) : value;
}

export function tagPath(kind: TagKind, value: string) {
  return `/tags/${kind}/${encodeURIComponent(tagSlug(kind, value))}/`;
}

/** 同じテーマか座組を持つカードを、重なりの多い順に3件 */
export function relatedCards(card: Card, n = 3) {
  const keys = new Set([...card.themes.map((t) => `t:${t}`), ...card.schemes.map((s) => `s:${s}`)]);
  return cards
    .filter((c) => c.id !== card.id)
    .map((c) => ({ c, score: [...c.themes.map((t) => `t:${t}`), ...c.schemes.map((s) => `s:${s}`)].filter((k) => keys.has(k)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (a.c.date < b.c.date ? 1 : -1))
    .slice(0, n)
    .map((x) => x.c);
}

export function excerpt(card: Card, len = 90) {
  const text = card.application.replace(/\s+/g, ' ').trim();
  return text.length > len ? `${text.slice(0, len)}…` : text;
}

/** 一覧の抜粋：「事例の分解」の「起点：」の1文（出典の注記は省く）。無ければ従来の抜粋 */
export function lede(card: Card, len = 110) {
  const line = card.breakdown.split(/\n+/).map((l) => l.trim()).find((l) => /^起点[：:]/.test(l));
  if (!line) return excerpt(card, len);
  let body = line.replace(/^起点[：:]\s*/, '');
  // 括弧の外にある最初の「。」までを1文とする
  let depth = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '（' || ch === '(') depth++;
    else if (ch === '）' || ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === '。' && depth === 0) {
      body = body.slice(0, i + 1);
      break;
    }
  }
  // 文末の「（〜による）」などの注記を外す
  body = body.replace(/（[^（）]*）(?=。$)/, '').trim();
  return body.length > len ? `${body.slice(0, len)}…` : body;
}

/** 掲載から14日以内なら「新着」 */
export function isNew(card: Card, days = 14) {
  const diff = (Date.parse(today) - Date.parse(card.date)) / 86_400_000;
  return diff >= 0 && diff <= days;
}

/** 一覧で開くときのリンク（タグページがあればそちら、無ければ絞り込み付きの一覧） */
export function browsePath(kind: TagKind, value: string) {
  return hasTagPage(kind, value) ? tagPath(kind, value) : `/cards/?${kind}=${encodeURIComponent(value)}`;
}

export function countWith(kind: TagKind, value: string) {
  return cardsWithTag(kind, value).length;
}
