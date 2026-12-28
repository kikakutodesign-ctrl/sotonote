// これまでに送ったニュースレターの号（data/newsletter-state.json の記録から。配信日を過ぎたものだけ）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildEmail } from '../../scripts/newsletter.mjs';
import { cards } from './cards';

export interface PastIssue {
  date: string;
  subject: string;
  count: number;
}

export function pastIssues(): PastIssue[] {
  try {
    // 予約送信の号には sentOn が入らないので、号の日付（配信日）を過ぎたものを配信済みとみなす
    const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
    const s = JSON.parse(readFileSync(join(process.cwd(), 'data', 'newsletter-state.json'), 'utf8'));
    return ((s.issues ?? []) as { date: string; subject: string; sentOn?: string; ids?: string[] }[])
      .filter((i) => i.subject && (i.sentOn || i.date < today))
      .map((i) => ({ date: i.date, subject: i.subject, count: i.ids?.length ?? 0 }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  } catch {
    return [];
  }
}

/** いちばん新しい配信済みの号（送信日の翌日以降）を、メールと同じ HTML で返す。配信停止のリンクは外す */
export function sampleIssue(): { date: string; html: string } | null {
  try {
    const s = JSON.parse(readFileSync(join(process.cwd(), 'data', 'newsletter-state.json'), 'utf8'));
    const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
    const byId = new Map(cards.map((c) => [c.id, c]));
    const sent = ((s.issues ?? []) as { date: string; ids?: string[] }[]).filter((i) => i.date < today).sort((a, b) => (a.date < b.date ? 1 : -1));
    for (const i of sent) {
      const items = (i.ids ?? []).map((id) => byId.get(id)).filter((c) => c !== undefined);
      if (!items.length) continue;
      // 見本では登録特典の案内を出さない（登録した人だけに見せるため）
      const { html } = buildEmail(items, { today: i.date, guide: false });
      return { date: i.date, html: html.replace('<head>', '<head><base target="_blank">').replace(/<a href="\[unsubscribe\]"[^>]*>(.*?)<\/a>/, '$1') };
    }
  } catch {
    // 記録が読めないときは見本を出さない
  }
  return null;
}
