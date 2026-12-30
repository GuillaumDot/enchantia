// www/src/unstick.js — Le filet : personne ne reste coincé (pur, headless, 0 aléa). Les êtres se débrouillent d'abord seuls (bar_act.js) ; ici, on
// regarde qui veut avancer et n'avance plus, et on le dégage par paliers : un autre chemin (8 s), les gens autour lui font place ou il passe de
// profil (12 s), il change d'idée (16 s). Un corps pris dans le décor en sort à la case libre la plus proche. Le héros a le même filet, bien plus
// vif : enfermé (pas plus de quelques cases autour de lui), les gens s'écartent, l'objet qui l'enferme cède, il passe par-dessus ; en dernier
// recours, la dernière place sûre. Pousser contre un mur n'est pas être coincé : rien ne se passe.
// Chaque dégagement laisse une ligne au journal (stepUnstick.log : lieu, cause, palier), pour corriger la cause ; tools/stuck.mjs le lit.
// Événement unstick { idx, how: way | squeeze | idea | wall | yield | push | hop | safe, cause, x, y, fx, fy }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { transientOf } from './climate.js';
import { occupantAt } from './collide.js';
import { canYield, makeWay } from './crowd.js';
import { canRest, shift, objAt } from './movables.js';
import { roomAt } from './interiors.js';
import { barAt } from './bar.js';

const FL = MATH_CAPS.FLAGS, N = {}, D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]], cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
export const UNSTICK = Object.freeze({ way: 80, squeeze: 120, idea: 160, small: 26, hero: [6, 14, 22, 40], safe: 50, log: 60 }); // pas de 100 ms ; small : cases atteignables en dessous desquelles on est enfermé ; hero : ses paliers
const NO = FL.PLAYER | FL.COMBAT | FL.PRISON | FL.DEAD | FL.CARCASS | FL.ASLEEP | FL.GHOST;
const st = (s) => { const T = transientOf(s); return T.uns || (T.uns = { at: new Map(), log: [], h: { x: 0, y: 0, t: 0, tk: 0, lv: 0, safe: [] } }); };
function note(s, i, how, cause, x, y, fx = x, fy = y) {
  const L = st(s).log; L.push({ i, how, cause, x: fx, y: fy, day: s.day, min: s.minute }); if (L.length > UNSTICK.log) L.shift();
  s.events.push({ t: 'unstick', idx: i, how, cause, x, y, fx, fy, tick: s.tick });
}
const nameOf = (b) => (!b ? 'rien' : b.k === 'obj' ? b.o.k : b.k);

// Cases qu'on atteint à pied depuis (x, y), lim au plus ; busy : les gens comptent comme des murs. Rend l'ensemble (clés x * 4096 + y).
export function reachOf(s, x, y, lim, busy = -1) {
  const seen = new Set([x * 4096 + y]), q = [x, y];
  for (let h = 0; h < q.length && seen.size < lim; h += 2) for (const [dx, dy] of D8) {
    const a = q[h] + dx, b = q[h + 1] + dy, k = a * 4096 + b; if (seen.has(k) || s.blocked(a, b) || (dx && dy && (s.blocked(q[h] + dx, q[h + 1]) || s.blocked(q[h], q[h + 1] + dy))) || (busy >= 0 && barAt(s, a, b, busy))) continue;
    seen.add(k); q.push(a, b);
  }
  return seen;
}
// La case libre la plus proche hors de l'enclos `in`, à r cases au plus ; dans le sens (dx, dy) d'abord.
function outOf(s, i, x, y, inside, r, dx = 0, dy = 0) {
  let best = null, bd = 1e9;
  for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
    if (inside.has((x + a) * 4096 + y + b) || (!!roomAt(x + a, y + b) !== !!roomAt(x, y)) || barAt(s, x + a, y + b, i)) continue;
    const d = Math.hypot(a, b) - (a * dx + b * dy) * 0.4; if (d < bd && reachOf(s, x + a, y + b, UNSTICK.small).size >= UNSTICK.small) { bd = d; best = [x + a, y + b]; }
  }
  return best;
}
// Pris dans un mur, un objet, un arbre tombé là : la case libre la plus proche. Pas ceux que la grimpe, le vol, une pièce ou un attelage portent.
function inWall(s, i, n) {
  const x = n.gridX, y = n.gridY, e = s.ext[i] || {}; if (!s.blocked(x, y) || (s.ford && s.ford(x, y, i)) || roomAt(x, y) || (s.up && (s.up.on[i] || (s.up.vt && s.up.vt[i] > s.tick))) || (s.wd && s.wd.up && s.wd.up[i] !== undefined) || e.cart !== undefined || e.afloat || e.ride || e.on || e.lift || (s.cellAt(x, y) & 15) === 4) return false;
  let c = null, bd = 1e9; for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const d = Math.hypot(a, b); if (d && d < bd && !s.blocked(x + a, y + b) && occupantAt(s, x + a, y + b, i) < 0) { bd = d; c = [x + a, y + b]; } } if (!c) return false;
  note(s, i, 'wall', nameOf(barAt(s, x, y, i, true)), c[0], c[1], x, y); setNpc(s, i, { gridX: c[0], gridY: c[1] }); return true;
}

