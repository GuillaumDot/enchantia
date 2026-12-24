// www/src/bridge_state.js — L'état des ponts (pur, 0 DOM/Three ; aléa = graine). Un pont du plan (bridge_plan.js) est sain, abîmé ou rompu.
// Sain, il ne pèse rien : s.w.zn.a.br ne tient que les autres, par clé stable (zone_state.bridgeOk.key : sa plus petite case) :
//   [état 100 neuf … 0 rompu, jour de fin prévu (0 : pas de chantier), cause, bois, pierre, journées qui manquent, bourg payeur (-1)]
// Rompu, son tablier est ôté de la grille (grid.getCell.fall : les cases redeviennent l'eau d'en dessous, sans une seule retouche sauvée) :
// tout l'ouvrage s'il est court, douze cases au milieu du Grand Pont. Ni charrette ni marcheur n'y passe plus, chacun fait le tour ou
// attend (cart_road.roadShut.cut et .gap) ; l'hiver, la glace du fleuve porte un homme et un cheval, jamais un attelage. Un pont trop
// abîmé (BR.weak) n'est plus pris par les charrettes. Qui le refait : bridge_works.js. Feu, crue, usure : wearBridges (heures et jours).
//   bridgeCuts(s), layCuts(s)   ce qui est coupé (s.wt.cut : { rev, R: route -> trous }), et la grille remise d'accord (reprise de partie)
//   hurtBridge(s, b, n, why, who)   mendBridge(s, b, n)   bridgeBy(s, x, y, r)   wearBridges(s, beat, t)
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { BRIDGE, bridgeAt } from './bridge_plan.js';
import { PATHS, roadShut } from './cart_road.js';
import { cartsOf, stepCarts } from './caravan.js';
import { heightAt } from './relief.js';
import { frozen, transientOf } from './climate.js';
import { bridgeOk, znOf, BEAT } from './zone_state.js';
import { zoneAt } from './biome.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = { s: 0, d: 0, nx: 0, ny: 0 }, N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
// weak : sous cet état, les charrettes n'y vont plus ; long, hole : un ouvrage plus long ne perd que son milieu (cases) ; fire : bois brûlé par minute de feu dessous ;
// flood, worn : ce qu'un orage ou une année arrache à un pont de bois ; ST : rang des champs de l'entrée
export const BR = Object.freeze({ ST: 0, DUE: 1, WHY: 2, WOOD: 3, STONE: 4, WORK: 5, TOWN: 6, weak: 25, long: 14, hole: 12, fire: 5, flood: 45,
  why: Object.freeze(['', 'feu', 'crue', 'héros', 'bandits', 'usure', 'siège']), tough: Object.freeze([1.4, 1.6, 1, 0.25, 0.06]) }); // tough : ce que prend chaque genre (gué, passerelle, bois, pierre, Grand Pont)
const isWood = (b) => b.type === BRIDGE.PLANK || b.type === BRIDGE.WOOD, all = (s) => (s.w && s.w.zn ? s.w.zn.a.br : null);
const real = (b) => !!b && !b.quay && b.type >= 0 && !!b.line;
export const bridgeOf = (key) => { const x = Math.floor((+key + 2048) / 4096), b = bridgeAt(x, +key - x * 4096); return real(b) ? b : null; }; // l'ouvrage d'une clé

