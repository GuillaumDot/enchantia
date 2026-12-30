// www/src/ward_wall.js — Sur le rempart (pur, 0 DOM/Three/aléa) : on monte par un escalier, on fait le tour de l'enceinte d'un bon pas,
// on s'arrête aux tours et aux créneaux pour scruter les champs (parfois jusqu'à la plate-forme, d'où l'on voit plus loin), on passe
// au-dessus des portails ; deux rondes qui se croisent échangent un mot et font demi-tour ; à la relève, on descend par l'escalier le plus
// proche. À l'alerte, on accourt au point du mur qui fait face au danger (ward_watch.js y tire à l'arc). Un être « en haut » (s.wd.up[idx])
// se tient sur une place du parcours (rampart.js) ou sur une tour de guet ; s.blocked est enveloppé une fois (installWalls) : là-haut,
// seul le parcours porte ; en bas, la herse baissée arrête qui doit rester dehors (ward_gate.js), et un guetteur au-dessus ne gêne pas.
// Rien n'est sauvegardé : au chargement, qui se trouve sur une case de l'enceinte y est remonté. Le corps : rampart_fx.js.
// u = { p lieu, k rang (-1 : tour de guet), a rang d'accès, d sens, w pas avant le prochain geste, hi sur la plate-forme, out pas où il
//       touche terre, bx, by pied de l'accès, n places depuis la dernière halte, ps halte en cours, bk fois où le passage était pris }
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { TC, townCell, SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { solidAt } from './collide.js'; import { downOf } from './balance.js';
import { wd, onWatch, dozing, wardKind, schedAt, WATCH_SCHED } from './ward.js';
import { postsOf, postOf, wallSpot, cellKey, LIFT } from './ward_posts.js';
import { routeTo, routeTicks, outward } from './rampart.js';
import { barredAt } from './ward_gate.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, Q = {};
const PAUSE = Object.freeze({ tower: 60, crenel: 35, top: 110, chat: 45, end: 25 }), LADDER = 58; // haltes (pas de 100 ms) ; monter à une tour de guet
const LINES = ['Rien à signaler.', 'Tout est calme de mon côté.', 'Garde l\'œil sur la lisière.', 'Un feu au loin, rien de plus.', 'J\'ai les pieds gelés.', 'La relève n\'est pas pressée.', 'La route est vide.'];

export const upOf = (s, i) => (s.wd ? s.wd.up[i] : undefined);
export function liftOf(s, i) { const u = upOf(s, i); if (!u) return 0; if (u.k < 0 || u.hi) return LIFT.tower; const M = postsOf(s, u.p).M; return M && M.pos[u.k] ? M.pos[u.k].h : LIFT.wall; }
function upAt(s, x, y, self) {
  const W = s.wd; if (!W || !W.n) return -1;
  for (const j in W.up) { if (+j === self) continue; const n = getNpc(s, +j, O); if (n.gridX === x && n.gridY === y) return +j; }
  return -1;
}

// Pas de simulation entre le pied d'un accès et sa place en haut (escalier, gradins).
const climbT = (P, A) => routeTicks([...A.foot, 0], [[...A.land, A.h, 'climb'], [P.M.pos[A.k].x, P.M.pos[A.k].y, P.M.pos[A.k].h, '']]);

// Monter : ronde, par l'escalier du poste jusqu'au chemin de ronde ; tower, par l'échelle jusqu'à la plate-forme.
export function goUp(s, i, id, post) {
  const P = postsOf(s, id), W = wd(s); let x, y, k = -1, w = LADDER;
  if (post.k === 'tower') { [x, y] = post.top; if (upAt(s, x, y, i) >= 0) return false; }
  else if (P.M && post.a >= 0) {
    for (let o = 0, f = post.a, b = post.a; o < 4 && k < 0; o++) { if (f >= 0 && upAt(s, ...P.ring[f], i) < 0) k = f; else if (b >= 0 && upAt(s, ...P.ring[b], i) < 0) k = b; f = f < 0 ? -1 : P.M.nx[f]; b = b < 0 ? -1 : P.M.pv[b]; }
    if (k < 0) return false; [x, y] = P.ring[k]; w = climbT(P, post.acc);
  } else return false;
  setNpc(s, i, { gridX: x, gridY: y });
  if (W.up[i] === undefined) W.n++;
  W.up[i] = { p: id, k, a: post.k === 'ronde' ? post.a : -1, d: (i + s.day) & 1 ? 1 : -1, w, hi: 0, out: 0, n: 0, ps: 0, bk: 0, bx: post.x, by: post.y };
  s.events.push({ t: 'ward', k: 'up', idx: i, p: id, tick: s.tick });
  return true;
}

// Redescendre par l'escalier (le pied de la tour, ou la case libre la plus proche) ; fall : tombé du mur (mort, chute).
export function goDown(s, i, fall = false) {
  const W = s.wd, u = W && W.up[i]; if (!u) return false;
  const n = getNpc(s, i, N), P = postsOf(s, u.p);
  let bx = u.bx, by = u.by; if (u.k >= 0 && !fall && !u.out) { const q = accessNear(P, u.k); if (q) { bx = u.bx = q.x; by = u.by = q.y; } } // l'escalier le plus proche de là où il est ; le corps (rampart_fx.leave) prend le même
  if (bx === undefined || fall) { let bd = 1e9; for (const q of P.posts) if (q.x !== undefined && q.k !== 'gate') { const d = (q.x - n.gridX) ** 2 + (q.y - n.gridY) ** 2; if (d < bd) { bd = d; bx = q.x; by = q.y; } } }
  if (bx === undefined) { bx = n.gridX; by = n.gridY + 1; }
  delete W.up[i]; W.n = Math.max(0, W.n - 1);
  const spot = freeCell(s, bx, by, i); setNpc(s, i, { gridX: spot[0], gridY: spot[1] });
  s.events.push({ t: 'ward', k: fall ? 'fall' : 'down', idx: i, p: u.p, tick: s.tick });
  return true;
}
// Le poste de ronde (donc l'escalier) le plus proche de la place k, à vol d'oiseau ; goDown.near : pour le geste du héros (interact_ward.js).
function accessNear(P, k) { const o = P.M.pos[k]; let b = null, bd = 1e9; for (const q of P.ups) { if (q.k !== 'ronde') continue; const c = P.M.pos[q.a], d = Math.hypot(c.x - o.x, c.y - o.y); if (d < bd) { bd = d; b = q; } } return b; }
goDown.exit = accessNear; goDown.near = (s, u, r = 3) => { const P = postsOf(s, u.p); if (u.k < 0) return true; const q = accessNear(P, u.k); return !!q && Math.hypot(P.M.pos[q.a].x - P.M.pos[u.k].x, P.M.pos[q.a].y - P.M.pos[u.k].y) <= r; };
function freeCell(s, x, y, i) {
  for (let r = 0; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const c = townCell(x + dx, y + dy); if (c === TC.WALL || c === TC.GATE) continue;
    if (!(s.blocked && s.blocked(x + dx, y + dy, i))) return [x + dx, y + dy];
  }
  return [x, y];
}

// Là-haut : seul le parcours porte, libre de tout autre guetteur ; on ne saute pas du mur au portail (plus haut) hors d'une tour.
function upBlocked(s, u, x, y, self) {
  if (u.k < 0) return true; // plate-forme d'une tour de guet : on n'en bouge qu'en redescendant
  const P = postsOf(s, u.p), k = P.set ? P.set.get(cellKey(x, y)) : undefined; if (k === undefined) return true;
  const a = P.M.pos[u.k], b = P.M.pos[k]; if (Math.abs(a.h - b.h) > 0.6 && a.p.k !== 'tower' && b.p.k !== 'tower') return true;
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
      return r && V.n && self >= 0 && upAt(s, x, y, self) >= 0 ? groundOnly(s, x, y, self) : r;
    };
    f.ward = true; f.base = base; s.blocked = f;
  }
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    if (W.up[i] !== undefined) { k++; continue; }
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    const sp = wallSpot(s, n.gridX, n.gridY); if (!sp || (sp.k >= 0 && townCell(n.gridX, n.gridY) === TC.GATE)) continue;
    const q = sp.post || accessNear(sp.P, sp.k);
    W.up[i] = { p: sp.P.id, k: sp.k, a: q && q.a !== undefined ? q.a : sp.k, d: i & 1 ? 1 : -1, w: 0, hi: 0, out: 0, n: 0, ps: 0, bk: 0, bx: q ? q.x : undefined, by: q ? q.y : undefined };
    W.n++; k++;
  }
  return k;
}

