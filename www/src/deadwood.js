// www/src/deadwood.js — Bois mort au pied des arbres (pur, 0 DOM/Three/aléa) : brindilles et branches tombées qu'on ramasse à la
// main, sans outil, près de tout arbre debout (l'arbre reste : on ne prend que ce que le vent a fait tomber). L'arbre en redonne
// quelques jours après, l'automne un peu plus. Avec ce bois : un feu de camp (3 brindilles, 2 branches) ou une torche (1 branche,
// 1 brindille), du sac, d'un geste ; l'Atelier a les mêmes recettes (data_gear.RECIPES). Le héros et les habitants font le même geste
// (interact_env.useEnv 'deadwood', mind_verbs). État sauvegardé : s.w.dw = { case: jour du ramassage } (DEAD.cap au plus), vidé au
// retour du bois (stepDeadwoodDay).
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { worldOf } from './climate.js';
import { floraSeason } from './pasture.js';
import { RECIPES } from './data_gear.js';
import { placeCampfire } from './camp.js'; import { sparkOf } from './zone_goods.js';

const N = {}, OCC = 1 << 20;
export const DEAD = Object.freeze({ back: 3, cap: 64, tire: 3 }); // jours avant que le bois retombe ; cases retenues au plus ; fatigue du geste
const key = (x, y) => (x + 2048) * 4096 + (y + 2048);
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const bag = (s, i) => { const e = ext(s, i); return e.inv || (e.inv = {}); };
const has = (inv, need) => Object.keys(need).every((k) => (inv[k] | 0) >= need[k]);
const spend = (inv, need) => { for (const k in need) { inv[k] -= need[k]; if (!inv[k]) delete inv[k]; } };
const tree = (v) => !!(v & OCC) && ((v >> 10) & 3) === 2 && !(v >>> 24) && ![3, 4, 6].includes(v & 15); // arbre debout (comme interact_env.kindAt)

// Bois mort au pied de l'arbre (x, y) : { twig, branch }, ou null (pas d'arbre, ou ramassé il y a moins de DEAD.back jours).
export function deadwoodAt(s, x, y) {
  if (!tree(getCell(s.grid, x, y))) return null;
  const d = s.w && s.w.dw && s.w.dw[key(x, y)]; if (d !== undefined && s.day - d < DEAD.back) return null;
  const h = hash2D(x, y, (s.seed | 0) ^ 0xdead) >>> 0;
  return { twig: 2 + (h % 3), branch: 1 + ((h >>> 4) & 1) + (floraSeason(s) === 2 ? 1 : 0) }; // l'automne fait tomber les branches
}

// Ramasse le bois mort au pied de l'arbre (x, y), à la main. -> { ok, text, got, clip }
export function pickDeadwood(s, idx, x, y) {
  const d = deadwoodAt(s, x, y); if (!d) return { ok: false, text: 'Plus de bois mort ici : il en retombera dans quelques jours.' };
  const inv = bag(s, idx), W = worldOf(s), M = W.dw || (W.dw = {});
  inv.twig = (inv.twig | 0) + d.twig; inv.branch = (inv.branch | 0) + d.branch; M[key(x, y)] = s.day;
  const ks = Object.keys(M); if (ks.length > DEAD.cap) { ks.sort((a, b) => M[a] - M[b]); for (const k of ks.slice(0, ks.length - DEAD.cap)) delete M[k]; } // les plus vieux d'abord
  const n = getNpc(s, idx, N); setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + DEAD.tire) });
  s.events.push({ t: 'deadwood', idx, x, y, twig: d.twig, branch: d.branch, tick: s.tick });
  return { ok: true, got: d, text: `+ ${d.twig} brindilles, ${d.branch} branche${d.branch > 1 ? 's' : ''} morte${d.branch > 1 ? 's' : ''}`, clip: 'loot_chest', loot: { twig: d.twig, branch: d.branch } };
}

// Nouveau jour : le bois retombe au pied des arbres ramassés il y a DEAD.back jours. Retourne le nombre de cases oubliées.
export function stepDeadwoodDay(s) {
  const M = s.w && s.w.dw; if (!M) return 0;
  let k = 0; for (const c in M) if (s.day - M[c] >= DEAD.back) { delete M[c]; k++; }
  if (!Object.keys(M).length) delete s.w.dw;
  return k;
}

// Un feu de camp avec le bois du sac (recette de l'Atelier), allumé sur une case libre à côté (devant d'abord si dir est donné).
export function kindle(s, idx, dir) {
  const inv = bag(s, idx), need = sparkOf(RECIPES.campfire.inp, inv); // le briquet épargne le bois (zone_goods.js)
  if (!has(inv, need)) return { ok: false, text: 'Il faut 3 brindilles et 2 branches pour un feu.' };
  spend(inv, need); inv.campfire = (inv.campfire | 0) + 1;
  const r = placeCampfire(s, idx, dir);
  if (!r.ok) { if (!--inv.campfire) delete inv.campfire; for (const k in need) inv[k] = (inv[k] | 0) + need[k]; return r; } // pas de place : le bois reste au sac
  s.events.push({ t: 'crafted', idx, out: 'campfire', tick: s.tick });
  return { ...r, text: 'Brindilles dessous, branches dessus : le feu prend. Repose-toi pour sauvegarder.' };
}

// Une torche : une branche, une brindille pour l'amorce. -> { ok, text }
export function makeTorch(s, idx) {
  const inv = bag(s, idx), need = RECIPES.torch.inp;
  if (!has(inv, need)) return { ok: false, text: 'Il faut une branche et une brindille pour une torche.' };
  spend(inv, need); inv.torch = (inv.torch | 0) + 1;
  s.events.push({ t: 'crafted', idx, out: 'torch', tick: s.tick });
  return { ok: true, text: 'Une torche de plus au sac. Allume-la à la nuit tombée.' };
}
