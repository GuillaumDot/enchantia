// www/src/inn_night.js — La nuit à l'auberge sous les yeux du héros (pur, 0 DOM/Three/aléa) : le client d'inn_stay.js marche jusqu'à la porte,
// entre, passe la soirée en salle, monte se coucher dans le lit loué, se réveille au bruit comme tout le monde, ressort à l'aube et regagne
// sa charrette, son cheval ou son chemin. Crochet npc_routine.lodge, avant tout le reste : ni l'emploi du temps ni ses buts ne s'en mêlent.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { roomAt, roomById } from './interiors.js';
import { SETTLEMENTS } from './settlement.js';
import { stepNpcRoutines } from './npc_routine.js';
import { stepPath, occupied } from './npc_path.js';
import { setDoor } from './doors.js';
import { realX, levelOf } from './fold.js';
import { reactOf } from './npc_react.js';
import { roomEnter, roomStay, roomLeave, roomWalkUse } from './room_walk.js';
import { waypoint } from './mind_go.js';
import { slowOf } from './stance.js';
import { phaseOf, checkIn, checkOut, backTo, rentedBed } from './inn_stay.js';

const FL = MATH_CAPS.FLAGS, N = {}, PACE = 12, TRIES = 14, WAIT = 60, SLIP = 400; // pas par case ; chemins refaits avant de renoncer ; pas d'attente devant une entrée bouchée, puis devant un lit qu'il n'atteint pas
const cheb = (n, q) => Math.max(Math.abs(n.gridX - q[0]), Math.abs(n.gridY - q[1]));
const wake = (s, i, n) => { if (n.bitFlags & FL.ASLEEP) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); };

function walk(s, i, n, r, goal, p, rm) { // vers la case goal, d'étape en étape par les rues, par la porte du bourg si un rempart barre la route ; false : il n'y arrive pas
  if (r.via && cheb(n, r.via) <= 2) { r.via = null; r.hw = null; } const q = r.via || goal, far = cheb(n, q) > 10, key = q[0] * 4096 + q[1];
  if (far && (!r.hw || r.hwk !== key || (n.gridX === r.hw[0] && n.gridY === r.hw[1]))) { r.hw = waypoint(s, n, q[0], q[1]); r.hwk = key; }
  const t = far && r.hw ? r.hw : q, k = t[0] * 4096 + t[1];
  if (r.tx !== t[0] || r.ty !== t[1]) {
    if (r.lk !== k) { r.lk = k; r.lt = 0; } else if ((r.lt = (r.lt | 0) + 1) > TRIES) return false;
    else if (r.lt === 3 && !r.via) { const T = SETTLEMENTS[rm.town], d = (g) => cheb(n, [g.x, g.y]) + cheb({ gridX: g.x, gridY: g.y }, goal), g = ((T && T.gates) || []).slice().sort((a, b) => d(a) - d(b))[0]; if (g) { r.via = [Math.round(g.x), Math.round(g.y)]; return true; } }
    r.tx = t[0]; r.ty = t[1]; r.path = null; r.stuck = 0;
  }
  if ((s.tick + i * 5) % Math.round(PACE * slowOf(n)) === 0) stepPath(s, i, getNpc(s, i, N), r, p); return true;
}

function squeeze(s, i, r, rm) { // un soir de foule, quelqu'un reste planté dans l'entrée : au bout d'un moment, il se faufile derrière lui
  if ((r.dw = (r.dw | 0) + 1) < WAIT) return false; const d = (c) => cheb({ gridX: c[0], gridY: c[1] }, rm.in), c = roomAt.level(rm, 0).free.filter((q) => d(q) < 4 && d(q) > 0 && !occupied(s, roomAt.x(rm, q[0], 0), q[1], i)).sort((a, b) => d(a) - d(b))[0]; if (!c) return false;
  setDoor(s, rm.id, true, rm.in[0], rm.in[1]); setNpc(s, i, { gridX: roomAt.x(rm, c[0], 0), gridY: c[1] }); r.in = 2; r.rw = null; r.dw = 0; return true;
}

