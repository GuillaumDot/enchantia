// www/src/bar_act.js — Les êtres devant un obstacle (pur, headless, 0 aléa). npc_path appelle stepPath.bar quand son petit chemin n'arrive pas
// au but : au lieu de renoncer en silence, il regarde (bar.js), choisit (bar_mind.js) et agit : le tour, par-dessus, pousser (haul.js),
// débiter l'arbre à la hache, demander un coup de main à un voisin qui accepte ou non, patienter, renoncer et le dire à ceux qui arrivent.
// Un travail en cours passe par le crochet de la routine (stepNpcRoutines.drive) : où se tenir, quoi regarder, quel geste (verb).
// Événement bar { how: round | over | clear | cut | ask | aid | no | wait | quit | lurk | warn | open, idx, to, k, x, y, why, coin }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { transientOf } from './climate.js';
import { stepPath } from './npc_path.js';
import { stepNpcRoutines } from './npc_routine.js';
import { reactOf } from './npc_react.js';
import { haulOf } from './haul.js';
import { objById, MOVE } from './movables.js';
import { makeWay, canYield } from './crowd.js';
import { occupantAt } from './collide.js';
import { vaultOn } from './vault.js';
import { favor } from './mind_will.js';
import { BAR, wayThrough } from './bar.js';
import { meansOf, priceOf, decide, askAid } from './bar_mind.js';
import { giveWay } from './cart_turn.js';
import { logAt, logCells, clearLog } from './road_log.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const OFF = FL.COMBAT | FL.PRISON | FL.FLEE | FL.DEAD | FL.CARCASS | FL.ASLEEP;
// gap : pas entre deux jugements (tout le bourg) ; keep : combien de temps un jugement tient ; wait : une attente ; know : ce qu'on a vu se raconte encore ; warn : à combien de cases ; hand : au plus pour venir aider
export const BAR_ACT = Object.freeze({ gap: 2, keep: 600, wait: 90, know: 6000, warn: 4, hand: 400, lurk: 2400 });
const st = (s) => { const T = transientOf(s); return T.bar || (T.bar = { jobs: new Map(), know: new Map(), told: new Set(), nay: new Map(), next: 0 }); };
const tell = (s, how, i, b, more) => { s.events.push(Object.assign({ t: 'bar', how, idx: i, to: -1, k: b ? (b.o ? b.o.k : b.k) : '', x: b ? b.x : 0, y: b ? b.y : 0, tick: s.tick }, more)); };
const poke = (s, i) => { const r = s.rt && s.rt[i]; if (r) { r.act = ''; r.path = null; r.bg = undefined; r.stuck = 0; } };
const rushOf = (s, i, r, m) => { const ov = reactOf(s, i); return ov ? 1 : r.dv ? 0.6 : r.act === 'work' || r.act === 'patrol' ? 0.4 : m.k === 'loyal' ? 0.4 : 0.2; };

// j veut-il bien aider a ? start : il s'y met (faux : il ne peut pas, rien n'est dit ni payé). Demandé une fois par jour ; il répond à voix haute, la pièce promise change de main, le service se retient (mind_will.favor).
export function askFor(s, a, j, b, rush = 0, start = null) {
  const H = st(s), q = a * 4096 + j; if (H.nay.get(q) === s.day) return false;
  const v = askAid(s, a, j, rush); if (v.ok && start && !start()) { H.nay.set(q, s.day); return false; } tell(s, v.ok ? 'aid' : 'no', j, b, { to: a, why: v.why, coin: v.coin | 0 });
  if (!v.ok) { H.nay.set(q, s.day); return false; }
  if (v.coin) { const x = getNpc(s, a, N).copper; setNpc(s, a, { copper: x - v.coin }); setNpc(s, j, { copper: getNpc(s, j, N).copper + v.coin }); } else favor(s, a, j, 4);
  return true;
}

