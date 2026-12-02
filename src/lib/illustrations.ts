// 表紙のイラスト（実体は scripts/illustrations.mjs）
export { loadLibrary, illustrationOf, assignIllustrations, readIllustration, illustrationDataUri, recolor, ILLUSTRATION_KEYS } from '../../scripts/illustrations.mjs';
import { loadLibrary, assignIllustrations } from '../../scripts/illustrations.mjs';
import { accentOf } from '../../scripts/cover.mjs';
import { cards, type Card } from './cards';

const assigned = assignIllustrations(cards, loadLibrary());

/** 事例のイラストと、その URL（無ければ null） */
export function cardIllustration(card: Card) {
  const ill = assigned.get(card.slug);
  if (!ill) return null;
  const color = accentOf(card);
  return { ...ill, color, src: `/illustrations/${ill.id}-${color.slice(1)}.svg` };
}
