// 事例の図版（プレート）。写真を使わない編集方針のもとで、素材・技術から決まる細い線の模様と、
// 代表が選んだイラスト（unDraw）を墨とネイビーの2色に塗り直したものを重ねる。
// 同じ事例は毎回同じ図版になる（スラッグから決まる乱数）。OGP・メール用の画像（scripts/cover.mjs）は別。
import { readFileSync } from 'node:fs';
import { patternOf, seededRandom } from '../../scripts/cover.mjs';
import { ILLUSTRATION_DIR, recolor } from '../../scripts/illustrations.mjs';
import { cardIllustration } from './illustrations';
import type { Card } from './cards';

export type Tone = 'white' | 'stone' | 'clay' | 'signal';
export const TONES: Record<Tone, { bg: string; line: string; accent: string }> = {
  white: { bg: '#ffffff', line: 'rgba(31,58,104,.14)', accent: '#1f3a68' },
  stone: { bg: '#eaeef5', line: 'rgba(31,58,104,.15)', accent: '#1f3a68' },
  clay: { bg: '#dde4ef', line: 'rgba(31,58,104,.18)', accent: '#1f3a68' },
  signal: { bg: '#e3e9f3', line: 'rgba(31,58,104,.18)', accent: '#1f3a68' },
};

/** 模様の種類ごとの地の色。種類が同じでも、事例ごとに少しずらす */
const TONE_BY_PATTERN: Record<string, Tone[]> = {
  weave: ['signal', 'stone'],
  wood: ['stone', 'clay'],
  metal: ['white', 'stone'],
  paper: ['white', 'clay'],
  circles: ['clay', 'white'],
  layers: ['white', 'signal'],
  dots: ['stone', 'white', 'signal'],
  grid: ['white', 'stone'],
};

export function toneOf(card: Card): Tone {
  const list = TONE_BY_PATTERN[patternOf(card)] ?? ['white'];
  const r = seededRandom(`${card.slug}:tone`)();
  return list[Math.floor(r * list.length)];
}

/** 模様（1000×1000 の正方形に描き、表示側で切り抜く）。線は細く、地の色に溶けるように */
export function patternSvg(card: Card, tone: Tone = toneOf(card)): string {
  const kind = patternOf(card);
  const rnd = seededRandom(`${card.slug}:plate`);
  const { line } = TONES[tone];
  const s = `stroke="${line}" stroke-width="1.2" fill="none" vector-effect="non-scaling-stroke"`;
  let body = '';
  const step = 26 + Math.floor(rnd() * 10);
  switch (kind) {
    case 'weave': {
      // 経糸と緯糸が交互に浮き沈みする織り
      for (let y = 0; y < 1000; y += step) for (let x = 0; x < 1000; x += step) {
        const odd = ((x + y) / step) % 2 === 0;
        body += odd ? `<path d="M${x + 4} ${y + step / 2}h${step - 8}"/>` : `<path d="M${x + step / 2} ${y + 4}v${step - 8}"/>`;
      }
      break;
    }
    case 'wood': {
      // 年輪：中心のずれた楕円の弧
      const cx = 200 + rnd() * 600;
      const cy = 1100 + rnd() * 200;
      for (let r = 60; r < 1500; r += 22 + rnd() * 16) body += `<ellipse cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" rx="${(r * 1.5).toFixed(0)}" ry="${r.toFixed(0)}"/>`;
      break;
    }
    case 'metal': {
      // ヘアライン：細かい平行線
      for (let y = 0; y < 1000; y += 9) body += `<path d="M0 ${y}H1000" opacity="${(0.35 + rnd() * 0.65).toFixed(2)}"/>`;
      break;
    }
    case 'paper': {
      // 重ねた紙と折り目
      for (let i = 0; i < 9; i++) {
        const y = 120 + i * 95 + rnd() * 20;
        body += `<path d="M${(rnd() * 120).toFixed(0)} ${y.toFixed(0)}L${(880 + rnd() * 120).toFixed(0)} ${(y - 40 + rnd() * 80).toFixed(0)}"/>`;
      }
      body += `<path d="M0 0L1000 1000M1000 0L520 480"/>`;
      break;
    }
    case 'circles': {
      const cx = 300 + rnd() * 400;
      for (let r = 40; r < 900; r += 34) body += `<circle cx="${cx.toFixed(0)}" cy="520" r="${r}"/>`;
      break;
    }
    case 'layers': {
      // 積層：段々の等高線
      for (let i = 0; i < 40; i++) {
        const y = 40 + i * 24;
        const w = 200 + Math.abs(Math.sin(i / 5 + rnd())) * 700;
        body += `<path d="M${(500 - w / 2).toFixed(0)} ${y}h${w.toFixed(0)}"/>`;
      }
      break;
    }
    case 'dots': {
      for (let y = step / 2; y < 1000; y += step) for (let x = step / 2; x < 1000; x += step) {
        const r = 1.2 + rnd() * 2.6;
        body += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(1)}" fill="${line}" stroke="none"/>`;
      }
      break;
    }
    default: {
      for (let v = 0; v <= 1000; v += 50) body += `<path d="M${v} 0V1000M0 ${v}H1000"/>`;
    }
  }
  return `<svg class="plate-pattern" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><g ${s}>${body}</g></svg>`;
}

/* ---------- イラストを2色に塗り直す ---------- */

const hex = (h: string) => {
  const n = parseInt(h.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const lum = (c: number[]) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

/** unDraw の SVG を「青みの墨〜青みの白」の濃淡と差し色1色にする。差し色（#6c63ff）だけ accent に置き換える。
 *  濃淡はネイビー（#1f3a68）を白で薄めた色だけで作る。いちばん濃いところでも差し色の半分ほどの濃さにとどめ、差し色だけが締まって見えるように */
export function duotone(svgText: string, accent: string, paper = '#f4f6fb', ink = '#8493ad') {
  const P = hex(paper);
  const I = hex(ink);
  // 差し色は先に印をつけておき、濃淡の置き換えから外す
  const marked = recolor(svgText, '#ACCE57');
  return marked
    .replace(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi, (m) => {
      if (m.toUpperCase() === '#ACCE57') return accent;
      const full = m.length === 4 ? `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}` : m;
      const L = lum(hex(full));
      // 明るい色ほど紙に寄せる。肌色などの中間色も、くすんだ灰に落ち着く
      return toHex(mix(I, P, Math.min(1, Math.pow(L, 0.85) * 1.08)));
    })
    .replace(/\bfill="(white|black)"/gi, (_, c) => `fill="${c.toLowerCase() === 'white' ? paper : ink}"`);
}

/** 事例の図版のイラスト（2色版）の URL。無ければ null */
export function plateIllustration(card: Card, tone: Tone = toneOf(card)) {
  const ill = cardIllustration(card);
  if (!ill) return null;
  return { key: ill.key, file: ill.file, id: ill.id, tone, src: `/illustrations/duo/${ill.id}-${tone}.svg` };
}

export function readDuotone(key: string, file: string, tone: Tone) {
  const text = readFileSync(new URL(`${key}/${file}`, ILLUSTRATION_DIR), 'utf8');
  return duotone(text, TONES[tone].accent);
}

/** 事例名の原語（最後の括弧の中）。無ければ事例名そのもの */
export function originalName(card: Card) {
  const m = card.caseName.match(/[（(]([^（）()]+)[）)]\s*$/);
  return m ? m[1] : card.caseName;
}
