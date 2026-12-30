// www/src/work_wear.js — L'usure d'une maison, visible pièce par pièce (pur, 0 DOM/Three/aléa). entropy.js compte l'usure d'un lot (0 à 130) ; ici elle
// se lit sur ses pièces, toujours les mêmes pour la même maison : un bardeau qui manque, un pan de toit crevé, un mur ouvert, puis la charpente à terre.
// Près du héros, chaque maison usée est un ouvrage passager (q.v = clé du lot, hors sauvegarde) ; qu'on la frappe, qu'elle brûle ou qu'une équipe vienne,
// elle devient un ouvrage gardé (works.workOn), et c'est alors l'état de ses pièces qui fait l'usure. Le feu mange les pièces dans le même ordre que l'âge.
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { ENTROPY, addWear, lotNear, lotKey, wearOf } from './entropy.js';
import { eachBlaze } from './fire.js';
import { roomAt } from './interiors.js';
import { frameOf, settle, packState, nextPieces, PARTS, PIECE } from './frame.js';
import { worksOf, workAt, workOn, openWork, dropWork, liveOf, setPieces, finishWork, planOfRoom } from './works.js';
import { breakPieces, stepCollapse, BREAK } from './collapse.js';

// show : usure à partir de laquelle elle se voit ; far, cap : cases et maisons usées montrées à la fois ; back : au-delà, un ouvrage sans équipe rend la main à l'usure ; heat : ardeur du feu en usure
export const WEAR = Object.freeze({ show: 20, far: 60, cap: 14, back: 96, every: 8, heat: 1.25 });
// Par pièce : [usure où elle se brise, étendue du hasard, usure où elle tombe, étendue]
const ROOF = [20, 40, 46, 58], DOOR = [70, 10, 92, 10], TRUSS = [85, 12, 100, 28], PLATE = [90, 12, 104, 24], AGE = {
  wood: { roof: ROOF, door: DOOR, truss: TRUSS, plate: PLATE, wall: [45, 45, 82, 46], post: [96, 20, 112, 60] }, stone: { roof: ROOF, door: DOOR, truss: TRUSS, plate: PLATE, wall: [70, 50, 102, 60], post: [96, 40, 125, 90] } };
const SHARE = { roof: 0.35, truss: 0.12, plate: 0.08, wall: 0.25, post: 0.15, door: 0.05 }, P = {}, cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
const h01 = (k, i, z) => (hash2D(k | 0, i * 7 + z, 0x5e1f) >>> 0) / 4294967296;

// Pièces d'une maison de clé key à l'usure w : ce qui manque a déjà fait tomber ce qu'il portait.
export function wearPieces(F, key, w) {
  const a = new Uint8Array(F.N).fill(3); if (w < WEAR.show) return a;
  for (let i = 0; i < F.N; i++) { const r = AGE[F.mat][F.part[i]]; if (!r) continue; const q = i - F.off[F.part[i]], h = 0.4 * h01(key, i, 1) + 0.6 * h01(key, (q >> 1) + 64 * PARTS.indexOf(F.part[i]), 2); a[i] = w >= r[2] + r[3] * h ? 0 : w >= r[0] + r[1] * h ? 1 : 3; }
  settle(F, a); return a;
}
// L'usure qui correspond à un état de pièces (0 : entière ; 100 : ruine).
wearPieces.sum = (F, a) => { let l = 0; for (const p in SHARE) { let k = 0; for (let j = 0; j < F.len[p]; j++) { const v = a[F.off[p] + j]; k += v === 0 ? 1 : v === 1 ? 0.5 : 0; } l += (SHARE[p] * k) / F.len[p]; } return Math.round(ENTROPY.burnt * Math.pow(l, 0.7)); };

const debris = (F, a, w) => { const z = [0, 0, 0, 0], k = w >= 120 ? 0.1 : BREAK.keep * 0.6; for (let i = 0; i < F.N; i++) if (!a[i]) PIECE[F.mat][F.part[i]].cost.forEach((c, j) => { z[j] += c * (j === 2 ? 0.6 : k); }); return z.some((v) => v > 0.3) ? z.map((v) => Math.round(v * 10) / 10) : undefined; };
const tv = (s) => { const T = transientOf(s); return T.wkv || (T.wkv = { m: new Map(), x: 1e9, y: 1e9, dirty: 1 }); };

function toward(s, q, b, why) { // amène les pièces de q à l'état b : ce qui manque tombe, ce qui revient est posé (et se voit réparé)
  const L = liveOf(s, q), gone = [], cut = [], back = []; for (let i = 0; i < L.F.N; i++) { const v = L.a[i], w = b[i]; if (w < v && !(v === 2 && w === 3)) (w ? cut : gone).push(i); else if (w > v && !(v === 2 && w === 3)) back.push(i); }
  if (cut.length) setPieces(s, q, cut, 1); if (gone.length) { if (q.v === undefined) breakPieces(s, q, gone, { why }); else stepCollapse.drop(s, q, L, gone, { why }); }
  if (back.length) { setPieces(s, q, back, (v, i) => (b[i] === 3 ? 2 : b[i])); s.events.push({ t: 'work_piece', id: q.i, k: L.F.part[back[0]], i: back[0], x: q.x, y: q.y, by: -1, tick: s.tick }); }
  return gone.length + cut.length + back.length;
}

