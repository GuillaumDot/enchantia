// www/src/ward_wall.js — Sur le chemin de ronde (pur, 0 DOM/Three/aléa) : on monte par l'escalier d'une tour, on marche sur l'enceinte
// d'une tour à la suivante, on redescend à la relève. Un être « en haut » (s.wd.up[idx]) se tient sur une case de mur (pleine pour
// ceux d'en bas) ou sur la plate-forme d'une tour de guet ; il ne marche que sur le tour de l'enceinte. s.blocked est enveloppé une
// fois (installWalls) : là-haut, seul le chemin de ronde porte ; en bas, la herse baissée arrête qui doit rester dehors (ward_gate.js) ;
// celui qui passe sous un guetteur debout au-dessus du portail n'est pas gêné. Rien n'est sauvegardé : au chargement, qui se trouve
// sur une case de l'enceinte y est remonté (installWalls). Hauteur rendue : liftOf (ward_fx.js -> u.lift, loco.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { TC, townCell, SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { solidAt } from './collide.js';
import { wd, onWatch, dozing } from './ward.js';
import { postsOf, wallSpot, cellKey, LIFT } from './ward_posts.js';
import { barredAt } from './ward_gate.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, WALK = 11, PAUSE = 40; // pas de simulation par case de ronde ; pause au bout d'un tronçon

export const upOf = (s, i) => (s.wd ? s.wd.up[i] : undefined);
export function liftOf(s, i) { const u = upOf(s, i); if (!u) return 0; return u.k < 0 ? LIFT.tower : postsOf(s, u.p).lift || LIFT.wall; }
function upAt(s, x, y, self) {
  const W = s.wd; if (!W || !W.n) return -1;
  for (const j in W.up) { if (+j === self) continue; const n = getNpc(s, +j, O); if (n.gridX === x && n.gridY === y) return +j; }
  return -1;
}

// Monter : par l'escalier de la tour du poste (ronde : sur le chemin de ronde à hauteur de la tour ; tower : sur sa plate-forme).
export function goUp(s, i, id, post) {
  const P = postsOf(s, id), W = wd(s); let x, y, k = -1;
  if (post.k === 'tower') { [x, y] = post.top; if (upAt(s, x, y, i) >= 0) return false; }
  else if (P.ring && post.a >= 0) {
    const n = P.ring.length; k = -1;
    for (const o of [0, 1, -1, 2, -2, 3, -3]) { const q = (post.a + o + n) % n, c = P.ring[q]; if (upAt(s, c[0], c[1], i) < 0) { k = q; break; } }
    if (k < 0) return false; [x, y] = P.ring[k];
  } else return false;
  setNpc(s, i, { gridX: x, gridY: y });
  if (W.up[i] === undefined) W.n++;
  W.up[i] = { p: id, k, a: post.k === 'ronde' ? post.a : -1, b: post.k === 'ronde' ? post.b : -1, d: 1, w: PAUSE, bx: post.x, by: post.y };
  s.events.push({ t: 'ward', k: 'up', idx: i, p: id, tick: s.tick });
  return true;
}

// Redescendre par l'escalier (le pied de la tour, ou la case libre la plus proche) ; fall : tombé du mur (mort, chute).
export function goDown(s, i, fall = false) {
  const W = s.wd, u = W && W.up[i]; if (!u) return false;
  const n = getNpc(s, i, N), P = postsOf(s, u.p);
  let bx = u.bx, by = u.by;
  if (bx === undefined || fall) { let bd = 1e9; for (const q of P.posts) if (q.x !== undefined && q.k !== 'gate') { const d = (q.x - n.gridX) ** 2 + (q.y - n.gridY) ** 2; if (d < bd) { bd = d; bx = q.x; by = q.y; } } }
  if (bx === undefined) { bx = n.gridX; by = n.gridY + 1; }
  delete W.up[i]; W.n = Math.max(0, W.n - 1);
  const spot = freeCell(s, bx, by, i); setNpc(s, i, { gridX: spot[0], gridY: spot[1] });
  s.events.push({ t: 'ward', k: fall ? 'fall' : 'down', idx: i, p: u.p, tick: s.tick });
  return true;
}
function freeCell(s, x, y, i) {
  for (let r = 0; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const c = townCell(x + dx, y + dy); if (c === TC.WALL || c === TC.GATE) continue;
    if (!(s.blocked && s.blocked(x + dx, y + dy, i))) return [x + dx, y + dy];
  }
  return [x, y];
}

