// 事例ごとの表紙の図柄（SVG）。写真の代わりに、データから抽象的な模様を作る。
// ・背景色は主な国の地域で決める（countries.mjs の AREAS）
// ・模様は 素材・技術 → 業種 の順で、最初に当てはまったもので決める
// ・スラッグから決まる乱数で少しずつ変える（同じ事例は毎回同じ図柄）
// サイト（src/lib/cover.ts）と OGP 画像（src/pages/og/[slug].png.ts）の両方から使う。
import { AREAS, areaOf } from './countries.mjs';

const MATERIAL_PATTERNS = {
  '織り・編み': 'weave',
  紙: 'paper',
  '3Dプリント': 'layers',
  再生素材: 'dots',
  プレス: 'metal',
  切削: 'metal',
  鋳造: 'metal',
};
const INDUSTRY_PATTERNS = {
  繊維: 'weave',
  木工: 'wood',
  家具: 'wood',
  金属加工: 'metal',
  陶磁器: 'circles',
  ガラス: 'circles',
  樹脂: 'layers',
};

/** 模様の種類 */
export function patternOf(card) {
  for (const m of card.materials || []) if (MATERIAL_PATTERNS[m]) return MATERIAL_PATTERNS[m];
  for (const i of card.industries || []) if (INDUSTRY_PATTERNS[i]) return INDUSTRY_PATTERNS[i];
  return 'grid';
}

/** 表紙の地域（主な国から。国が無いときは「その他」） */
export function coverArea(card) {
  return areaOf((card.countries || [])[0]);
}

/** イラストの差し色（地域の地色。生成りの「その他」はサイトの緑） */
export function accentOf(card) {
  const area = coverArea(card);
  return area === 'その他' ? '#1f5f5b' : AREAS[area].bg;
}

/** #rrggbb を白っぽい紙色と混ぜる（イラストを載せる明るい地） */
function tint(hex, amount = 0.86, paper = [251, 250, 246]) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return `#${c.map((v, i) => Math.round(v * (1 - amount) + paper[i] * amount).toString(16).padStart(2, '0')).join('')}`;
}

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** スラッグから決まる乱数（FNV-1a → mulberry32） */
export function seededRandom(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n) => Math.round(n * 10) / 10;

