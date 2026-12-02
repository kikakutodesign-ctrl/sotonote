// 表紙のイラスト（実体は scripts/illustrations.mjs）
export { loadLibrary, illustrationOf, readIllustration, illustrationDataUri, recolor, ILLUSTRATION_KEYS } from '../../scripts/illustrations.mjs';
import { loadLibrary, illustrationOf } from '../../scripts/illustrations.mjs';
import { accentOf } from '../../scripts/cover.mjs';
import type { Card } from './cards';

const library = loadLibrary();

/** 事例のイラストと、その URL（無ければ null） */
export function cardIllustration(card: Card) {
  const ill = illustrationOf(card, library);
  if (!ill) return null;
  const color = accentOf(card);
  return { ...ill, color, src: `/illustrations/${ill.id}-${color.slice(1)}.svg` };
}