// La case libre au contact de l'arbre couché g, du côté de (x, y), la plus proche.
function sideOf(s, g, x, y, i) {
  let best = null, bd = 1e9; for (const [cx, cy] of logCells(g)) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const ax = cx + dx, ay = cy + dy, d = cheb(ax, ay, x, y) + (dx && dy ? 0.5 : 0); if (d < bd && !s.blocked(ax, ay) && occupantAt(s, ax, ay, i) < 0) { bd = d; best = [ax, ay, cx, cy]; }
  }
  return best;
}
function cutJob(s, i, g, to = -1) { const n = getNpc(s, i, N), c = sideOf(s, g, n.gridX, n.gridY, i); if (!c) return false; st(s).jobs.set(i, { k: 'cut', x: c[0], y: c[1], fx: c[2], fy: c[3], verb: 'chop', g, to, end: s.tick + BAR_ACT.hand * 2, t: s.tick }); poke(s, i); return true; }
function waitJob(s, i, b, t, k = 'wait', to = -1) { const n = getNpc(s, i, N); st(s).jobs.set(i, { k, x: n.gridX, y: n.gridY, fx: b ? b.x : n.gridX, fy: b ? b.y : n.gridY + 1, verb: k === 'wait' ? 'wait' : '', g: b && b.g, to, end: s.tick + t, t: s.tick }); poke(s, i); }

// j a dit oui à a : à l'arbre, il prend sa hache ; à l'objet, il se met contre lui et pousse avec a, là où l'objet va (join).
askFor.come = (s, j, b, a) => { if (b.k === 'log') return cutJob(s, j, b.g, a); const c = besideOf(s, b.o, j, a); if (!c) return false; st(s).jobs.set(j, { k: 'join', x: c[0], y: c[1], fx: b.o.x, fy: b.o.y, o: b.o.id, verb: '', to: a, end: s.tick + BAR_ACT.hand * 2, t: s.tick }); poke(s, j); return true; };
function besideOf(s, o, j, a) { // une case libre contre l'objet, pas celle de a, la plus proche de j
  const n = getNpc(s, j, N), x = n.gridX, y = n.gridY, m = getNpc(s, a, P); let best = null, bd = 1e9;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const cx = o.x + dx, cy = o.y + dy, d = cheb(cx, cy, x, y) + cheb(cx, cy, m.gridX, m.gridY) * 0.5; if ((dx || dy) && d < bd && !(cx === m.gridX && cy === m.gridY) && !s.blocked(cx, cy) && occupantAt(s, cx, cy, j) < 0) { bd = d; best = [cx, cy]; } }
  return best;
}

