// 海外アワードの日程を見直すリマインダ（GitHub の Issue の本文を作る）。
// .github/workflows/award-reminder.yml が年2回（6月1日・12月1日）に動かす。
import { readFileSync, writeFileSync } from 'node:fs';
import yaml from 'js-yaml';

const awards = yaml.load(readFileSync(new URL('../data/awards.yaml', import.meta.url), 'utf8')) ?? [];
const today = process.env.TODAY || new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

const rows = awards.map((a) => {
  const dl = a.deadline ? String(a.deadline).slice(0, 10) : '';
  const why = [];
  if (a.status !== '確定') why.push('日程が「例年の目安」のまま');
  if (dl && dl < today) why.push(`締切（${dl}）を過ぎた。次の回の日程に`);
  return { a, why };
});
const todo = rows.filter((r) => r.why.length);

const body = [
  `${today} 時点の \`data/awards.yaml\`（サイトの /events/#awards）の見直しです。`,
  '',
  '公式サイトで新しい日程が出ていれば、entry・deadline・results・ceremony・edition・status を書き換えてください。Claude に「アワードの日程を更新して」と頼めば調べて直します。',
  '',
  `## 見直しが要るもの（${todo.length}件）`,
  ...todo.map(({ a, why }) => `- [ ] [${a.name}](${a.url})：${why.join('／')}`),
  '',
  '## そのほか（確定・受付中）',
  ...rows.filter((r) => !r.why.length).map(({ a }) => `- ${a.name}：締切 ${a.deadline || '—'}`),
  '',
  '更新して main に入れたら、この Issue を閉じてください。',
].join('\n');

writeFileSync(process.env.OUT || 'award-reminder.md', `${body}\n`);
console.log(body);