// Les maisons usées autour du héros : un ouvrage passager chacune. Ne refait la liste que s'il a marché ou si l'usure a changé.
export function syncViews(s) {
  if (s.playerIdx < 0) return 0; const V = tv(s), p = getNpc(s, s.playerIdx, P), px = p.gridX, py = p.gridY; if (!V.dirty && cheb(px, py, V.x, V.y) < WEAR.every) return V.m.size; V.dirty = 0; V.x = px; V.y = py;
  const L = (s.w && s.w.lots) || {}, near = [], keep = new Set(); for (const k in L) { if (L[k] < WEAR.show) continue; const o = lotNear.of(+k); if (!o) continue; const d = cheb(o.l.x, o.l.y, px, py); if (d <= WEAR.far) near.push([d - (L[k] >= ENTROPY.ruin ? 40 : 0), +k, o.l, L[k]]); }
  near.sort((a, b) => a[0] - b[0]); for (const [, key, l, w] of near.slice(0, WEAR.cap)) {
    let q = V.m.get(key); if (q) { keep.add(key); toward(s, q, wearPieces(liveOf(s, q).F, key, w), 'age'); if (w >= 120) q.sc = 9; continue; }
    const x = Math.round(l.x), y = Math.round(l.y); if (workAt(s, x, y)) continue; const plan = planOfRoom(roomAt(x, y)); if (!plan) continue; const F = frameOf(plan.k, plan.w, plan.p, plan.c), a = wearPieces(F, key, w);
    q = workOn.view(s, plan, key, packState(a)); if (w >= 120) q.sc = 9; const z = debris(F, a, w); if (z) q.z = z; V.m.set(key, q); keep.add(key);
  }
  for (const [key, q] of V.m) if (!keep.has(key)) { workOn.unview(s, q); V.m.delete(key); }
  for (const q of [...worksOf(s)]) { if (q.b) continue; const d = cheb(q.x, q.y, px, py); if (q.hurt ? !q.cw && s.day > q.u && d > WEAR.back : s.day > q.u + 4 && d > WEAR.far) dropWork(s, q); } // loin de tous : son usure suffit à s'en souvenir ; relevée, le bois neuf a grisé
  return V.m.size;
}

// Un ouvrage gardé pour la maison de clé key, dans l'état où l'usure l'a mise, où que soit le héros (une équipe vient la relever). null : pas de charpente connue, ou plafond.
export function wornWork(s, key) {
  const o = lotNear.of(key); if (!o) return null; const x = Math.round(o.l.x), y = Math.round(o.l.y), q = workAt(s, x, y); if (q) return q.v === undefined ? q : workOn(s, x, y);
  const plan = planOfRoom(roomAt(x, y)), w = wearOf(s, key); if (!plan) return null; const F = frameOf(plan.k, plan.w, plan.p, plan.c), a = wearPieces(F, key, w), z = debris(F, a, w); return openWork(s, plan, { a: packState(a), hurt: 1, ...(z ? { z } : {}), ...(w >= 120 ? { sc: 9 } : {}) });
}

// Les maisons en feu à portée de vue : les flammes mangent les pièces à mesure que l'incendie monte, et noircissent le reste.
function burn(s) {
  eachBlaze(s, (b) => { const p = getNpc(s, s.playerIdx, P); if (cheb(b.x, b.y, p.gridX, p.gridY) > WEAR.far) return; const q = workOn(s, b.x, b.y); if (!q || (q.b && q.d === undefined)) return;
    const sc = Math.min(9, Math.floor((b.peak | 0) / 11)), L = liveOf(s, q); if (sc > (q.sc | 0)) { q.sc = sc; L.rev++; } toward.low(s, q, wearPieces(L.F, b.key, Math.min(ENTROPY.burnt - 1, (b.peak | 0) * WEAR.heat)), 'fire'); });
}
toward.low = (s, q, b, why) => { const a = liveOf(s, q).a; for (let i = 0; i < b.length; i++) if (b[i] > a[i]) b[i] = a[i]; return toward(s, q, b, why); }; // seulement vers le bas
stepCollapse.wear = (s) => { if (s.playerIdx < 0) return; burn(s); syncViews(s); };

// L'usure change (jour qui passe, tempête, feu, planches d'un habitant) : les pièces d'un ouvrage gardé suivent.
let busy = false;
addWear.hook = (s, key, w0, w) => {
  if (busy) return; const o = lotNear.of(key), q = o && workAt(s, Math.round(o.l.x), Math.round(o.l.y)); if (!q || q.v !== undefined) { if (s.wt && s.wt.wkv) s.wt.wkv.dirty = 1; return; } if (q.b && q.d === undefined) return;
  const L = liveOf(s, q); busy = true; if (w > w0) { if (w >= ENTROPY.burnt) q.sc = 9; toward.low(s, q, wearPieces(L.F, key, w), w >= ENTROPY.burnt ? 'fire' : 'age'); }
  else if (w < w0 && q.hurt) { let miss = 0; for (const v of L.a) if (v < 2) miss++; let n = w < 1 ? miss : Math.ceil((miss * (w0 - w)) / w0); while (n-- > 0) { const i = nextPieces(L.F, L.a)[0]; if (i === undefined) break; setPieces(s, q, [i], 2); } if (w < 1) delete q.z; finishWork(s, q); }
  busy = false;
};
// Des pièces changent (coup, équipe à l'ouvrage) : l'usure du lot suit, pour qui la lit (prix, besoins, bourg).
setPieces.after = (s, q, L) => { if (busy || q.v !== undefined || (q.b && q.d === undefined)) return; const key = lotKey(q); if (!lotNear.of(key)) return; const w = wearPieces.sum(L.F, L.a); if (Math.abs(w - wearOf(s, key)) < 1) return; busy = true; addWear(s, key, w, true); busy = false; };