// Le petit chemin de i n'arrive pas à son but : que fait-il ? 0 rien de neuf (il va au bout de ce qu'il a) ; 1 un nouveau chemin ; 2 il s'occupe autrement.
export function faceBar(s, i, n, r, run) {
  const H = st(s), g = r.tx * 4096 + r.ty; if (r.bg === g && s.tick < r.bu) { if (r.bh !== 2) return 0; if (cheb(n.gridX, n.gridY, r.tx, r.ty) > 12 || s.tick < (r.bl || 0)) return halt(n, r); r.bl = s.tick + 30; } // tout près du but, il regarde de nouveau toutes les trois secondes : la voie s'est peut-être libérée
  if (s.tick < H.next) return 0; H.next = s.tick + BAR_ACT.gap;
  const x0 = n.gridX, y0 = n.gridY, m = meansOf(s, i), rush = rushOf(s, i, r, m), free = wayThrough(s, i, x0, y0, r.tx, r.ty, null, { busy: 1 }), goal = r.bw && r.bw.g === g ? r.bw : (r.bw = { g, n: 0 });
  const judged = (h, t = BAR_ACT.keep) => { r.bg = g; r.bu = s.tick + t; r.bh = h; return h; };
  if (!free.ok && (free.h <= 1 || s.blocked(r.tx, r.ty))) { if (!free.path.length) { judged(2, BAR_ACT.wait); return halt(n, r); } r.tx = free.x; r.ty = free.y; r.path = free.path; r.pk = r.tx * 4096 + r.ty; r.pi = 0; r.stuck = 0; return 1; } // le but même est pris ou fermé : au plus près, c'est y être
  if (free.h >= BAR.R / 2 && free.h < cheb(x0, y0, r.tx, r.ty) - 5 && free.n > 5) { r.path = free.path; r.pk = g; r.pi = 0; r.stuck = 0; return 1; } // un but au-delà de ce qu'il voit : il s'en approche, puis regarde de là
  const thru = free.ok && free.n < cheb(x0, y0, r.tx, r.ty) + 8 ? null : wayThrough(s, i, x0, y0, r.tx, r.ty, priceOf(s, i, m), { busy: 1 }), c = decide(s, i, free, thru, m, rush + goal.n * -0.15), b = c.bar;
  if (b && /^(log|cart|obj)$/.test(b.k)) H.know.set(i, { x: b.x, y: b.y, k: b.o ? b.o.k : b.k, t: s.tick + BAR_ACT.know });
  const go = (path) => { r.path = path; r.pk = g; r.pi = 0; r.stuck = 0; return 1; };
  if (c.how === 'round') { if (b && free.n > thru.n + 6) tell(s, 'round', i, b); return go(free.path); }
  const keep = b && /^(being|cart)$/.test(b.k) ? BAR_ACT.wait : BAR_ACT.keep; // quelqu'un barre le passage : il rejuge bientôt ; un mur : pas de sitôt
  if (c.how === 'quit') { tell(s, 'quit', i, b || { k: 'wall', x: free.x, y: free.y }, { why: b ? b.k : 'wall' }); if (free.h < cheb(x0, y0, r.tx, r.ty) && free.path.length) { judged(2, keep); r.tx = free.x; r.ty = free.y; r.path = free.path; r.pk = r.tx * 4096 + r.ty; r.pi = 0; return 1; } judged(2, keep); return halt(n, r); } // au plus près, puis il s'arrête là
  if (!b) { if (++goal.n > 2) { tell(s, 'quit', i, { k: 'wall', x: free.x, y: free.y }, { why: 'wall' }); judged(2); return halt(n, r); } waitJob(s, i, null, BAR_ACT.wait); return 2; }
  const near = cheb(x0, y0, b.x, b.y) <= 1, stop = () => { let k = 0; while (k < c.path.length && !(cheb(c.path[k], c.path[k + 1], b.x, b.y) <= 1)) k += 2; return c.path.slice(0, k + 2); }; // jusqu'au pied de l'obstacle
  if (c.how === 'over') { if (!near) return go(stop()); const e = c.path.length >> 1, q = Math.min(e - 1, 3) * 2; if (vaultOn(s, i, n, c.path[q] - x0, c.path[q + 1] - y0, run, 99)) { tell(s, 'over', i, b); r.path = null; return 2; } goal.n++; if (b.g && m.axe && cutJob(s, i, b.g)) { tell(s, 'cut', i, b); return 2; } }
  if (c.how === 'clear') { if (haulOf.take(s, i, b.o)) { tell(s, 'clear', i, b); return 2; } goal.n++; }
  if (c.how === 'cut') { if (cutJob(s, i, b.g)) { tell(s, 'cut', i, b); return 2; } goal.n++; }
  if (c.how === 'lurk') { if (goal.n++ < 1) { tell(s, 'lurk', i, b); waitJob(s, i, b, BAR_ACT.lurk, 'lurk'); return 2; } }
  if (c.how === 'help') { // il demande autour de lui ; celui qui accepte vient, lui reste là et pousse aussi s'il peut
    tell(s, 'ask', i, b, { to: c.who[0] });
    for (const j of c.who) { if (askFor(s, i, j, b, rush, () => (b.k === 'log' ? cutJob(s, j, b.g, i) : haulOf.take(s, j, b.o)))) { waitJob(s, i, b, BAR_ACT.hand, 'wait', j); return 2; } }
    goal.n++;
  }
  if (goal.n > 2 || s.tick - (goal.t || (goal.t = s.tick)) > BAR_ACT.wait * 4) { tell(s, 'quit', i, b, { why: b.k }); judged(2); return halt(n, r); }
  goal.n++; if (goal.n === 1) tell(s, 'wait', i, b); waitJob(s, i, b, BAR_ACT.wait); return 2; // il souffle, et regarde autrement
}
const halt = (n, r) => { r.tx = n.gridX; r.ty = n.gridY; r.path = null; r.stuck = 0; return 2; };

