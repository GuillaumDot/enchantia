// www/src/tote.js — Porter à bras (pur, headless, 0 aléa). Ce qu'on peut soulever (heft.liftKg : la force du corps contre le poids de
// l'objet) se prend dans les bras : l'objet quitte sa case (la grille la libère), suit celui qui le porte et pèse dans son pas (carryGrams :
// body.paceOf ralentit, gait.js alourdit la démarche, heft.loadedKg le compte pour une branche ou la glace). On le pose devant soi sur
// une case libre ; posé à sa place d'origine, il y est rangé. Ce qu'on lâche malgré soi (combat, sommeil, mort, grimpe, trop loin de son
// lieu) tombe aux pieds. Héros et habitants suivent la même loi (haul_tote.js : un habitant rapporte dans ses bras ce qu'il soulève).
// Les meubles bâtis (coffre, table, lit) se poussent ou se tirent, ils ne se portent pas.
// État : la fiche movables de l'objet (s.w.mv) prend le drapeau MOVE.HELD et r[6] = qui le porte ; r[1], r[2] suivent ses pas.
// Un habitant ne reste pas planté les bras chargés : immobile TOTE.still pas, il pose sa charge devant lui (le héros la garde).
// Événements : obj_lift { id, k, idx, kg, x, y, fx, fy } ; obj_put { id, k, idx, x, y, home, why } (why '' posé, ou fight | sleep | dead | climb | leash | still).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell } from './grid.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { objInfo, liftKg, strain } from './heft.js';
import { getPhysique } from './ecology.js';
import { BODY } from './body.js';
import { gearStats } from './inventory.js';
import { aloft } from './climb.js';
import { closesPass } from './pass_keep.js';
import { MOVE, objById, canRest, shift, kgOf, grabbed } from './movables.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, GONE = FL.DEAD | FL.CARCASS;
// light : sous ce poids on court encore les bras chargés ; slow : ralentissement à la limite de ses forces ; still : pas de simulation
// (5 s) qu'un habitant passe sans bouger avant de poser ce qu'il porte.
export const TOTE = Object.freeze({ light: 8, slow: 0.3, edge: 1, still: 50 });
export const TOTE_FR = Object.freeze({ heavy: 'Trop lourd à soulever', load: 'Trop chargé : pose du poids d\'abord.', hands: 'Tes bras sont déjà pris.',
  built: 'Un meuble se pousse ou se tire, il ne se porte pas.', busy: 'Pas maintenant.', under: 'Recule d\'un pas : tu es dessus.', far: 'Trop loin.',
  held: 'Quelqu\'un le porte déjà.', none: 'Rien à porter ici.', blocked: 'Pas de place pour le poser ici.',
  fight: 'Tu lâches ce que tu portais pour te battre.', climb: 'Tu poses ce que tu portais pour grimper.', leash: 'Tu le poses : il appartient au lieu, on ne l\'emporte pas si loin.' });
const D8 = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
let PLACE = null; const placeOf = (id) => (PLACE || (PLACE = new Map([...SETTLEMENTS, ...SITES].map((t) => [t.id, t])))).get(id);

// Carte porteur -> fiche des objets tenus ; refaite quand l'index des objets l'est (partie chargée) : une fiche tenue sort de la carte des cases.
function held(s) {
  const X = shift.raw, I = X.index(s); if (I.tote && I.tote.src === I.src) return I.tote.by;
  const by = new Map(); I.tote = { src: I.src, by, still: new Map() }; // still : porteur -> [x, y, pas] depuis quand il n'a pas bougé
  for (const r of I.src) if (r[4] & MOVE.HELD) { const k = X.key(r[1], r[2]); if (I.at.get(k) === r) I.at.delete(k); if (by.has(r[6])) r[4] &= ~MOVE.HELD; else by.set(r[6], r); }
  return by;
}
const anyHeld = (s) => !!(s.w && s.w.mv && s.w.mv.length) && held(s).size > 0;

// Ce que porte l'être idx : la vue de l'objet (movables.objById), ou null.
export function toteOf(s, idx) { if (!anyHeld(s)) return null; const r = held(s).get(idx); return r ? objById(s, r[0]) : null; }
// Grammes portés à bras (inventory.gearStats les ajoute au sac du héros et des siens).
export function armsGrams(s, idx) { const o = toteOf(s, idx); return o ? Math.round(kgOf(s, o) * 1000) : 0; }
gearStats.arms = armsGrams;
// Tous les porteurs : [[idx, fiche]] (rendu : gfx_tote.js).
export const totes = (s) => (anyHeld(s) ? [...held(s)] : []);