const face = (s, i, x, y) => { const r = s.rt && s.rt[i]; if (!r) return; r.face = x === undefined ? 0 : 1; if (r.face) { r.fx = x; r.fy = y; } };
// En halte, il regarde les champs, puis d'un côté et de l'autre ; w : pas restants.
function scan(s, i, u, o, w) { const [nx, ny] = outward(o), a = [0, 0.9, 0, -0.9][(w / 14 | 0) & 3], c = Math.cos(a), z = Math.sin(a); face(s, i, o.x + (nx * c - ny * z) * 9, o.y + (nx * z + ny * c) * 9); }

// Un pas de ronde vers la place k. false : elle est prise (qui : upAt).
function walk(s, i, u, M, k, run) {
  const a = M.pos[u.k], b = M.pos[k]; if (downOf(s, i) || upAt(s, b.cx, b.cy, i) >= 0) return false;
  u.w = Math.max(5, Math.round(routeTicks([a.x, a.y, a.h], routeTo(a, b)) * (run ? 0.55 : 1))); u.k = k; u.n++; u.bk = 0; u.ps = 0;
  setNpc(s, i, { gridX: b.cx, gridY: b.cy }); face(s, i); return true;
}
// Vers le rang goal par le plus court des deux sens du tronçon ; false : pris, ou rien n'y mène.
function toward(s, i, u, M, goal, run) {
  let f = u.k, b = u.k; for (let n = 0; n < 200; n++) { f = f < 0 ? -1 : M.nx[f]; b = b < 0 ? -1 : M.pv[b]; if (f === goal) return walk(s, i, u, M, M.nx[u.k], run); if (b === goal) return walk(s, i, u, M, M.pv[u.k], run); if (f < 0 && b < 0) return false; }
  return false;
}
const arcOf = (M, k) => M.arcs.find((a) => a.ks.includes(k));