// Les cases qui tombent quand le pont b rompt : [x, y, …].
export function gapOf(b) {
  if (b.gap) return b.gap; const out = [], mid = b.type === BRIDGE.GRAND ? b.bank + (b.len - b.bank) / 2 : b.len / 2;
  for (let i = 0; i < b.cells.length; i += 2) { bridgeAt.along(b, b.cells[i], b.cells[i + 1], O); if (b.len > BR.long && Math.abs(O.s * b.len - mid) > BR.hole / 2) continue; out.push(b.cells[i], b.cells[i + 1]); }
  return (b.gap = out);
}
function under(g, b, x, y) { // l'eau que le tablier cache : celle de la case mouillée la plus proche
  for (let r = 1; r <= 8; r++) for (const [dx, dy] of N8) { if (bridgeAt(x + dx * r, y + dy * r) === b) continue; const v = getCell.base(g, x + dx * r, y + dy * r); if ((v & 15) === 4) return v; }
  return 0;
}
function bank(s, b, x, y) { // la terre ferme la plus proche d'une case du trou
  for (let r = 1; r <= 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const v = getCell(s.grid, x + dx, y + dy); if ((v & 15) !== 4 && !(s.blocked && s.blocked(x + dx, y + dy))) return [x + dx, y + dy]; }
  return [b.x0, b.y0];
}

// Ce qui est coupé, à jour : refait quand un pont rompt, se répare, ou quand une route neuve rejoint le réseau.
export function bridgeCuts(s) {
  const T = transientOf(s), A = all(s) || {}, C = T.cut || (T.cut = { rev: 0, sig: '', R: new Map(), on: new Set() }); let sig = PATHS.length + '';
  for (const k in A) sig += A[k][0] <= 0 ? '|' + k : A[k][0] <= BR.weak ? '~' + k : '';
  if (sig === C.sig) return C; C.sig = sig; C.rev++; C.R = new Map();
  for (const k in A) {
    if (A[k][0] > BR.weak) continue; const b = bridgeOf(k); if (!b) continue; const S = new Set(), G = gapOf(b); for (let i = 0; i < G.length; i += 2) S.add(G[i] * 4096 + G[i + 1]);
    PATHS.forEach((P, r) => { let a = -1, z = -1; const n = P.length >> 1; for (let j = 0; j < n; j++) if (S.has(P[j * 2] * 4096 + P[j * 2 + 1])) { if (a < 0) a = j; z = j; } if (a >= 0) { const L = C.R.get(r) || []; L.push([a - 1, z + 1, A[k][0] > 0 ? 1 : 0]); C.R.set(r, L); } }); // une case de marge : la voie de droite coupe le trou en biais
  }
  return C;
}
const live = (s, L, foot) => !!L && L.some((g) => (foot ? !g[2] && !frozen(s) : true)); // à pied, à cheval : la glace porte, et un pont branlant aussi
roadShut.cut = (s, r, foot = 0) => { const C = s.wt && s.wt.cut; return !!C && C.R.size > 0 && live(s, C.R.get(r), foot); };
roadShut.any = (s) => { const C = s.wt && s.wt.cut; return !!C && C.R.size > 0; };
roadShut.gap = (s, r, k, foot = 0) => { const C = s.wt && s.wt.cut, L = C && C.R.size ? C.R.get(r) : null; return !!L && live(s, L, foot) && L.some((g) => k >= g[0] && k <= g[1] && !(foot && g[2])); };

// La grille dit-elle la même chose que les états ? Tabliers ôtés, tabliers rendus. Rend le nombre d'ouvrages touchés.
export function layCuts(s) {
  const C = bridgeCuts(s), A = all(s) || {}, g = s.grid; if (!g) return 0; let n = 0;
  if (C.g !== g) { C.g = g; C.on = new Set(); }
  for (const k in A) if (A[k][0] <= 0 && !C.on.has(k)) { const b = bridgeOf(k); if (!b) continue; const G = gapOf(b); C.on.add(k); n++; for (let i = 0; i < G.length; i += 2) { const v = under(g, b, G[i], G[i + 1]); if (v) getCell.fall(g, G[i], G[i + 1], v); } }
  for (const k of [...C.on]) if (!A[k] || A[k][0] > 0) { const b = bridgeOf(k), G = b ? gapOf(b) : []; C.on.delete(k); n++; for (let i = 0; i < G.length; i += 2) getCell.fall(g, G[i], G[i + 1], 0); }
  if (n) { heightAt.reset(g); C.lay = (C.lay | 0) + 1; }
  return n;
}
// Ce qu'il faut pour refaire l'ouvrage : [bois (planches), pierre (blocs), journées d'homme].
export function billOf(b) { const n = Math.min(BR.hole, Math.max(2, Math.round(b.span))), m = [[0, 3], [3, 0], [6, 0.5], [2, 8], [3, 10]][b.type]; const w = Math.round(n * m[0]), p = Math.round(n * m[1]); return [w, p, Math.max(2, Math.round(w / 5 + p / 4))]; }

