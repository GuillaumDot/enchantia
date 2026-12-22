// www/src/hearth.js — Le feu de camp vit (CORE pur, 0 Three/DOM/aléa). Chaque feu posé tient un feu du moteur v22.2 (elem_phys) :
// il brûle son bois, tombe en braises, meurt faute de bois, sous la pluie ou noyé (st.out, seul état sauvegardé) ; on le nourrit,
// on le rallume ; un camp habité entretient le sien (le PNJ fait ce que fait le héros). Loin du héros, un feu est tenu pour
// entretenu : son état se règle quand on s'en approche. Feu mort : ni lumière, ni chaleur, ni cuisine, et les bêtes reviennent.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { transientOf } from './climate.js';
import { lightFire, feedFire, fireState, extinguishFire, ELEM_FIRE } from './elem_phys.js';
import { waterDepthAt } from './elem_water.js';

export const HEARTH = Object.freeze({ near: 28, fuel0: 80, low: 36, tend: 3, every: 10, twigs: 16,
  wood: [['branch', 22], ['log', 40], ['twig', 9], ['wood', 30], ['plank', 30]] }); // du moins précieux au plus précieux
const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const rainOn = (s, st) => (s.weather === 2 || s.weather === 3) && !((getCell(s.grid, st.x, st.y) >> 23) & 1);
const seenOf = (s) => { const wt = transientOf(s); return wt.hearths || (wt.hearths = new Set()); };

export const isHearth = (st) => !!st && st.kind === 'campfire' && !st.broken && !st.taken;
// Ce feu de camp brûle-t-il (flammes ou braises) ? hearthLit.at(s, x, y, r) : un feu vivant à r cases de (x, y).
export const hearthLit = (st) => isHearth(st) && !st.out;
hearthLit.at = (s, x, y, r = 0) => { for (const m of s.structures || []) if (hearthLit(m) && cheb(m.x, m.y, x, y) <= r) return m; return null; };

// Le feu du moteur que tient ce feu de camp, allumé à la demande (null : feu mort, ramassé, ou foyer noyé).
export function hearthOf(s, st) {
  if (!hearthLit(st)) return null;
  let f = fireState(s, st.x, st.y);
  if (!f) { f = lightFire(s, st.x, st.y, HEARTH.fuel0); if (!f) { st.out = 1; return null; } }
  f.own = st;
  return f;
}

// Le premier bois du sac bon à brûler : [clé, chaleur], ou null. small : pour allumer, le petit bois d'abord (les bûches attendront).
export function woodOf(inv, small) { const L = HEARTH.wood; if (small && (inv[L[2][0]] | 0) > 0) return L[2]; for (const w of L) if ((inv[w[0]] | 0) > 0) return w; return null; }
const burn = (inv, w) => { if (!--inv[w[0]]) delete inv[w[0]]; return w[1]; };
const ev = (s, k, idx, st) => s.events.push({ t: 'hearth', k, idx, x: st.x, y: st.y, tick: s.tick });

// idx remet du bois sur un feu qui brûle. -> { ok, text }
export function feedHearth(s, idx, st) {
  const f = hearthOf(s, st), inv = (s.ext[idx] || {}).inv || {}, w = woodOf(inv);
  if (!f) return { ok: false, text: 'Le feu est mort.' };
  if (f.fuel >= ELEM_FIRE.fuelMax - 8) return { ok: false, text: 'Le feu est déjà haut : il tiendra la nuit.' };
  if (!w) return { ok: false, text: 'Rien à brûler : il te faut des brindilles, une branche ou une bûche.' };
  feedFire(s, st.x, st.y, burn(inv, w)); ev(s, 'feed', idx, st);
  return { ok: true, text: f.fuel >= ELEM_FIRE.fuelMax - 8 ? 'Le feu ronfle : il tiendra la nuit.' : 'Le bois prend. Le feu remonte.', clip: 'tend_fire' };
}