// L'être idx peut-il soulever o ? { ok, why, kg, max } ; why : fixed | built | held | hands | busy | far | under | heavy | load.
export function canLift(s, idx, o) {
  const n = getNpc(s, idx, N), out = { ok: false, why: '', kg: 0, max: liftKg(s, idx) }, f = n.bitFlags;
  if (!o) { out.why = 'none'; return out; }
  out.kg = Math.round(kgOf(s, o) * 10) / 10;
  if (objInfo(o.k).fixed) out.why = 'fixed';
  else if (o.st) out.why = 'built';
  else if (o.rec && o.rec[4] & MOVE.HELD) out.why = 'held';
  else if (toteOf(s, idx) || grabbed(s, idx)) out.why = 'hands';
  else if (!(f & FL.ALIVE) || f & (GONE | FL.COMBAT | FL.ASLEEP | FL.BEAST | FL.PRISON) || aloft(s, idx)) out.why = 'busy';
  else if (cheb(o.x, o.y, n.gridX, n.gridY) > 1) out.why = 'far';
  else if (o.x === n.gridX && o.y === n.gridY) out.why = 'under';
  else if (out.kg > out.max) out.why = 'heavy';
  else if ((n.carryGrams | 0) + out.kg * 1000 > getPhysique(n).carryKg * 1000 * BODY.pinned) out.why = 'load';
  out.ok = !out.why; return out;
}

function weigh(s, idx, kg) { // le poids pris ou posé : le héros et les siens refont leur charge (gearStats lit armsGrams), les autres l'ajoutent
  const e = s.ext[idx];
  if (idx === s.playerIdx || (e && (e.follow || e.tamed))) { if (e && e.gear) gearStats(s, idx); return; }
  setNpc(s, idx, { carryGrams: Math.max(0, (getNpc(s, idx, N).carryGrams | 0) + Math.round(kg * 1000)) });
}

// idx soulève o (à son contact). Retourne le bilan de canLift, ok vrai si l'objet est dans ses bras. Événement obj_lift.
export function liftObj(s, idx, o) {
  const c = canLift(s, idx, o); if (!c.ok) return c;
  const n = getNpc(s, idx, P), X = shift.raw, I = X.index(s), fx = o.x, fy = o.y;
  if (!o.rec) o = shift(s, o, n.gridX, n.gridY, idx); // il quitte sa place (case d'origine libérée si elle ne tenait qu'à lui) : la fiche naît à ses pieds
  const r = o.rec; if (!r) { c.ok = false; c.why = 'under'; return c; }
  const k = X.key(r[1], r[2]); if (I.at.get(k) === r) I.at.delete(k);
  X.free(s, r[1], r[2], r.pv);
  r[1] = n.gridX; r[2] = n.gridY; r[4] |= MOVE.HELD; r[6] = idx; r.tk = s.tick; held(s).set(idx, r);
  if (I.grab && I.grab.id === o.id) I.grab = null; // plus personne ne le tire : il est dans des bras
  weigh(s, idx, c.kg); strain(s, idx, c.kg / Math.max(1, c.max));
  s.events.push({ t: 'obj_lift', id: o.id, k: o.k, idx, kg: c.kg, x: n.gridX, y: n.gridY, fx, fy, tick: s.tick });
  return c;
}