// Là-haut : seul le tour de l'enceinte porte (case voisine sur le chemin de ronde, libre de tout autre guetteur).
function upBlocked(s, u, x, y, self) {
  if (u.k < 0) return true; // plate-forme d'une tour de guet : on n'en bouge qu'en redescendant
  const P = postsOf(s, u.p); if (!P.set || !P.set.has(cellKey(x, y))) return true;
  return upAt(s, x, y, self) >= 0;
}
// En bas, sous un guetteur posté au-dessus du portail : seuls le décor, les coins et les autres passants comptent.
function groundOnly(s, x, y, self) {
  if (solidAt(s, x, y)) return true;
  const b = self * 64, x0 = s.dv.getInt16(b + 4, true), y0 = s.dv.getInt16(b + 6, true);
  if (Math.abs(x - x0) === 1 && Math.abs(y - y0) === 1 && (solidAt(s, x0, y) || solidAt(s, x, y0))) return true;
  for (let j = 0; j < s.npcCount; j++) { if (j === self || (s.wd.up[j] !== undefined)) continue; const n = getNpc(s, j, O); if (n.gridX === x && n.gridY === y && n.bitFlags & FL.ALIVE) return true; }
  return false;
}

// Enveloppe s.blocked (une fois) et remonte sur l'enceinte qui s'y trouve déjà (partie rechargée). Retourne le nombre d'êtres en haut.
export function installWalls(s) {
  const W = wd(s);
  for (const t of [...SETTLEMENTS, ...SITES]) postsOf(s, t.id);
  if (s.blocked && !s.blocked.ward) {
    const base = s.blocked;
    const f = (x, y, self) => {
      const V = s.wd, u = V && self >= 0 ? V.up[self] : undefined;
      if (u !== undefined) return upBlocked(s, u, x, y, self);
      if (self >= 0 && barredAt(s, x, y, self)) return true;
      const r = base(x, y, self);
      return r && V.n && self >= 0 && townCell(x, y) === TC.GATE && upAt(s, x, y, self) >= 0 ? groundOnly(s, x, y, self) : r;
    };
    f.ward = true; f.base = base; s.blocked = f;
  }
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    if (W.up[i] !== undefined) { k++; continue; }
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    const sp = wallSpot(s, n.gridX, n.gridY); if (!sp || (sp.k >= 0 && townCell(n.gridX, n.gridY) === TC.GATE)) continue;
    const q = sp.post || sp.P.posts.find((p) => p.k === 'ronde' && (p.a === sp.k || p.b === sp.k)) || sp.P.posts.find((p) => p.k === 'ronde');
    W.up[i] = { p: sp.P.id, k: sp.k, a: q && q.a !== undefined ? q.a : sp.k, b: q && q.b !== undefined ? q.b : -1, d: 1, w: PAUSE, bx: q ? q.x : undefined, by: q ? q.y : undefined };
    W.n++; k++;
  }
  return k;
}

// Un pas le long du tour vers le rang `goal` (le plus court des deux sens). false : la case est prise par un autre guetteur.
function walk(s, i, u, goal) {
  const P = postsOf(s, u.p), n = P.ring.length, fw = (goal - u.k + n) % n, dir = fw <= n - fw ? 1 : -1, k = (u.k + dir + n) % n, c = P.ring[k];
  if (upAt(s, c[0], c[1], i) >= 0) return false;
  u.k = k; setNpc(s, i, { gridX: c[0], gridY: c[1] }); return true;
}

// À chaque pas de simulation : la ronde des guetteurs (aller-retour d'une tour à la suivante, une pause à chaque bout) ; à la relève,
// retour à la tour et descente. Les morts tombent au pied du mur ; le héros va où il veut (input_move -> s.blocked).
export function stepWalls(s) {
  const W = s.wd; if (!W || !W.n) return 0;
  let moved = 0;
  for (const key in W.up) {
    const i = +key, u = W.up[i], n = getNpc(s, i, N);
    if (i === s.playerIdx) { // le héros marche où il veut (input_move -> s.blocked) : on suit son rang sur le tour
      if (!(n.bitFlags & FL.ALIVE)) { goDown(s, i, true); continue; }
      const R = u.k >= 0 ? postsOf(s, u.p).ring : null, c = R && R[u.k];
      if (c && (c[0] !== n.gridX || c[1] !== n.gridY)) { const q = R.findIndex((r) => r[0] === n.gridX && r[1] === n.gridY); if (q >= 0) u.k = q; }
      continue;
    }
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.DEAD) { goDown(s, i, true); continue; }
    if (n.bitFlags & (FL.COMBAT | FL.ASLEEP) || dozing(s, i)) continue;
    const duty = onWatch(s, i, n) || W.al[u.p] > s.tick;
    if (!duty) { if (u.k < 0 || u.k === u.a || u.a < 0) goDown(s, i); else if ((s.tick + i) % WALK === 0 && walk(s, i, u, u.a)) moved++; continue; }
    if (u.k < 0 || u.b < 0 || W.al[u.p] > s.tick) continue; // tour de guet, ou alerte : on reste à son créneau
    if (u.w > 0) { u.w--; continue; }
    if ((s.tick + i) % WALK) continue;
    const goal = u.d > 0 ? u.b : u.a;
    if (u.k === goal) { u.d = -u.d; u.w = PAUSE; continue; }
    if (walk(s, i, u, goal)) moved++; else u.w = 10;
  }
  return moved;
}
