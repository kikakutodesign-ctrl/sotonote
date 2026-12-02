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

const idOf = (key, file) => `${key}-${basename(file, '.svg').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x'}`;

/** 事例の候補：合う種類のフォルダと common を合わせたもの（スラッグで決まる順に並べる） */
function candidatesOf(card, lib) {
  const kind = patternOf(card);
  const list = [...(lib[kind] || []).map((file) => ({ key: kind, file })), ...(kind === 'common' ? [] : (lib.common || []).map((file) => ({ key: 'common', file })))];
  const rnd = seededRandom(`${card.slug}:illustration`);
  return list.map((c) => ({ ...c, id: idOf(c.key, c.file), r: rnd() })).sort((a, b) => a.r - b.r).map(({ r, ...c }) => c);
}

/** 1件だけ見るとき（重なりは避けない）。{ key, file, id } か null */
export function illustrationOf(card, lib) {
  return candidatesOf(card, lib)[0] ?? null;
}

/**
 * 全事例への割り当て。掲載日の古い順に、候補のうちまだ使われた回数が少ないものを選ぶ。
 * 古い事例から決めるので、新しい事例が増えても既存の事例の絵は変わらない（イラストを足したときは変わることがある）。
 * @returns {Map<string, {key: string, file: string, id: string}>} スラッグ → イラスト
 */
export function assignIllustrations(cards, lib) {
  const used = new Map();
  const out = new Map();
  const order = [...cards].sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.slug).localeCompare(String(b.slug)));
  for (const card of order) {
    const cands = candidatesOf(card, lib);
    if (!cands.length) continue;
    let best = cands[0];
    for (const c of cands) if ((used.get(c.id) || 0) < (used.get(best.id) || 0)) best = c;
    used.set(best.id, (used.get(best.id) || 0) + 1);
    out.set(card.slug, best);
  }
  return out;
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