const landOf = (s, b, at) => (b.type === BRIDGE.GRAND ? 5 : zoneAt(s.seed, at[0], at[1])); // le pays qui le perd : le milieu du Grand Pont est déjà du côté de l'île PvP, dont les anneaux se comptent aussi de 1 à 5
const HOLE = new Map(); // gapOf.at(s, clé) -> { x, y, z, grand } : le milieu de ce qui manque, là où cela se voit (la clé, elle, est un bout du pont), et le pays qui le perd
gapOf.at = (s, k) => { const id = s.seed + ':' + k; let o = HOLE.get(id); if (o) return o; const b = bridgeOf(k), G = b ? gapOf(b) : []; if (!G.length) return null; const m = (G.length >> 2) * 2; HOLE.set(id, o = { x: G[m], y: G[m + 1], z: landOf(s, b, G), grand: b.type === BRIDGE.GRAND }); return o; };
function fall(s, b, k, q, who) { // il tombe : ceux qui étaient dessus vont à l'eau, la cargaison coule, chacun regagne la rive
  const G = gapOf(b), S = new Set(), [w, p, d] = billOf(b); for (let i = 0; i < G.length; i += 2) S.add(G[i] * 4096 + G[i + 1]);
  q[BR.ST] = 0; q[BR.DUE] = 0; q[BR.WOOD] = w; q[BR.STONE] = p; q[BR.WORK] = d; q[BR.TOWN] = -1; let lost = 0; const at = [G[0], G[1]];
  for (const c of cartsOf(s)) if (c.rot < 99 && (S.has(c.cx * 4096 + c.cy) || (c.st < 2 && S.has(c.x * 4096 + c.y)))) { stepCarts.sink(s, c); lost++; }
  layCuts(s);
  for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N); if (!S.has(n.gridX * 4096 + n.gridY)) continue; const to = bank(s, b, n.gridX, n.gridY); setNpc(s, i, { gridX: to[0], gridY: to[1], ...(n.bitFlags & FL.ALIVE ? { hp: Math.max(1, n.hp - 8 - n.level), cold: Math.min(255, n.cold + 60) } : {}) }); const r = s.rt && s.rt[i]; if (r) { r.path = null; r.tx = to[0]; r.ty = to[1]; } s.events.push({ t: 'bridge_dunk', idx: i, key: +k, tick: s.tick }); }
  s.events.push({ t: 'placed', kind: 'bridge', x: at[0], y: at[1], tick: s.tick }, { t: 'bridge_down', key: +k, x: at[0], y: at[1], why: BR.why[q[BR.WHY]] || '', who, lost, tick: s.tick }); znOf.tell(s, 'bridge', landOf(s, b, at), { key: +k, on: 0, why: BR.why[q[BR.WHY]] || '', x: at[0], y: at[1] });
}

