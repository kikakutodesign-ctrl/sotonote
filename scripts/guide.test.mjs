import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE, guideOpen } from './guide.mjs';
import { buildEmail } from './newsletter.mjs';

const card = { slug: 'a', title: '見出し　副題', caseName: '例', countries: ['イタリア'], industries: ['家具'], breakdown: '起点：はじまり。' };

test('事例集は、日本時間の提供開始日の 0:00 から出る', () => {
  delete process.env.GUIDE_PREVIEW;
  assert.equal(guideOpen(new Date('2027-01-18T14:59:59Z')), false);
  assert.equal(guideOpen(new Date('2027-01-18T15:00:00Z')), true);
});

test('メールの案内は、提供開始日以降の号にだけ入る', () => {
  const before = buildEmail([card], { today: '2027-01-15' });
  const after = buildEmail([card], { today: '2027-01-22' });
  assert.ok(!before.html.includes(GUIDE.path) && !before.text.includes(GUIDE.path));
  assert.ok(after.html.includes(GUIDE.path) && after.text.includes(GUIDE.path));
});
