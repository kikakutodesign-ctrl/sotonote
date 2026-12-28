// 登録特典の事例集 PDF。提供開始日（日本時間）より前のビルド・配信では、PDF も案内文も出さない。
// 本体は assets/downloads/ に置き、src/pages/downloads/[file].pdf.ts が書き出す。
export const GUIDE = {
  title: '廃材から始まる、新しい商い　海外のものづくり事例10選',
  spec: 'PDF・A4判・16ページ',
  file: 'haizai-10cases',
  path: '/downloads/haizai-10cases.pdf',
  /** 提供開始日（日本時間） */
  start: '2027-01-19',
};

/** その日に提供しているか。date は 'YYYY-MM-DD'（日本時間） */
export const guideOpenOn = (date) => date >= GUIDE.start;

/** いま提供しているか。GUIDE_PREVIEW=1 のときは開始日前でも出す（手元での確認用） */
export function guideOpen(now = new Date()) {
  if (process.env.GUIDE_PREVIEW === '1') return true;
  return guideOpenOn(new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10));
}