/** 模様の SVG 要素（<defs> と本体）を作る */
function patternBody(kind, rnd, w, h, color, id) {
  const between = (a, b) => a + (b - a) * rnd();
  const sw = `stroke="${color}" fill="none"`;
  switch (kind) {
    case 'weave': {
      // 織り目：縦と横の糸を市松に並べた格子
      const u = Math.round(between(14, 22));
      const g = u / 4;
      const hl = (x, y) => [1, 2, 3].map((k) => `<line x1="${x}" y1="${y + g * k}" x2="${x + u}" y2="${y + g * k}"/>`).join('');
      const vl = (x, y) => [1, 2, 3].map((k) => `<line x1="${x + g * k}" y1="${y}" x2="${x + g * k}" y2="${y + u}"/>`).join('');
      const rot = Math.round(between(-12, 12));
      return `<defs><pattern id="${id}" width="${u * 2}" height="${u * 2}" patternUnits="userSpaceOnUse" patternTransform="rotate(${rot})"><g ${sw} stroke-width="1.3">${hl(0, 0)}${vl(u, 0)}${vl(0, u)}${hl(u, u)}</g></pattern></defs><rect width="${w}" height="${h}" fill="url(#${id})"/>`;
    }
    case 'wood': {
      // 木目：振れ幅の違う波線を重ねる
      const gap = between(16, 24);
      const len = between(140, 220);
      const lines = [];
      for (let y = -gap; y < h + gap; y += gap) {
        const a = between(4, 16);
        const off = -between(0, len);
        let d = `M${r1(off)} ${r1(y)} Q${r1(off + len / 4)} ${r1(y - a)} ${r1(off + len / 2)} ${r1(y)}`;
        for (let x = off + len; x < w + len; x += len / 2) d += ` T${r1(x)} ${r1(y)}`;
        lines.push(`<path d="${d}"/>`);
      }
      return `<g ${sw} stroke-width="1.4">${lines.join('')}</g>`;
    }
    case 'metal': {
      // 金属：細い斜線か、同心円（乱数で選ぶ）
      if (rnd() < 0.5) {
        const s = Math.round(between(7, 11));
        const rot = Math.round(between(28, 62));
        return `<defs><pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse" patternTransform="rotate(${rot})"><line x1="0" y1="0" x2="0" y2="${s}" ${sw} stroke-width="1"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#${id})"/>`;
      }
      const cx = r1(between(w * 0.55, w * 0.95));
      const cy = r1(between(h * 0.1, h * 0.9));
      const step = between(9, 14);
      const max = Math.hypot(w, h);
      const rings = [];
      for (let r = step; r < max; r += step) rings.push(`<circle cx="${cx}" cy="${cy}" r="${r1(r)}"/>`);
      return `<g ${sw} stroke-width="1">${rings.join('')}</g>`;
    }
    case 'paper': {
      // 紙：山折り（実線）と谷折り（点線）を交互に
      const step = between(70, 110);
      const slant = between(-0.5, 0.5) * h;
      const lines = [];
      let i = 0;
      for (let x = -Math.abs(slant) - step; x < w + Math.abs(slant) + step; x += step, i++) {
        const dash = i % 2 ? ' stroke-dasharray="7 6"' : '';
        lines.push(`<line x1="${r1(x)}" y1="0" x2="${r1(x + slant)}" y2="${h}"${dash}/>`);
      }
      // 斜めに一本、折り返しの線
      const y0 = between(h * 0.2, h * 0.8);
      lines.push(`<line x1="0" y1="${r1(y0)}" x2="${w}" y2="${r1(y0 + between(-0.4, 0.4) * h)}" stroke-dasharray="7 6"/>`);
      return `<g ${sw} stroke-width="1.6">${lines.join('')}</g>`;
    }
    case 'circles': {
      // 陶磁器・ガラス：円の重なり
      const n = Math.round(between(9, 14));
      const unit = Math.min(w, h);
      const cs = [];
      for (let k = 0; k < n; k++) cs.push(`<circle cx="${r1(between(0, w))}" cy="${r1(between(0, h))}" r="${r1(between(0.18, 0.55) * unit)}"/>`);
      return `<g ${sw} stroke-width="1.6">${cs.join('')}</g>`;
    }
    case 'layers': {
      // 樹脂・3Dプリント：積層を思わせる細い横線
      const s = between(5, 8);
      return `<defs><pattern id="${id}" width="40" height="${r1(s)}" patternUnits="userSpaceOnUse" patternTransform="rotate(${r1(between(-4, 4))})"><line x1="0" y1="${r1(s / 2)}" x2="40" y2="${r1(s / 2)}" ${sw} stroke-width="1"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#${id})"/>`;
    }
    case 'dots': {
      // 再生素材：大小の点
      const t = Math.round(between(64, 90));
      const dots = [];
      for (let k = 0; k < 7; k++) {
        // タイルの端で点が欠けないよう、半径の分だけ内側に置く
        const r = k < 2 ? between(5, 9) : between(1.5, 3.5);
        dots.push(`<circle cx="${r1(between(r + 1, t - r - 1))}" cy="${r1(between(r + 1, t - r - 1))}" r="${r1(r)}"/>`);
      }
      return `<defs><pattern id="${id}" width="${t}" height="${t}" patternUnits="userSpaceOnUse"><g fill="${color}">${dots.join('')}</g></pattern></defs><rect width="${w}" height="${h}" fill="url(#${id})"/>`;
    }
    default: {
      // 当てはまらないとき：細かい点線のグリッド
      const s = Math.round(between(18, 26));
      return `<defs><pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><path d="M0 0H${s}M0 0V${s}" ${sw} stroke-width="1" stroke-dasharray="1.5 3.5"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#${id})"/>`;
    }
  }
}

/**
 * 表紙の図柄（文字なし）の SVG。
 * w×h は viewBox。表示側で preserveAspectRatio="xMidYMid slice" により切り抜くので、
 * スマートフォンで縦横比を変えても模様は潰れない。
 */