// Son service le tient-il en haut en ce moment ? Veille ou ronde de jour (patrol), à un poste du rempart ou d'une tour.
function aloft(s, i, n) { const q = postOf(s, i); if (!q || !q.top) return false; if (onWatch(s, i, n)) return true; const sh = WATCH_SCHED[wardKind(s, i, n, 'civil')]; return !!sh && !(n.bitFlags & (FL.PRISON | FL.DEAD)) && schedAt(sh, s.minute, i, s.seed | 0) === 'patrol'; }
stepWalls.duty = aloft;
// Loin des yeux du héros, la ronde n'attend pas : celui qu'on trouve à son poste est déjà quelque part sur son tronçon.
stepWalls.along = (s, i) => {
  const u = upOf(s, i), M = u && u.k >= 0 ? postsOf(s, u.p).M : null, A = M && arcOf(M, u.k), p = getNpc(s, s.playerIdx, Q); if (!A) return;
  for (let j = 0, k0 = (hash2D(i, s.tick >> 6, s.seed | 0) >>> 0) % A.ks.length; j < 6; j++) { const k = A.ks[(k0 + j * 7) % A.ks.length], o = M.pos[k]; if (Math.max(Math.abs(o.cx - p.gridX), Math.abs(o.cy - p.gridY)) < 14 || upAt(s, o.cx, o.cy, i) >= 0) continue; u.k = k; u.w = 0; setNpc(s, i, { gridX: o.cx, gridY: o.cy }); return; }
};

function patrol(s, i, u, P) { // la ronde : place après place ; halte aux tours, et toutes les 6 à 9 places
  const M = P.M, o = M.pos[u.k], h = hash2D(i * 31 + u.k, s.tick >> 7, s.seed | 0) >>> 0;
  if (u.hi) { u.hi = 0; u.w = LADDER >> 1; u.ps = 1; return 0; } // il redescend de la plate-forme
  if (!u.ps && o.p.k === 'tower' && u.tw !== o.p) { u.tw = o.p; u.ps = 1; if (h % 3 === 0 && !(s.w && s.w.wd && s.w.wd[u.p] && s.w.wd[u.p][0] >= 40 && h % 2)) { u.hi = 1; u.w = PAUSE.top + (LADDER >> 1); } else u.w = PAUSE.tower; u.n = 0; return 0; }
  if (!u.ps && u.n >= 6 + h % 4 && o.p.k !== 'gate') { u.ps = 1; u.n = 0; u.w = PAUSE.crenel + (h >>> 8) % 25; return 0; }
  const k = u.d > 0 ? M.nx[u.k] : M.pv[u.k];
  if (k < 0) { u.d = -u.d; u.ps = 1; u.w = PAUSE.end; return 0; } // le chemin s'arrête à une poterne : demi-tour
  if (walk(s, i, u, M, k)) return 1;
  const j = upAt(s, M.pos[k].cx, M.pos[k].cy, i), v = s.wd.up[j], q = getNpc(s, j, Q);
  if (j === s.playerIdx || !v || v.d === u.d || v.k < 0) { u.w = 8; face(s, i, q.gridX, q.gridY); if (++u.bk > 4) { u.bk = 0; u.d = -u.d; } return 0; } // le héros, ou un autre en halte devant : on patiente, puis on repart dans l'autre sens
  const W = s.wd, C = W.cht || (W.cht = {}); // deux rondes se croisent : un mot, et chacun repart d'où il vient
  u.d = -u.d; v.d = -v.d; u.w = v.w = PAUSE.chat; u.ps = v.ps = 1; u.n = v.n = 0; face(s, i, q.gridX, q.gridY); face(s, j, M.pos[u.k].x, M.pos[u.k].y); u.ch = v.ch = s.tick + PAUSE.chat;
  if (!(C[u.p] > s.tick)) { C[u.p] = s.tick + 600; s.events.push({ t: 'ward', k: 'chat', idx: i, tg: j, p: u.p, line: LINES[h % LINES.length], tick: s.tick }); }
  return 0;
}

