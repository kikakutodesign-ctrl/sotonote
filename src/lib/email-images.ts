// メール用の画像（PNG）を作る共通処理。Gmail などは SVG を表示しないので、ビルド時に PNG にする。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import type { Card } from './cards';
import { countryCode } from './countries';
import { cardIllustration } from './illustrations';
import { toneOf, TONES, patternSvg, readDuotone } from './plate';

export const FONT = join(process.cwd(), 'assets/fonts/NotoSansJP-Bold-subset.ttf');

export function flagSvg(code: string) {
  return readFileSync(join(process.cwd(), 'node_modules/flag-icons/flags/4x3', `${code}.svg`));
}

export function flagUri(name: string) {
  const code = countryCode(name);
  return code ? `data:image/svg+xml;base64,${flagSvg(code).toString('base64')}` : null;
}

/** イラスト（サイトの図版と同じカラフルな塗り分け）の data URI */
export function illustrationOf(card: Card) {
  const ill = cardIllustration(card);
  if (!ill) return null;
  const svg = readDuotone(ill.key, ill.file, toneOf(card));
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

/** 図版の地と模様（サイトの図版と同じ）。w×h の SVG の中に置く部品 */
export function plateBackground(card: Card, w: number, h: number) {
  const tone = toneOf(card);
  const pattern = patternSvg(card, tone).replace(/^<svg\b[^>]*>/, `<svg x="0" y="0" width="${w}" height="${h}" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">`);
  return `<rect width="${w}" height="${h}" fill="${TONES[tone].bg}"/>${pattern}`;
}

/** 事例名から、末尾の原語表記（括弧）を外したもの */
export const shortCaseName = (card: Card) => (card.caseName || card.title).replace(/[（(][^（()）]*[)）]\s*$/, '').trim() || card.title;

export function toPng(svg: string | Buffer, width: number) {
  return new Resvg(svg, {
    font: { fontFiles: [FONT], loadSystemFonts: false, defaultFontFamily: 'Noto Sans JP' },
    fitTo: { mode: 'width', value: width },
  })
    .render()
    .asPng();
}

export const pngResponse = (png: Uint8Array) => new Response(png, { headers: { 'Content-Type': 'image/png' } });
