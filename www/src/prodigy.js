// www/src/prodigy.js — Les prodiges (pur, 0 DOM/Three/aléa). Un enfant sur vingt-quatre naît avec un don (tiré de son identité et de la
// graine : toujours le même dans ce monde) pour une main de knack.js : la lame, l'arc, le marteau, les remèdes, les cercles… Il apprend
// un rang plus haut que les autres (knack.trainedOf.gift). Le don se révèle s'il y a quelqu'un pour le voir : un maître de cette main
// dans son bourg, ou un parent du même métier ; alors le bourg en parle, la nouvelle voyage (tidings.js) et sa gloire commence
// (renown.js). Sans témoin, le don reste caché : il ne le sait pas lui-même, et le héros peut être le premier à le deviner en parlant.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js'; import { realX } from './fold.js';
import { placeAt } from './repute.js';
import { birth } from './tidings.js';
import { personOf } from './npc_names.js';
import { rankOf } from './knack.js';
import { kinOf } from './memo.js';
import { renOf } from './renown.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const GIFT = Object.freeze({ odds: 24, see: 12, look: 20, max: 32, glory: 6, k: Object.freeze(['sword', 'bow', 'hammer', 'bandage', 'mortar', 'rite', 'haggle', 'tame', 'spear', 'rod', 'axe', 'sling']) });
const SAY = { sword: 'la lame', bow: 'l\'arc', hammer: 'le marteau', bandage: 'soigner', mortar: 'les remèdes', rite: 'les cercles', haggle: 'les affaires', tame: 'les bêtes',
  spear: 'la lance', rod: 'la pêche', axe: 'la hache', sling: 'la fronde' };

// Le don de i (famille de knack.js), ou '' : humain, ni héros ni bête.
export function giftOf(s, i) {
  if (!(i >= 0 && i < s.npcCount) || i === s.playerIdx) return '';
  const n = getNpc(s, i, N); if (n.bitFlags & (FL.BEAST | FL.PLAYER)) return '';
  const h = hash2D(n.entityId | 0, 0x9d, s.seed | 0) >>> 0;
  return h % GIFT.odds === 0 ? GIFT.k[(h >>> 7) % GIFT.k.length] : '';
}
// knack.trainedOf.gift : un rang de plus dans la main du don.
export const giftRank = (s, i, f) => (giftOf(s, i) === f ? 1 : 0);
export const revealed = (s, i) => !!s.w && !!s.w.rn && (s.w.rn.p || []).includes(i);
export const giftSay = (f) => SAY[f] || 'quelque chose';

// Qui peut voir le don de i : un parent du même métier, ou quelqu'un du bourg déjà doué (rang 3) dans cette main. Rend son indice ou −1.
function seerOf(s, i, f) {
  const n = getNpc(s, i, N), town = (s.ext[i] || {}).town;
  for (const j of kinOf(s, i)) if (j >= 0 && j < s.npcCount && getNpc(s, j, P).bitFlags & FL.ALIVE && rankOf(s, j, f) >= 3) return j;
  for (let j = 0; j < s.npcCount; j++) {
    if (j === i || j === s.playerIdx) continue; const o = getNpc(s, j, P);
    if (!(o.bitFlags & FL.ALIVE) || o.bitFlags & (FL.BEAST | FL.HOSTILE) || Math.abs(o.gridX - n.gridX) + Math.abs(o.gridY - n.gridY) > GIFT.look) continue;
    if ((s.ext[j] || {}).town === town && rankOf(s, j, f) >= 3) return j;
  }
  return -1;
}

// Chaque nuit : un don encore caché se révèle peut-être (un jour sur douze, s'il y a quelqu'un pour le voir). Rend le nombre de révélés.
export function stepProdigyDay(s) {
  let k = 0; const R = renOf(s), p = R.p || (R.p = []);
  if (p.length >= GIFT.max) return 0;
  for (let i = 0; i < s.npcCount; i++) {
    const f = giftOf(s, i); if (!f || p.includes(i)) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || (n.ageLife & 7) < 2) continue;
    if ((hash2D(i, s.day, (s.seed | 0) ^ 0x51) >>> 0) % GIFT.see) continue;
    const by = seerOf(s, i, f); if (by < 0) continue;
    reveal(s, i, f, by); k++; if (p.length >= GIFT.max) break;
  }
  return k;
}
// Le don de i est vu (par by : −1 le héros). Le bourg en parle ; sa gloire commence.
export function reveal(s, i, f = giftOf(s, i), by = -1) {
  const R = renOf(s), p = R.p || (R.p = []); if (!f || p.includes(i)) return false;
  p.push(i); const n = getNpc(s, i, N);
  birth(s, 'prodigy', { at: placeAt(realX(n.gridX), n.gridY), x: realX(n.gridX), y: n.gridY, lv: 0, a: [i, GIFT.k.indexOf(f), by], u: `pd:${i}` });
  const r = R.L.find((x) => x[0] === i); if (r) r[1] += GIFT.glory; else if (R.L.length < 24) R.L.push([i, GIFT.glory, 0, 11, 0, 0, s.day, -1]);
  s.events.push({ t: 'prodigy', idx: i, f, by, tick: s.tick });
  return true;
}
// Ce qu'on en dit (nouvelle 'prodigy' : tid_say.factLine.more).
export function prodigyLine(s, t) {
  if (t.k !== 'prodigy') return ''; const [i, g, by] = t.a, P = personOf(s, i), f = P.sex === 1, child = (getNpc(s, i, N).ageLife & 7) < 3;
  const who = child ? (f ? `la petite ${P.first}` : `le petit ${P.first}`) : P.first, seer = by >= 0 ? personOf(s, by).first : '';
  return `${who[0].toUpperCase() + who.slice(1)} a un don pour ${SAY[GIFT.k[g]] || 'quelque chose'}${seer ? `, à ce que dit ${seer}` : ''}. ${child ? 'À son âge !' : 'On n\'avait jamais vu ça.'}`;
}
// Ligne de « Qui es-tu ? » pour un prodige : il le sait (révélé) ou le sent sans le comprendre.
export function giftLine(s, i) {
  const f = giftOf(s, i); if (!f) return '';
  return revealed(s, i) ? ` On dit que j'ai un don pour ${SAY[f]}. Moi, je fais juste ce qui me vient.` : ` C'est drôle : ${SAY[f]}, ça m'est venu tout seul. Personne ne m'a jamais rien appris.`;
}
