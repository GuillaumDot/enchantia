// www/src/collapse.js — Ce qui brise un bâtiment (pur, 0 DOM/Three/aléa). Un coup, le feu ou l'âge ôtent une pièce ; si une autre n'est plus portée, la
// charpente craque, chacun a le temps de s'écarter, puis elle tombe par vagues, du mur au toit (frame.settle) : ce qui tombe blesse qui est dessous et reste
// au sol en gravats, d'où l'on retire du bois et de la pierre. Rien ne disparaît : une pièce de moins, c'est un tas de plus.
//   strikePiece(s, by, x0, y0, x, y, dmg, how)   LINK combat : un coup qui traverse le mur entre deux cases ; how : 'cut' | 'blunt' | 'pick' | 'siege' | 'fire' | 'body'
//   breakPieces(s, q, liste, { by, why, state })  ôte (0) ou brise (1) des pièces de l'ouvrage q      stepCollapse(s, clk)  chaque pas du cœur
// Transitoire : s.wt.fall (ouvrages qui cèdent), L.hit (coups déjà reçus par pièce). Sauvegardé : q.z = gravats [poutres, planches, pierres, couverture], q.hurt.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { transientOf } from './climate.js';
import { emitSound } from './npc_sense.js';
import { harm } from './combat_body.js';
import { PIECE, frameOf, loose } from './frame.js';
import { workAt, workOn, liveOf, setPieces } from './works.js';

// creak : pas du cœur (0,1 s) entre le craquement et la chute ; wave : entre deux vagues ; keep : part de la matière qui se retrouve dans les gravats ; dig : gravats qu'un bras trie par minute ; use : part encore bonne
export const BREAK = Object.freeze({ creak: 16, wave: 5, keep: 0.7, dig: 0.4, use: 0.6, noise: 30, flee: 90 });
// Coups (points de dégâts) qu'une pièce encaisse avant de tomber ; à la moitié, elle est brisée
export const TOUGH = Object.freeze({ wood: Object.freeze({ base: 600, post: 90, plate: 80, truss: 110, wall: 45, roof: 35, door: 50 }), stone: Object.freeze({ base: 900, post: 260, plate: 80, truss: 110, wall: 220, roof: 35, door: 50 }) });
const HOW = { wood: { cut: 1, blunt: 0.8, pick: 0.6, siege: 4, fire: 2, body: 0.3 }, stone: { cut: 0.05, blunt: 0.5, pick: 1.2, siege: 4, fire: 0, body: 0 } };
const LOAD = { truss: 24, post: 14, plate: 14, wall: 12, roof: 9, door: 5 }, FL = MATH_CAPS.FLAGS, N = {}, cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
const falls = (s) => { const T = transientOf(s); return T.fall || (T.fall = new Map()); };
const stony = (F, p) => F.stone && /^(base|post|wall)$/.test(p) || p === 'base';

function rubble(q, F, list, fire) { // ce que les pièces tombées laissent au sol ; du bois brûlé il ne reste que des tisons
  const z = q.z || (q.z = [0, 0, 0, 0]); for (const i of list) PIECE[F.mat][F.part[i]].cost.forEach((c, j) => { z[j] = Math.round((z[j] + c * (fire && j !== 2 ? 0.1 : BREAK.keep)) * 10) / 10; });
}
function crush(s, q, F, at, list, by) { // qui se trouve dessous
  const C = new Map(), k0 = (x, y) => (x + 32768) * 65536 + y + 32768, add = (mx, mz, v) => { const c = frameOf.world(F, at, mx, mz).map(Math.round), k = k0(c[0], c[1]); C.set(k, Math.max(C.get(k) || 0, v)); };
  for (const i of list) { const p = F.part[i], w = LOAD[p]; if (!w) continue; const a = frameOf.at(F, i); if (p === 'truss') for (let u = 1 - F.A; u < F.A; u += 2) add(F.axis ? u : a[0], F.axis ? a[2] : u, w); else { add(a[0] - a[3], a[2] - a[4], w); if (p !== 'roof') add(a[0] + a[3], a[2] + a[4], w); } }
  let n = 0; if (C.size) for (let i = 0; i < s.npcCount; i++) { const e = getNpc(s, i, N), v = C.get(k0(e.gridX, e.gridY)); if (v && e.bitFlags & FL.ALIVE) { harm(s, -1, i, v + (e.entityId % 5), 'rubble', by); n++; } }
  return n;
}
function alarm(s, q) { // la charpente craque : qui est dessous ou contre le mur s'écarte et regarde
  const R = s.react || (s.react = []), r = Math.max(q.w, q.p) / 2 + 2; for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue; const n = getNpc(s, i, N); if (cheb(n.gridX, n.gridY, q.x, q.y) > r || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.COMBAT | FL.PRISON | FL.FLEE)) continue;
    const dx = Math.sign(n.gridX - q.x) || 1, dy = Math.sign(n.gridY - q.y), far = Math.ceil(r) + 2; let c = null; for (const [a, b] of [[dx, dy], [dx, 0], [0, dy || 1], [-dx, dy], [dx, -dy]]) { const x = q.x + a * far, y = q.y + b * far; if ((a || b) && !s.blocked(x, y)) { c = [x, y]; break; } } if (!c) continue;
    if (n.bitFlags & FL.ASLEEP) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); R[i] = { act: 'mourn', x: c[0], y: c[1], cx: q.x, cy: q.y, t: s.tick + BREAK.flee };
  }
}
function drop(s, q, L, list, o) { // des pièces tombent pour de bon : gravats, blessés, bruit
  setPieces(s, q, list, 0); rubble(q, L.F, list, o.why === 'fire'); const n = o.quiet ? 0 : crush(s, q, L.F, L.at, list, o.by ?? -1);
  s.events.push({ t: 'work_fall', id: q.i, list, x: q.x, y: q.y, town: q.t, by: o.by ?? -1, why: o.why || 'blow', n, tick: s.tick }); if (!o.quiet) emitSound(s, q.x, q.y, BREAK.noise, 'blast', o.by ?? -1);
}

