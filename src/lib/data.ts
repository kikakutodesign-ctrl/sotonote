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

export interface Feature {
  slug: string;
  title: string;
  date: string;
  lead?: string;
  cards?: string[];
  body?: string;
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

export const features = (): Feature[] =>
  loadYaml<Feature[]>('features.yaml')
    .map((f) => ({ ...f, date: String(f.date).slice(0, 10) }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
