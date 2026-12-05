// サイト共通の OGP 画像（1200×630）。トップや一覧など、事例ごとの画像がないページで使う。
// 事例の図版と同じ配色（紙の地・ネイビーの文字・カラフルなイラスト）で、ビルド時に作る。
import type { APIRoute } from 'astro';
import { readDuotone, TONES } from '../lib/plate';
import { SITE } from '../lib/site';
import { toPng, pngResponse } from '../lib/email-images';

export const GET: APIRoute = () => {
  const W = 1200;
  const H = 630;
  const t = TONES.white;
  const ill = Buffer.from(readDuotone('common', 'undraw_making-art_c05m.svg', 'white')).toString('base64');
  const font = 'Noto Sans JP';
  // 点の模様（図版の「dots」と同じ雰囲気）
  let dots = '';
  for (let y = 18; y < H; y += 30) for (let x = 18; x < W; x += 30) dots += `<circle cx="${x}" cy="${y}" r="1.6"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#f5f3ee"/>
<g fill="${t.line}">${dots}</g>
<rect x="0" y="0" width="16" height="${H}" fill="#1f3a68"/>
<image href="data:image/svg+xml;base64,${ill}" x="815" y="150" width="335" height="335" preserveAspectRatio="xMidYMid meet"/>
<text x="88" y="132" font-family="${font}" font-weight="700" font-size="34" letter-spacing="10" fill="#1f3a68">${SITE.name}</text>
<text x="88" y="300" font-family="${font}" font-weight="700" font-size="74" fill="#181818">海の向こうの、</text>
<rect x="88" y="366" width="378" height="30" fill="#dfe5f0"/>
<text x="88" y="392" font-family="${font}" font-weight="700" font-size="74" fill="#1f3a68">ものづくり<tspan fill="#181818">企業たち</tspan></text>
<text x="88" y="500" font-family="${font}" font-weight="700" font-size="28" fill="#57544c">海外の事例を、日本の町工場・産地の視点で読み替える</text>
</svg>`;
  return pngResponse(toPng(svg, W));
};
