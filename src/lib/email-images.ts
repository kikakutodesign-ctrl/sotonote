// メール用の画像（PNG）を作る共通処理。Gmail などは SVG を表示しないので、ビルド時に PNG にする。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import type { Card } from './cards';
import { countryCode } from './countries';
import { cardIllustration, illustrationDataUri } from './illustrations';

export const FONT = join(process.cwd(), 'assets/fonts/NotoSansJP-Bold-subset.ttf');

export function flagSvg(code: string) {
  return readFileSync(join(process.cwd(), 'node_modules/flag-icons/flags/4x3', `${code}.svg`));
}

export function flagUri(name: string) {
  const code = countryCode(name);
  return code ? `data:image/svg+xml;base64,${flagSvg(code).toString('base64')}` : null;
}

export function illustrationOf(card: Card) {
  const ill = cardIllustration(card);
  return ill ? illustrationDataUri(ill, ill.color) : null;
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
