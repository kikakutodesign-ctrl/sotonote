// これまでに送ったニュースレターの号（data/newsletter-state.json の記録から。送信済みのものだけ）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface PastIssue {
  date: string;
  subject: string;
  count: number;
}

export function pastIssues(): PastIssue[] {
  try {
    const s = JSON.parse(readFileSync(join(process.cwd(), 'data', 'newsletter-state.json'), 'utf8'));
    return ((s.issues ?? []) as { date: string; subject: string; sentOn?: string; ids?: string[] }[])
      .filter((i) => i.sentOn && i.subject)
      .map((i) => ({ date: i.date, subject: i.subject, count: i.ids?.length ?? 0 }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  } catch {
    return [];
  }
}