// Un pas du client i, près du héros p. true : il est en main, la routine n'y touche pas.
export function innNight(s, i, n, r, p) {
  const e = s.ext[i], G = e.lg, rm = roomById(G[0]); if (!rm || !rm.in || e.ko > s.tick) return false;
  const o = reactOf(s, i), ph = phaseOf(s, i, G), here = roomAt(n.gridX, n.gridY), at = here === rm; if (o && /^(engage|hail|fray)$/.test(o.act)) { r.act = 'busy'; return true; }
  if (!at && ((G[6] & 2 && ph !== 'out') || (o && o.act !== 'shelter'))) { if (G[6] & 2) checkOut(s, i); return false; } // emmené ailleurs, ou une affaire qui presse
  r.seen = s.tick; r.dv = 0; r.face = 0; r.wit = -1; if (r.halt && stepNpcRoutines.halt && stepNpcRoutines.halt(s, i, n, r, o)) return true;
  if (here && r.in !== 2) { r.in = 2; r.sv = null; r.path = null; } else if (!here && r.in) { r.in = 0; r.rw = null; }
  if (ph === 'out' || (here && !at)) { // l'aube ; ou il sort d'abord d'où il est
    wake(s, i, n); r.act = 'wake'; if (here) { roomLeave.out(s, i, n, r, here.out); return true; }
    const q = backTo(s, i); if (cheb(n, q) <= 1 || !walk(s, i, n, r, q, p, rm)) checkOut(s, i); return true;
  }
  if (!at) {
    wake(s, i, n); r.act = 'drink'; if (cheb(n, p) <= 1 && !(stepNpcRoutines.pass && stepNpcRoutines.pass(s, i)) && !(stepNpcRoutines.tire && stepNpcRoutines.tire(s, i, n, r))) return true; // le héros est là : on s'arrête un instant pour lui parler
    if (cheb(n, rm.out) > 1) { if (!walk(s, i, n, r, rm.out, p, rm)) checkOut(s, i); return true; }
    if (!roomEnter.visit(s, i, n, r, rm, ph === 'bed' ? 'sleep' : 'drink') && !squeeze(s, i, r, rm)) return true;
  }
  if (checkIn(s, i, rm)) { const h = roomAt(p.gridX, p.gridY); if (h === rm) s.events.push({ t: 'hall', idx: i, k: 'lodge', say: 1, rid: rm.id, tick: s.tick }); } if (!at) return true;
  const act = (ph === 'bed' || r.full) && !o ? 'sleep' : 'drink', w = r.rw; r.act = act; if (w && (w.out || w.rid !== rm.id || (w.look ? !(r.wk > s.tick) : act === 'sleep' && !w.go && rentedBed.free(s, i, rm, n)))) r.rw = null; // descendu voir ce bruit, il remonte ; son lit s'est libéré, il y va
  roomEnter.visit(s, i, n, r, rm, act); if (act === 'drink' && !o && r.rw.to[0] === rm.in[0] && r.rw.to[1] === rm.in[1]) { r.full = 1; r.rw = null; return true; } // salle comble : plutôt que de barrer l'entrée, il monte se coucher
  r.bw = act === 'sleep' && !(r.wk > s.tick) && rentedBed.free(s, i, rm, getNpc(s, i, N)) ? (r.bw | 0) + 1 : 0; if (r.bw > SLIP) { setNpc(s, i, { gridX: roomAt.x(rm, realX(G[4]), levelOf(G[4]) | 0), gridY: G[5] }); r.rw = null; r.bw = 0; } // le héros ou l'aubergiste lui barre le passage : il l'enjambe
  const z = act === 'sleep' && !(r.wk > s.tick) && !roomWalkUse.moving(r), f = getNpc(s, i, N).bitFlags;
  if (!!(f & FL.ASLEEP) !== z) setNpc(s, i, { bitFlags: z ? f | FL.ASLEEP : f & ~FL.ASLEEP }); if (!z) roomStay(s, i, getNpc(s, i, N), r, act); return true;
}
// À poser une fois (chores.installChores).
export function installInns(s) { stepNpcRoutines.lodge = innNight; return s; }