// Quelqu'un tient la case (x, y) du chemin de i et rien n'a bougé : le grand tour, sinon il se faufile, sinon il attend son tour. true : il a trouvé.
faceBar.jam = (s, i, n, r, x, y, nx, ny, run) => {
  const o = occupantAt(s, x, y, i), g = r.tx * 4096 + r.ty; r.jam = (r.jam | 0) + 1;
  const free = wayThrough(s, i, n.gridX, n.gridY, r.tx, r.ty, null, { busy: 1 });
  if (free.ok) { r.path = free.path; r.pk = g; r.pi = 0; r.stuck = 0; r.jam = 0; return true; }
  if (o >= 0 && o !== s.playerIdx && canYield(s, o, i, true) && makeWay(s, i, x, y, true)) { r.stuck = 0; r.path = null; return true; }
  const to = o >= 0 && !(s.combat) ? makeWay.beyond(s, i, n.gridX, n.gridY, x, y, 9, nx, ny) : null; if (to) { setNpc(s, i, { gridX: to[0], gridY: to[1] }); s.events.push({ t: 'nudge', idx: o, by: i, how: 'past', tick: s.tick }); r.path = null; r.stuck = 0; return true; } // un dormeur en travers, un poste : de profil, on passe
  if (r.jam > 2) { r.jam = 0; r.bg = g; r.bu = s.tick + BAR_ACT.wait; r.bh = 2; tell(s, 'quit', i, { k: 'being', x, y }, { why: 'being', to: o }); halt(n, r); return true; }
  tell(s, 'wait', i, { k: 'being', x, y }, { to: o }); waitJob(s, i, { x, y }, 50); return true;
};

// Le travail de i, lu par la routine à la place de son emploi du temps ; null : il n'en a pas.
export function barJob(s, i) {
  const j = s.wt && s.wt.bar && s.wt.bar.jobs.get(i); return j ? { act: 'work', tx: j.x, ty: j.y, fx: j.fx, fy: j.fy, verb: j.verb, with: j.to } : null;
}
function done(s, H, i, j) { H.jobs.delete(i); poke(s, i); if (j.k === 'cut' && j.to >= 0) { const w = H.jobs.get(j.to); if (w && w.to === i) { H.jobs.delete(j.to); poke(s, j.to); } } }