// À chaque pas de simulation : la ronde des guetteurs, l'alerte, la relève. Les morts tombent au pied du mur ; le héros va où il veut.
export function stepWalls(s) {
  const W = s.wd; if (!W || !W.n) return 0;
  let moved = 0;
  for (const key in W.up) {
    const i = +key, u = W.up[i], n = getNpc(s, i, N), P = postsOf(s, u.p), M = P.M;
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.DEAD) { goDown(s, i, true); continue; }
    if (i === s.playerIdx) { const q = u.k >= 0 && P.set ? P.set.get(cellKey(n.gridX, n.gridY)) : undefined; if (q !== undefined) u.k = q; continue; } // le héros marche où il veut (input_move -> s.blocked) : on suit son rang
    if (n.bitFlags & (FL.COMBAT | FL.ASLEEP) || dozing(s, i)) continue;
    if (u.out) { if (s.tick >= u.out) goDown(s, i); continue; } // en train de descendre
    if (u.k >= 0 && M.to[u.k] !== undefined) u.k = M.to[u.k];
    const al = W.al[u.p] > s.tick;
    if (u.w > 0) { u.w--; if (u.ps && u.k >= 0 && !(u.ch > s.tick)) scan(s, i, u, M.pos[u.k], u.w); if (!al || !u.ps) continue; } // en marche, ou en halte (l'alerte l'abrège)
    if (!al && !aloft(s, i, n)) { // la relève
      if (u.hi) { u.hi = 0; u.w = LADDER >> 1; continue; }
      if (u.k < 0) { u.out = s.tick + LADDER; continue; }
      const A = arcOf(M, u.k), G = P.ups.filter((q) => q.k === 'ronde' && A && A.ks.includes(q.a)).sort((a, b) => Math.hypot(a.x - n.gridX, a.y - n.gridY) - Math.hypot(b.x - n.gridX, b.y - n.gridY))[0];
      if (!G || G.a === u.k) { if (G) { u.bx = G.x; u.by = G.y; } u.out = s.tick + (G ? climbT(P, G.acc) : 20); } else if (toward(s, i, u, M, G.a)) moved++; else u.w = 6;
      continue;
    }
    if (u.k < 0) { if (P.kind !== 'camp' || al) face(s, i, ...(al && W.at && W.at[u.p] ? W.at[u.p] : [n.gridX + Math.cos(s.tick / 70 + i) * 9, n.gridY + Math.sin(s.tick / 70 + i) * 9])); continue; } // tour de guet : le regard fait le tour de l'horizon
    if (al) { // au créneau qui fait face au danger
      const g = W.at && W.at[u.p], A = arcOf(M, u.k); if (!g || !A) continue;
      if (u.gx !== g[0] || u.gy !== g[1]) { u.gx = g[0]; u.gy = g[1]; let bd = 1e9; for (const k of A.ks) { const o = M.pos[k], d = Math.hypot(o.x - g[0], o.y - g[1]) + (upAt(s, o.cx, o.cy, i) >= 0 ? 3 : 0); if (d < bd) { bd = d; u.g = k; } } }
      if (u.hi) { u.hi = 0; u.w = LADDER >> 1; } else if (u.g !== u.k && toward(s, i, u, M, u.g, 1)) moved++; else { u.w = 0; face(s, i, g[0], g[1]); }
      continue;
    }
    moved += patrol(s, i, u, P);
  }
  return moved;
}
