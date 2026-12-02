// 表紙に重ねるイラスト（unDraw などから代表が1点ずつダウンロードしたもの）。
// assets/illustrations/<図柄の種類>/*.svg に置く。種類は cover.mjs の patternOf と同じ
// （weave / wood / metal / paper / circles / layers / dots / grid）。どれにも無ければ common から選ぶ。
// どちらも空なら、イラストなし（これまでの模様だけの表紙）。
// 同じ事例には毎回同じイラストが当たる（スラッグから決まる乱数）。
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { patternOf, seededRandom } from './cover.mjs';

// Astro のビルドではこのファイルが別の場所にまとめられるので、作業フォルダ（リポジトリの直下）から数える
export const ILLUSTRATION_DIR = new URL('assets/illustrations/', pathToFileURL(`${process.cwd()}/`));
export const ILLUSTRATION_KEYS = ['weave', 'wood', 'metal', 'paper', 'circles', 'layers', 'dots', 'grid', 'common'];

/** unDraw の既定の差し色。ダウンロード時は色を変えずに保存する（この色を地域の色に置き換える） */
const UNDRAW_ACCENT = /#6c63ff\b/gi;

/** フォルダを読んで { 種類: [ファイル名…] } を返す（名前順） */
export function loadLibrary(dir = ILLUSTRATION_DIR) {
  const lib = {};
  for (const key of ILLUSTRATION_KEYS) {
    const sub = new URL(`${key}/`, dir);
    let files = [];
    try {
      if (statSync(sub).isDirectory()) files = readdirSync(sub).filter((f) => f.toLowerCase().endsWith('.svg')).sort();
    } catch {
      // フォルダが無い種類は空
    }
    lib[key] = files;
  }
  return lib;
}

/** 事例に当てるイラスト。{ key, file, id } か null */
export function illustrationOf(card, lib) {
  const kind = patternOf(card);
  const key = lib[kind]?.length ? kind : lib.common?.length ? 'common' : null;
  if (!key) return null;
  const files = lib[key];
  const file = files[Math.floor(seededRandom(`${card.slug}:illustration`)() * files.length)];
  const id = `${key}-${basename(file, '.svg').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x'}`;
  return { key, file, id };
}

/**
 * 差し色を置き換え、外側の <svg> の幅・高さを外す（表示側で大きさを決める）。
 * スクリプトやイベント属性・外部参照は取り除く。
 */
export function recolor(svgText, color) {
  return String(svgText)
    .replace(/<\?xml[^>]*>/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+="[^"]*"/gi, '')
    .replace(/\s(?:xlink:)?href="(?!#|data:)[^"]*"/gi, '')
    .replace(UNDRAW_ACCENT, color)
    .replace(/<svg\b([^>]*)>/i, (_, attrs) => `<svg${attrs.replace(/\s(?:width|height)="[^"]*"/gi, '')}>`)
    .trim();
}

/** イラストの SVG を読み、差し色を変えて返す */
export function readIllustration(ill, color, dir = ILLUSTRATION_DIR) {
  return recolor(readFileSync(new URL(`${ill.key}/${ill.file}`, dir), 'utf8'), color);
}

/** OGP など、別の SVG の中に置くための data URI */
export function illustrationDataUri(ill, color, dir = ILLUSTRATION_DIR) {
  return `data:image/svg+xml;base64,${Buffer.from(readIllustration(ill, color, dir)).toString('base64')}`;
}