// Ôte ou brise des pièces ; ce que plus rien ne porte cède ensuite, après un craquement. Retourne l'ouvrage entamé, ou null.
export function breakPieces(s, q, list, o = {}) {
  if (q && q.v !== undefined) q = workOn(s, q.x, q.y); if (!q) return null; const L = liveOf(s, q), v = o.state | 0, P = list.filter((i) => L.a[i] > v); if (!P.length) return q;
  if (!(q.b && q.d === undefined)) q.hurt = 1; if (v) setPieces(s, q, P, v); else drop(s, q, L, P, o);
  const T = falls(s); if (!v && !T.has(q.i) && loose(L.F, L.a).length) { T.set(q.i, { q, t: s.tick + (o.quiet ? 1 : BREAK.creak), by: o.by ?? -1, why: o.why }); s.events.push({ t: 'work_creak', id: q.i, x: q.x, y: q.y, tick: s.tick }); alarm(s, q); }
  return q;
}

// Un coup de `by` qui traverse le mur entre la case (x0, y0) et la case (x, y). Retourne { id, i, part, state (0 tombée, 1 brisée, 3 tient), left } ou null (rien à cet endroit).
export function strikePiece(s, by, x0, y0, x, y, dmg, how = 'blunt') {
  const a = workAt(s, x, y), b = workAt(s, x0, y0); let q = a || b; if (q && a === b) return null; if (!q || q.v !== undefined) q = workOn(s, x, y) || workOn(s, x0, y0); if (!q) return null;
  const L = liveOf(s, q), F = L.F, [px, pz] = frameOf.local(F, L.at, (x0 + x) / 2, (y0 + y) / 2), t = frameOf.slot(F, px, pz); return strikePiece.at(s, by, q, t, dmg, how, x, y);
}
// Le même coup, sur le tronçon t du mur de l'ouvrage q.
strikePiece.at = (s, by, q, t, dmg, how = 'blunt', x = q.x, y = q.y) => {
  const L = liveOf(s, q), F = L.F, O = F.off;
  const i = [t === F.door ? O.door : -1, O.wall + t, O.post + t, O.post + ((t + 1) % F.n)].find((k) => k >= 0 && L.a[k] > 0); if (i === undefined) return null;
  const p = F.part[i], m = stony(F, p) ? 'stone' : 'wood', H = L.hit || (L.hit = new Map()), max = TOUGH[F.mat][p], v = (H.get(i) || 0) + Math.max(0, dmg) * (HOW[m][how] ?? 0.5); H.set(i, v);
  const st = v >= max ? 0 : v >= max / 2 || L.a[i] === 1 ? 1 : L.a[i]; s.events.push({ t: 'work_hit', id: q.i, i, k: p, m, x: q.x, y: q.y, by, state: st, tick: s.tick }); emitSound(s, x, y, 12, 'work', by);
  if (st < L.a[i]) { breakPieces(s, q, [i], { by, why: 'blow', state: st }); if (!st) H.delete(i); } return { id: q.i, i, part: p, state: st, left: Math.max(0, max - v) };
};

// Trier les gravats : m minutes d'un bras ; ce qui est encore bon rejoint le tas (into, ordre de MATS). Retourne ce qui reste à trier.
export function clearRubble(q, m, into = q.m) {
  const z = q.z; if (!z) return 0; let left = m * BREAK.dig; for (const j of [3, 1, 0, 2]) { const k = Math.min(z[j], left); if (k <= 0) continue; z[j] = Math.round((z[j] - k) * 100) / 100; into[j] = Math.round((into[j] + k * BREAK.use) * 100) / 100; left -= k; }
  const r = clearRubble.left(q); if (r < 0.3) delete q.z; return r < 0.3 ? 0 : r;
}
clearRubble.left = (q) => (q.z ? q.z[0] + q.z[1] + q.z[2] + q.z[3] : 0);

// Chaque pas du cœur (sim_core.simTick) : les vagues d'une chute en cours ; à chaque minute, l'âge et le feu (work_wear.js). Retourne les bâtiments qui cèdent.
export function stepCollapse(s, clk) {
  if (clk && stepCollapse.wear) stepCollapse.wear(s); const T = s.wt && s.wt.fall; if (!T || !T.size) return 0;
  for (const [id, f] of T) {
    if (f.t > s.tick) continue; const L = liveOf(s, f.q), l = loose(L.F, L.a); if (!l.length) { T.delete(id); continue; }
    drop(s, f.q, L, l, f); f.t = s.tick + BREAK.wave;
  }
  return T.size;
}
stepCollapse.wear = null;
stepCollapse.drop = drop;