// idx rallume un feu mort avec du bois du sac. -> { ok, text }
export function relight(s, idx, st) {
  if (!isHearth(st)) return { ok: false, text: 'Plus rien ici.' };
  if (!st.out) return { ok: false, text: 'Le feu brûle déjà.' };
  const inv = (s.ext[idx] || {}).inv || {}, w = woodOf(inv, true);
  if (waterDepthAt(s, st.x, st.y) > 0.04) return { ok: false, text: 'Le foyer est noyé : rien ne prendra ici.' };
  if (rainOn(s, st)) return { ok: false, text: 'Sous cette pluie, le feu ne prend pas.' };
  if (!w) return { ok: false, text: 'Il te faut du bois pour le rallumer : brindilles, branche ou bûche.' };
  delete st.out; const f = lightFire(s, st.x, st.y, Math.max(40, burn(inv, w) + 20)); if (!f) { st.out = 1; return { ok: false, text: 'Le feu ne prend pas.' }; }
  f.own = st; ev(s, 'light', idx, st);
  return { ok: true, text: 'Les braises reprennent : le feu est rallumé.', clip: 'tend_fire', resync: true };
}

// Qui, éveillé, se tient près de ce feu (ni le héros, ni une bête) : c'est lui qui l'entretient. -1 : personne.
export function tenderOf(s, st) {
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N), b = n.bitFlags;
    if (!(b & FL.ALIVE) || b & (FL.BEAST | FL.DEAD | FL.ASLEEP | FL.COMBAT | FL.FLEE) || cheb(n.gridX, n.gridY, st.x, st.y) > HEARTH.tend) continue;
    return i;
  }
  return -1;
}

function tend(s, st, quiet) { // celui qui veille remet du bois (le sien, sinon des brindilles ramassées autour) ou rallume le feu mort
  const i = tenderOf(s, st); if (i < 0) return 0;
  if (st.out) { if (rainOn(s, st) || waterDepthAt(s, st.x, st.y) > 0.04) return 0; delete st.out; }
  const f = hearthOf(s, st); if (!f || (!quiet && f.fuel >= HEARTH.low)) return f ? 1 : 0;
  const inv = (s.ext[i] || {}).inv || {}, w = woodOf(inv);
  feedFire(s, st.x, st.y, quiet ? ELEM_FIRE.fuelMax : w ? burn(inv, w) + 20 : HEARTH.twigs + 20);
  if (!quiet) { ev(s, 'feed', i, st); s.events.push({ t: 'npc_act', idx: i, kind: 'hearth', o: 'fire_feed', sub: 'fire_feed', x: st.x, y: st.y, tick: s.tick }); }
  return 1;
}

// Chaque minute de jeu : les feux proches du héros tiennent leur feu du moteur ; à l'approche, puis toutes les HEARTH.every
// minutes, celui qui veille l'entretient. Retourne le nombre de feux vivants près du héros.
export function stepHearths(s, clk) {
  if (!clk || !s.structures || s.playerIdx < 0) return 0;
  const p = getNpc(s, s.playerIdx, P), S = seenOf(s); let k = 0;
  for (const st of s.structures) {
    if (!isHearth(st)) { if (st.kind === 'campfire') { const f = fireState(s, st.x, st.y); if (f && f.own === st) extinguishFire(s, st.x, st.y, 1e3); } continue; } // ramassé, détruit : plus de flamme
    if (cheb(st.x, st.y, p.gridX, p.gridY) > HEARTH.near) { S.delete(st.uid); continue; }
    const first = !S.has(st.uid); if (first) S.add(st.uid);
    if (first || (s.minute + st.x * 3 + st.y) % HEARTH.every === 0) tend(s, st, first);
    if (hearthOf(s, st)) k++;
  }
  return k;
}

// Le temps passé d'un bloc (sommeil, heure au coin du feu : rest.passTime) : qui veille a nourri le feu, sinon il a brûlé seul.
stepHearths.pass = (s, mins) => {
  if (!(mins > 0) || !s.structures || s.playerIdx < 0) return;
  const p = getNpc(s, s.playerIdx, P);
  for (const st of s.structures) if (isHearth(st) && cheb(st.x, st.y, p.gridX, p.gridY) <= HEARTH.near) { if (tenderOf(s, st) >= 0) tend(s, st, true); else hearthOf(s, st); }
};