// Abîme le pont b de n points (cause : rang dans BR.why ; who : l'être qui le fait, -1 : personne). Rend l'état qui reste.
export function hurtBridge(s, b, n, why = 0, who = -1) {
  if (!real(b) || !(n > 0)) return -1; const A = znOf(s).a.br, k = bridgeOk.key(b), q = A[k] || (A[k] = [100, 0, 0, 0, 0, 0, -1]); if (q[BR.ST] <= 0) return 0;
  const was = q[BR.ST]; q[BR.ST] = Math.max(0, Math.round((was - n) * 10) / 10); q[BR.WHY] = why;
  if (q[BR.ST] <= 0) fall(s, b, k, q, who); else if (was > BR.weak !== q[BR.ST] > BR.weak) { bridgeCuts(s); s.events.push({ t: 'bridge_weak', key: k, x: b.x0, y: b.y0, tick: s.tick }); }
  return q[BR.ST];
}
// Répare de n points un pont abîmé, ou relève un pont rompu (n >= 100) : à neuf, son entrée disparaît de la sauvegarde.
export function mendBridge(s, b, n = 100) {
  const A = znOf(s).a.br, k = bridgeOk.key(b), q = A[k]; if (!q) return 100; const down = q[BR.ST] <= 0; if (down && n < 100) return 0;
  q[BR.ST] = Math.min(100, q[BR.ST] + n); if (q[BR.ST] >= 100) delete A[k]; layCuts(s);
  if (down) { const G = gapOf(b); s.events.push({ t: 'placed', kind: 'bridge', x: G[0], y: G[1], tick: s.tick }, { t: 'bridge_up', key: k, x: G[0], y: G[1], tick: s.tick }); znOf.tell(s, 'bridge', landOf(s, b, G), { key: k, on: 1, x: G[0], y: G[1] }); }
  return A[k] ? A[k][BR.ST] : 100;
}
// L'ouvrage à r cases de (x, y) : { b, k, st } ou null. Lu sur le plan : un pont rompu se trouve aussi.
export function bridgeBy(s, x, y, r = 3) {
  let best = null, bd = 99; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); if (d >= bd) continue; const b = bridgeAt(x + dx, y + dy); if (real(b)) { best = b; bd = d; } }
  if (!best) return null; const k = bridgeOk.key(best), q = (all(s) || {})[k]; return { b: best, k, st: q ? q[BR.ST] : 100, q: q || null };
}
let RB = null; // les ponts que prend une route, une fois par tracé
export function roadBridges() { if (RB && RB.n === PATHS.length) return RB.L; const S = new Map(); PATHS.forEach((P, r) => { for (let i = 0; i < P.length; i += 2) { const b = bridgeAt(P[i], P[i + 1]); if (real(b)) { if (!S.has(b)) S.set(b, new Set()); S.get(b).add(r); } } }); RB = { n: PATHS.length, L: [...S].map(([b, R]) => ({ b, R: [...R] })) }; return RB.L; }

// Feu (chaque minute, sur les seules cases qui brûlent), orage (chaque jour d'orage) : ce que le temps fait aux ponts. Rend le nombre de ponts touchés.
export function wearBridges(s, beat) {
  let n = 0;
  if (beat === BEAT.MIN) {
    const A = s.grid && s.grid.active; if (!A || !A.size) return 0; const hot = new Set(); let c = 0;
    for (const k of A) { if (++c > 160) break; const x = (k >>> 16) << 16 >> 16, y = (k & 0xffff) << 16 >> 16; if (x < -1024 || x > 1024 || ((getCell(s.grid, x, y) >> 4) & 7) !== wearBridges.fire) continue; const o = bridgeBy(s, x, y, 1); if (o && isWood(o.b) && o.st > 0) hot.add(o.b); }
    for (const b of hot) { hurtBridge(s, b, BR.fire, 1); n++; } return n;
  }
  if (beat !== BEAT.DAY || s.weather !== 3 || frozen(s)) return 0; // la crue : un orage gonfle les eaux et charrie des troncs
  for (const { b } of roadBridges()) { const h = hash2D(bridgeOk.key(b) | 0, s.day, s.seed ^ 0xc10e) >>> 0; if (h % 100 < 30) { hurtBridge(s, b, Math.round((8 + (h >>> 8) % BR.flood) * BR.tough[b.type]), 2); n++; } }
  return n;
}
wearBridges.fire = 2; // grid.js EL.FIRE