export function coverSvg(card, { w = 800, h = 450, idPrefix = 'cv', inner = false, light = false } = {}) {
  const area = AREAS[coverArea(card)];
  const rnd = seededRandom(card.slug);
  const id = `${idPrefix}-${card.slug}`;
  // light：イラストを載せるときの明るい地（地色を薄めた紙色に、地色の模様をうっすら）
  const accent = accentOf(card);
  const bg = light ? (coverArea(card) === 'その他' ? area.bg : tint(area.bg)) : area.bg;
  const line = light ? rgba(accent, 0.16) : area.line;
  const body = `<rect width="${w}" height="${h}" fill="${bg}"/>${patternBody(patternOf(card), rnd, w, h, line, id)}`;
  if (inner) return body;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${body}</svg>`;
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 見出しを OGP 用に折り返す（全角スペースで区切った塊を優先して行に詰める） */
export function wrapTitle(title, maxUnits = 19, maxLines = 3) {
  const width = (s) => [...s].reduce((n, ch) => n + (/[\x20-\x7e]/.test(ch) ? 0.55 : 1), 0);
  const lines = [];
  let cur = '';
  const push = () => {
    if (cur) lines.push(cur);
    cur = '';
  };
  for (const seg of String(title).split(/[　]+/).filter(Boolean)) {
    if (cur && width(cur) + width(seg) <= maxUnits) {
      cur += `　${seg}`;
      continue;
    }
    push();
    for (const ch of seg) {
      if (width(cur + ch) > maxUnits) push();
      cur += ch;
    }
  }
  push();
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].slice(0, -1)}…`;
    return kept;
  }
  return lines;
}

/**
 * OGP 画像（1200×630）の SVG。図柄の上に、主な国の国旗＋国名と見出しを置く。
 * flag は国旗 SVG の data URI（無ければ地球のアイコン）。
 */
export function ogSvg(card, { flag = null, countryName = '', siteName = 'ソトノテ', font = 'Noto Sans JP', illustration = null, background = null, ink = '#181818', brand = '#1f3a68' } = {}) {
  const W = 1200;
  const H = 630;
  const lines = wrapTitle(card.title);
  // 札は下にそろえ、見出しの行数に合わせて高さを変える
  const lastY = H - 48 - 56;
  const titleY = lastY - (lines.length - 1) * 70;
  const countryY = titleY - 84;
  const plateY = countryY - 76;
  const fy = countryY - 29;
  const globe = `<g transform="translate(80 ${fy})" fill="none" stroke="${ink}" stroke-width="2.4"><circle cx="22" cy="18" r="17"/><ellipse cx="22" cy="18" rx="7.5" ry="17"/><path d="M5 18H39M8 9H36M8 27H36"/></g>`;
  const flagEl = flag ? `<image href="${flag}" x="80" y="${fy}" width="48" height="36" preserveAspectRatio="none"/><rect x="80" y="${fy}" width="48" height="36" fill="none" stroke="rgba(24,24,24,.25)"/>` : globe;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
${background ?? coverSvg(card, { w: W, h: H, idPrefix: 'og', inner: true, light: Boolean(illustration) })}
${illustration ? `<image href="${illustration}" x="560" y="40" width="592" height="${Math.max(120, plateY - 56)}" preserveAspectRatio="xMaxYMax meet"/>` : ''}
<rect x="48" y="${plateY}" width="${W - 96}" height="${H - 48 - plateY}" rx="18" fill="#fbfaf6"${illustration ? ' stroke="rgba(24,24,24,.14)"' : ''}/>
${flagEl}
<text x="142" y="${countryY}" font-family="${font}" font-weight="700" font-size="30" fill="${ink}">${esc(countryName)}</text>
${lines.map((l, i) => `<text x="80" y="${titleY + i * 70}" font-family="${font}" font-weight="700" font-size="52" fill="${ink}">${esc(l)}</text>`).join('\n')}
<rect x="48" y="48" width="236" height="72" rx="12" fill="#fbfaf6"${illustration ? ' stroke="rgba(24,24,24,.14)"' : ''}/>
<text x="166" y="96" text-anchor="middle" font-family="${font}" font-weight="700" font-size="32" letter-spacing="8" fill="${brand}">${esc(siteName)}</text>
</svg>`;
}