// Un pas de simulation : un dixième des êtres de la bulle est regardé.
export function stepUnstick(s) {
  const H = st(s), rt = s.rt; if (!rt || s.combat || s.playerIdx < 0) return 0; let k = 0;
  for (let i = s.tick % 10; i < s.npcCount; i += 10) {
    const r = rt[i]; if (i === s.playerIdx || !r) continue;
    if (s.tick - r.seen > 20 || r.in || r.act === 'busy') { H.at.delete(i); continue; }
    const n = getNpc(s, i, N), x = n.gridX, y = n.gridY; if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & NO) { H.at.delete(i); continue; }
    if (inWall(s, i, n)) { r.path = null; k++; continue; }
    const e = s.ext[i] || {}, still = (x === r.tx && y === r.ty) || (r.halt && r.halt.t > s.tick) || r.gvT > s.tick || e.on || e.cart !== undefined || e.follow || (s.up && s.up.on[i]) || (s.wd && s.wd.up && s.wd.up[i] !== undefined); let u = H.at.get(i);
    if (still || !u || u.x !== x || u.y !== y) { if (!still) H.at.set(i, { x, y, t: s.tick, lv: 0, own: 0 }); else if (!u || u.x !== x || u.y !== y || ++u.own > 2) H.at.delete(i); continue; } u.own = 0; // trois secondes de suite chez lui : il est arrivé ; un but remis et ôté sans cesse n'est pas un repos
    const d = s.tick - u.t; if (d < UNSTICK.way) continue;
    const P = r.path, nx = P && r.pi < P.length ? P[r.pi] : x + Math.sign(r.tx - x), ny = P && r.pi < P.length ? P[r.pi + 1] : y + Math.sign(r.ty - y);
    if (u.lv < 1) { u.lv = 1; u.why = nameOf(barAt(s, nx, ny, i)); r.path = null; r.bg = undefined; r.no = nx * 4096 + ny; continue; }
    if (d >= UNSTICK.squeeze && u.lv < 2) { u.lv = 2; if (squeeze(s, i, x, y, nx, ny)) { note(s, i, 'squeeze', u.why, getNpc(s, i, N).gridX, N.gridY, x, y); r.path = null; k++; } continue; }
    if (d >= UNSTICK.idea) { note(s, i, 'idea', u.why, x, y); r.bg = r.tx * 4096 + r.ty; r.bu = s.tick + 600; r.bh = 2; r.tx = x; r.ty = y; r.path = null; r.stuck = 0; H.at.delete(i); k++; } // il fait autre chose, là où il est
  }
  return k;
}
function squeeze(s, i, x, y, nx, ny) {
  const o = occupantAt(s, nx, ny, i); if (o < 0 || o === s.playerIdx) return false;
  if (canYield(s, o, i, true) && makeWay(s, i, nx, ny, true)) return true;
  const to = makeWay.beyond(s, i, x, y, nx, ny, 9); if (to) setNpc(s, i, { gridX: to[0], gridY: to[1] }); return !!to;
}