export function installBars(s) {
  stepPath.bar = faceBar; const D = stepNpcRoutines.drive;
  if (!D || !D.bar) { const f = (s2, i, n, r, act) => barJob(s2, i) || (D ? D(s2, i, n, r, act) : null); f.bar = 1; if (D) Object.assign(f, D); stepNpcRoutines.drive = f; }
  giveWay.log = logAt.cart; haulOf.asks = (s2, a, j, o) => askFor(s2, a, j, { k: 'obj', o, x: o.x, y: o.y });
  return s;
}
// Un pas : les travaux en cours, et ce qu'on se dit en se croisant (« Passe pas par là, c'est barré »).
export function stepBars(s, clk) {
  const H = st(s); if (s.combat) return 0;
  if (H.jobs.size) for (const [i, j] of [...H.jobs]) {
    const n = getNpc(s, i, N), r = s.rt && s.rt[i], at = n.gridX === j.x && n.gridY === j.y;
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & OFF || !r || s.tick - r.seen > 40 || reactOf(s, i)) { done(s, H, i, j); continue; }
    if (j.k === 'cut') {
      if (!s.w || !s.w.lg || !s.w.lg.includes(j.g)) { done(s, H, i, j); continue; } // un autre l'a fait
      if (at && s.tick % 10 === i % 10 && clearLog.work(s, j.g, meansOf(s, i).log ? 1.8 : 1, i)) { tell(s, 'open', i, { k: 'log', x: j.fx, y: j.fy }, { to: j.to }); if (j.to >= 0) favor(s, j.to, i, 6); done(s, H, i, j); continue; }
      if (at) j.end = Math.max(j.end, s.tick + 60);
    } else if (j.k === 'join') { const o = objById(s, j.o); if (!o || (o.rec && o.rec[4] & (MOVE.HELD | MOVE.GONE))) { done(s, H, i, j); continue; } if (o.x !== j.fx || o.y !== j.fy) { j.fx = o.x; j.fy = o.y; j.end = s.tick + BAR_ACT.hand; const c = besideOf(s, o, i, j.to); if (c && cheb(n.gridX, n.gridY, o.x, o.y) > 1) { j.x = c[0]; j.y = c[1]; } else { const q = getNpc(s, i, N); j.x = q.gridX; j.y = q.gridY; } poke(s, i); }
    } else if (j.g && !logAt(s, j.fx, j.fy)) { done(s, H, i, j); continue; } // la voie est libre
    if (s.tick > j.end) done(s, H, i, j);
  }
  if (s.tick % 10 === 0 && H.know.size) warn(s, H);
  if (clk && s.w && s.w.lg) send(s);
  if (clk === 2) { H.told.clear(); H.nay.clear(); }
  return H.jobs.size;
}
function warn(s, H) {
  const p = getNpc(s, s.playerIdx, P), px = p.gridX, py = p.gridY;
  for (const [i, q] of H.know) {
    const n = getNpc(s, i, N), r = s.rt && s.rt[i]; if (s.tick > q.t || !(n.bitFlags & FL.ALIVE) || !s.blocked(q.x, q.y)) { H.know.delete(i); continue; }
    if (n.bitFlags & (OFF | FL.BEAST | FL.HOSTILE) || !r || s.tick - r.seen > 20 || r.in || H.jobs.has(i)) continue; const x = n.gridX, y = n.gridY, d = cheb(x, y, q.x, q.y); if (d < 3 || d > BAR.R) continue;
    const say = (j) => { H.told.add(i * 4096 + j); tell(s, 'warn', i, q, { to: j }); };
    if (cheb(x, y, px, py) <= BAR_ACT.warn && !H.told.has(i * 4096 + s.playerIdx) && cheb(px, py, q.x, q.y) > 6) { say(s.playerIdx); continue; }
    for (let j = 0; j < s.npcCount; j++) { // ceux qui y vont : leur chemin passe devant l'obstacle
      const o = s.rt && s.rt[j]; if (j === i || !o || !o.path || H.know.has(j) || s.tick - o.seen > 20 || H.told.has(i * 4096 + j)) continue;
      const m = getNpc(s, j, P); if (cheb(m.gridX, m.gridY, x, y) > BAR_ACT.warn || m.bitFlags & (OFF | FL.BEAST | FL.HOSTILE)) continue;
      let hit = false; for (let k = o.pi; k < o.path.length && !hit; k += 2) hit = cheb(o.path[k], o.path[k + 1], q.x, q.y) <= 2; if (!hit) continue;
      say(j); H.know.set(j, { ...q }); break;
    }
  }
}
// Sous les yeux du héros, le bourg envoie quelqu'un : un habitant libre qui a une hache et qui a vu, ou entendu, qu'un arbre barre la route.
function send(s) {
  if (s.minute % 5) return; const H = st(s);
  for (const g of s.w.lg) {
    let best = -1, bd = 25; for (const j of H.jobs.values()) if (j.k === 'cut' && j.g === g) bd = -1; if (bd < 0) continue;
    for (let i = 0; i < s.npcCount; i++) {
      const r = s.rt && s.rt[i]; if (!r || i === s.playerIdx || s.tick - r.seen > 20 || r.in || H.jobs.has(i) || !(H.know.has(i) || r.act === 'work' || r.act === 'patrol')) continue;
      const n = getNpc(s, i, N), d = cheb(n.gridX, n.gridY, g[0], g[1]); if (d >= bd || n.bitFlags & (OFF | FL.BEAST | FL.HOSTILE) || reactOf(s, i)) continue;
      const m = meansOf(s, i); if (m.axe && m.hands && !m.frail && !m.lord) { bd = d; best = i; }
    }
    if (best >= 0 && cutJob(s, best, g)) tell(s, 'cut', best, { k: 'log', x: g[0], y: g[1] });
  }
}