// Où poser : devant (face [dx, dy]), puis de biais, sur les côtés, derrière ; sinon un pas plus loin. null s'il n'y a pas de place.
export function putSpot(s, idx, face) {
  const n = getNpc(s, idx, P), o = toteOf(s, idx); if (!o) return null;
  const list = []; let alt = null; // alt : faute de mieux, une place qui bouche le passage (pass_keep.js)
  if (face && (face[0] || face[1])) { const [a, b] = face; list.push([a, b], [a - b, b + a], [a + b, b - a], [-b, a], [b, -a], [-a - b, a - b], [b - a, -a - b], [-a, -b]); }
  list.push(...D8);
  for (const [dx0, dy0] of list) {
    const dx = Math.sign(dx0), dy = Math.sign(dy0), x = n.gridX + dx, y = n.gridY + dy; if (!dx && !dy) continue;
    if (dx && dy && s.blocked && (s.blocked(n.gridX + dx, n.gridY) || s.blocked(n.gridX, n.gridY + dy))) continue; // pas par-dessus un coin
    if (canRest(s, o, x, y, [idx])) continue; if (!closesPass(s, x, y)) return [x, y]; alt = alt || [x, y];
  }
  for (let r = 2; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !canRest(s, o, n.gridX + dx, n.gridY + dy, [idx]) && !closesPass(s, n.gridX + dx, n.gridY + dy)) return [n.gridX + dx, n.gridY + dy];
  return alt;
}

// Pose ce que idx porte : en at = [x, y] si on le donne, sinon putSpot(face). { ok, why, x, y, home }. Événement obj_put (et obj_move).
export function putDown(s, idx, face, why = '', at = null) {
  if (!anyHeld(s)) return { ok: false, why: 'none' };
  const by = held(s), r = by.get(idx); if (!r) return { ok: false, why: 'none' };
  const c = at || putSpot(s, idx, face); if (!c) return { ok: false, why: 'blocked' };
  const n = getNpc(s, idx, P), X = shift.raw, I = X.index(s), kg = kgOf(s, objById(s, r[0]));
  r[1] = n.gridX; r[2] = n.gridY; r.pv = getCell(s.grid, r[1], r[2]); r[4] &= ~MOVE.HELD; r.length = 6; I.at.set(X.key(r[1], r[2]), r); by.delete(idx);
  const o = shift(s, objById(s, r[0]), c[0], c[1], idx);
  weigh(s, idx, -kg);
  s.events.push({ t: 'obj_put', id: o.id, k: o.k, idx, x: c[0], y: c[1], home: !o.away, why, tick: s.tick });
  return { ok: true, why: '', x: c[0], y: c[1], home: !o.away };
}

// Allure de qui porte : { k (temps par case, 1 = mains libres), run } ; au-delà de TOTE.light kg on ne court plus.
export function totePace(s, idx) {
  const o = toteOf(s, idx); if (!o) return { k: 1, run: true };
  const kg = kgOf(s, o), r = Math.min(1, kg / Math.max(1, liftKg(s, idx)));
  return kg <= TOTE.light ? { k: 1, run: true } : { k: 1.05 + TOTE.slow * r * r, run: false };
}

function tooFar(s, r, n) { // au bord de la laisse de son lieu (movables.MOVE.leash) : on le pose avant de la franchir
  const o = objById(s, r[0]), t = o && placeOf(o.t); return !!t && Math.hypot(n.gridX - t.x, n.gridY - t.y) > (t.r || 6) + MOVE.leash - TOTE.edge;
}
// Chaque pas de simulation (sim_core) : l'objet suit son porteur ; il tombe s'il meurt, s'endort, se bat, grimpe ou s'éloigne trop.
export function stepTote(s) {
  if (!anyHeld(s)) return 0;
  let k = 0; const by = held(s), still = shift.raw.index(s).tote.still;
  for (const [idx, r] of [...by]) {
    const n = getNpc(s, idx, N), f = n.bitFlags; let q = still.get(idx); k++;
    if (!q || q[0] !== n.gridX || q[1] !== n.gridY) still.set(idx, (q = [n.gridX, n.gridY, s.tick, q ? n.gridX - q[0] : 0, q ? n.gridY - q[1] : 0])); // q[3], q[4] : son dernier pas (il pose devant lui)
    const why = !(f & FL.ALIVE) || f & GONE ? 'dead' : f & FL.COMBAT ? 'fight' : f & FL.ASLEEP ? 'sleep' : aloft(s, idx) ? 'climb' : tooFar(s, r, n) ? 'leash' : idx !== s.playerIdx && s.tick - q[2] >= TOTE.still ? 'still' : '';
    r[1] = n.gridX; r[2] = n.gridY;
    if (why && putDown(s, idx, why === 'still' ? [q[3], q[4]] : null, why).ok) k--;
  }
  if (still.size > by.size) for (const i of [...still.keys()]) if (!by.has(i)) still.delete(i);
  return k;
}
