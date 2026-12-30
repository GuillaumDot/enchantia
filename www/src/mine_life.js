// www/src/mine_life.js — Qui habite une vieille mine, et ce qu'on y a laissé (pur ; aléa = graine). Rien n'est là par hasard : chaque mine
// abandonnée a une fin. La veine s'est tarie (les outils et un reste de paie sont restés), la voûte est tombée sur l'équipe (les goules sont venues
// aux morts : elles dorment dans les salles du fond), ou l'argent a manqué (des wagons pleins jamais remontés). La mine se peuple la première fois
// que le héros y descend, juste avant qu'il passe : une mine que personne ne visite ne pèse rien ni dans la partie ni dans la sauvegarde.
import { hash2D } from './state.js';
import { ugOf, ugState, oreAt, UGS } from './mine_map.js';
import { dropAt } from './ground.js';
import { settle } from './fauna_seed.js';
import { dwell } from './mine_folk.js'; import { causesOn } from './causes.js'; import { VEIN } from './zone_goods.js'; import { sideOre } from './zone_res.js';

export const MLIFE = Object.freeze({ dead: 55, dry: 35, sacks: 3, seen: 1 }); // sur 100 mines des monts : la voûte tombée ; veine tarie ; sacs par mine
const h32 = (U, k, seed) => hash2D(U.m.x * 3 + k, U.m.y * 5 - k, seed ^ 0x6d1e) >>> 0;

// Ce qui a fermé la mine U : 'dead' (la voûte est tombée), 'dry' (veine tarie), 'poor' (plus d'argent pour payer).
export function fateOf(s, U) { const r = h32(U, 1, s.seed) % 100, d = U.m.side === 'mont' ? MLIFE.dead : MLIFE.dead - 30; return r < d ? 'dead' : r < d + MLIFE.dry ? 'dry' : 'poor'; }
const TITLE = { dead: 'Restes d\'un mineur', dry: 'Coffre à outils oublié', poor: 'Sac jamais remonté' };

function sack(s, U, fate, k, x, y) { // un tas : les affaires d'un mineur, son minerai, sa paie ; mieux au fond, mieux loin des bourgs
  const h = h32(U, 7 + k, s.seed), z = U.m.zone | 0, ore = VEIN[oreAt(U, x, y)].key, I = { [ore]: 2 + h % 4 + (k ? z : 0), torch: 1 + (h >>> 4) % 2 };
  if (fate === 'dead') { I.bones = 2; I.copper = 6 + (h >>> 6) % 14 + z * 4; if (k) I.lantern = 1; } else if (fate === 'dry') { I.pickaxe = 1; I.plank = 4 + (h >>> 6) % 5; I.rope = 1; if (k) I.copper = 8 + (h >>> 9) % 16; } else { I[ore] += 5; I.oil = 1; }
  if (k === 2) { const rich = VEIN[sideOre.deep(z)].key; I[rich] = (I[rich] | 0) + 1 + z; if (z > 3) I.ingot_silver = 1; } return dropAt(s, x, y, I, { title: TITLE[fate], keep: 1 });
}

// Une salle où poser quelque chose : au centre, sinon la première case libre autour. null : aucune salle de ce rang.
function spotIn(s, U, i, k) { const c = ugOf.hall(U, i, k); if (!c) return null; for (let r = 0; r < 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !s.blocked(c[0] + dx, c[1] + dy)) return [c[0] + dx, c[1] + dy]; return null; }

// Le héros va descendre dans U pour la première fois. Retourne { fate, n (bêtes), sacks } ou null si la mine est déjà connue ou en activité.
export function peopleMine(s, U) {
  if (!U) return null; if (!U.wild || (U.st && U.st[UGS.seen] & MLIFE.seen)) { dwell(s, U, U.wild ? fateOf(s, U) : ''); return null; } // en activité, ou déjà vue : reste à y mettre ceux qui y vivent (mine_folk.js)
  const S = ugState(s, U), fate = fateOf(s, U), at = []; S[UGS.seen] |= MLIFE.seen;
  for (let k = 0; k < MLIFE.sacks; k++) { const c = spotIn(s, U, k, k === 2 ? 2 : 1); if (c && !at.some((q) => q[0] === c[0] && q[1] === c[1])) { at.push(c); sack(s, U, fate, k, c[0], c[1]); } }
  let n = 0; if (fate === 'dead' && causesOn(s)) { // les goules dorment loin du jour : au fond s'il y en a un, sinon dans la dernière salle
    const c = spotIn(s, U, 1, 2) || spotIn(s, U, 0, 2) || spotIn(s, U, 2, 1) || spotIn(s, U, 1, 1), g = c && settle(s, 'ghoul', { x: c[0], y: c[1] }, U.m.side === 'mont' && U.m.zone > 2 ? 3 : 2); n = g ? g.ids.length : 0; }
  dwell(s, U, fate);
  s.events.push({ t: 'mine_old', key: U.key, fate, n, tick: s.tick }); return { fate, n, sacks: at.length };
}
// Ce que dit la mine à qui y entre (bandeau) : on comprend ce qui s'est passé ici.
peopleMine.say = (s, U) => (!U || !U.wild ? '' : { dead: 'La voûte est tombée sur l\'équipe. Ça sent la mort et le rat.', dry: 'Veine tarie. Des glaneurs grattent encore les piliers.', poor: 'Plus de paie, plus d\'équipe. On pioche ici sans permis.' }[fateOf(s, U)]);