// Le héros veut aller vers (dx, dy) et son pas est refusé (input_move). true : il vient d'être dégagé, le pas suivant passera.
stepUnstick.hero = (s, dx, dy) => {
  const H = st(s).h, i = s.playerIdx, n = getNpc(s, i, N), x = n.gridX, y = n.gridY; if (s.combat || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.PRISON) return false;
  if (inWall(s, i, n)) return true;
  if (H.x !== x || H.y !== y || s.tick - H.tk > 15) { H.x = x; H.y = y; H.t = s.tick; H.lv = 0; H.in = null; } H.tk = s.tick;
  const d = s.tick - H.t, T = UNSTICK.hero; if (d < T[0]) return false;
  if (!H.in) H.in = { alive: reachOf(s, x, y, UNSTICK.small, i), dead: reachOf(s, x, y, UNSTICK.small) }; const { alive, dead } = H.in; if (alive.size >= UNSTICK.small) return false; // il a de la place : il pousse un mur, c'est tout
  if (H.lv < 1) { H.lv = 1; if (dead.size > alive.size) for (const [a, b] of [[dx, dy], ...D8]) { const o = occupantAt(s, x + a, y + b, i); if (o >= 0 && canYield(s, o, i, true) && makeWay(s, i, x + a, y + b, true)) { note(s, i, 'yield', 'being', x + a, y + b, x, y); H.t = s.tick; H.lv = 0; H.in = null; return true; } } } // pris dans la foule : on lui fait place
  if (dead.size >= UNSTICK.small || (roomAt(x, y) && dead.size > 5)) return false; // seuls des gens le serrent, ou il est chez quelqu'un, la porte est là
  if (d >= T[1] && H.lv < 2) { H.lv = 2; for (const [a, b] of [[dx, dy], ...D8.slice(0, 4)]) { const o = objAt(s, x + a, y + b); if (o && o.away && !canRest(s, o, x + a * 2, y + b * 2, [i])) { shift(s, o, x + a * 2, y + b * 2, i); note(s, i, 'push', o.k, x + a, y + b, x, y); return true; } } } // l'objet qui le tient enfermé cède, même trop lourd
  if (d >= T[2] && H.lv < 3) { H.lv = 3; const c = outOf(s, i, x, y, dead, 3, dx, dy); if (c) { const b = nameOf(barAt(s, x + dx, y + dy, i)); setNpc(s, i, { gridX: c[0], gridY: c[1] }); note(s, i, 'hop', b, c[0], c[1], x, y); return true; } }
  if (d >= T[3]) { const q = H.safe.pop(); if (q && !barAt(s, q[0], q[1], i)) { setNpc(s, i, { gridX: q[0], gridY: q[1] }); note(s, i, 'safe', nameOf(barAt(s, x + dx, y + dy, i)), q[0], q[1], x, y); return true; } }
  return false;
};
// Le héros vient de faire un pas : une place sûre de temps en temps (assez d'espace autour, dehors).
stepUnstick.pass = (s, x, y) => { const H = st(s).h, l = H.safe[H.safe.length - 1]; if ((l && (s.tick - l[2] < UNSTICK.safe || cheb(l[0], l[1], x, y) < 6)) || roomAt(x, y) || x < -1024 || s.blocked(x, y) || reachOf(s, x, y, 60).size < 60) return; H.safe.push([x, y, s.tick]); if (H.safe.length > 6) H.safe.shift(); };
stepUnstick.log = (s) => st(s).log;
