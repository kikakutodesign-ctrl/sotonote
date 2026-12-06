import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';

function loadYaml<T>(file: string): T {
  const text = readFileSync(join(process.cwd(), 'data', file), 'utf8');
  return (yaml.load(text) as T) ?? ([] as unknown as T);
}

export interface EventItem {
  name: string;
  kind: string;
  city?: string;
  country?: string;
  month: number;
  dates?: string;
  url: string;
  note?: string;
}

export interface Award {
  name: string;
  country: string;
  url: string;
  edition: string;
  entry: string;
  deadline?: string;
  results?: string;
  ceremony?: string;
  status: string;
}

/** 海外アワードの応募スケジュール（data/awards.yaml の並び順のまま） */
export const awards = (): Award[] => loadYaml<Award[]>('awards.yaml').map((a) => ({ ...a, edition: String(a.edition), deadline: a.deadline ? String(a.deadline).slice(0, 10) : '' }));

/** 締切とビルドした日（日本時間）を比べた応募の状況 */
export function awardState(a: Award): '受付中' | '締切済み' | '' {
  if (!a.deadline) return '';
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  return a.deadline >= today ? '受付中' : '締切済み';
}

/** 株式会社オクノテのコラム（scripts/fetch-columns.mjs が okunote.tokyo/column から取得） */
export interface Column {
  url: string;
  title: string;
  category: string;
  excerpt: string;
}

export const EVENT_KINDS = ['デザインウィーク', '見本市', 'アワード'];

export const events = (): EventItem[] => loadYaml<EventItem[]>('events.yaml').sort((a, b) => a.month - b.month);

/** ビルドした月（日本時間）から順に並べる。今月のものも含める */
export function thisMonth(): number {
  return Number(new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 7));
}
export function upcomingEvents(): EventItem[] {
  const m = thisMonth();
  return events().sort((a, b) => ((a.month - m + 12) % 12) - ((b.month - m + 12) % 12));
}

/** 株式会社オクノテの支援実績（scripts/fetch-cases.mjs が okunote.tokyo/case から取得） */
export interface SupportCase {
  url: string;
  title: string;
  categories: string[];
}

/** Notion で指定した URL の実績。一覧に無いとき（取得失敗・削除済み）は null で、カードを出さない */
export function supportCase(url?: string): SupportCase | null {
  if (!url) return null;
  try {
    const list: SupportCase[] = JSON.parse(readFileSync(join(process.cwd(), 'data', 'cases.json'), 'utf8')).cases ?? [];
    return list.find((c) => c.url === url) ?? null;
  } catch {
    return null;
  }
}

export function columns(): Column[] {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), 'data', 'columns.json'), 'utf8')).columns ?? [];
  } catch {
    return [];
  }
}
