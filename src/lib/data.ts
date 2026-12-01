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

export const events = (): EventItem[] => loadYaml<EventItem[]>('events.yaml').sort((a, b) => a.month - b.month);

export const features = (): Feature[] =>
  loadYaml<Feature[]>('features.yaml')
    .map((f) => ({ ...f, date: String(f.date).slice(0, 10) }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
