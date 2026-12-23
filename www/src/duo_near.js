// www/src/duo_near.js — La bonne distance à deux, sur les corps (rendu ; règles dans duo.js). Aucune case ne change : seul le corps fait un
// pas, par u.spot, avec de vraies foulées (loco.js).
//  - celui qui vient chez l'autre pour affaire (npcActivity : with, verb) s'arrête à portée de main, se tourne vers lui, et ses gestes
//    sont ceux d'un client (montrer, tâter sa bourse, réfléchir), pas ceux de son métier ; l'autre lui répond ;
//  - en dialogue, l'habitant vient à 1,2-1,4 m du héros (qui ne bouge pas) ; une recrue se tourne et le regarde comme les autres ;
//  - à la fin, chacun prend congé selon ce que l'habitant pense du héros (stepNear.bye, appelé par body_fx.js).
// stepNear.pin(m, n, x, z) : la place d'un corps, tenue même quand sa case avance d'un pas ; stepNear.back(m, n) : la rendre.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { holdLook } from './body_focus.js';
import { opinionOf, toneOf } from './npc_bonds.js'; import { toneFor } from './repute.js';
import { DUO, duoStep, waitBeat } from './duo.js'; import { across } from './stall_keep.js';

const CM = MATH_CAPS.CELL_M, FL = MATH_CAPS.FLAGS, N = {}, LATE = [], S = { tk: null, go: null }, R0 = 0.28;
const LOW = /^(sit_|chair_|sleep|lie_|kneel|crouch|beg|mourn|pray|rest|mend)/, CALM = /^(idle|idle_breath|talk)?$/;
const rigOf = (m) => (m && m.parent !== null && m.visible && !m.userData.beast && m.userData.rig && m.userData.rig.flow ? m.userData.rig : null);
const low = (u) => LOW.test(u.act || '') || !!u.offU || u.lift > 0.05; // assis, à genoux, couché : il ne vient pas, on vient à lui
const held = (u) => !!(u.seat || u.tote || u.hold || u.agS || u.fight || u.clgS);

// Où est le corps sur sa route : sans l'écart au décor ni aux autres corps, que loco.js repose par-dessus.
function here(m, o) { const v = m.userData.mv || {}; o[0] = m.position.x - (v.cx || 0) - (v.qx || 0) - (v.lx || 0); o[1] = m.position.z - (v.cz || 0) - (v.qz || 0) - (v.lz || 0); return o; }
function clear(s, x, z) { if (!s.blocked) return true; for (let k = 0; k < 4; k++) if (s.blocked(Math.round((x + (k & 1 ? R0 : -R0)) / CM), Math.round((z + (k & 2 ? R0 : -R0)) / CM))) return false; return true; }
// De (x0, z0) vers (x1, z1) : aussi loin que la place est libre. Rend [x, z].
function toward(s, x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.2) || 1; let x = x0, z = z0, ok = false;
  for (let k = 1; k <= n; k++) { const a = x0 + (x1 - x0) * (k / n), b = z0 + (z1 - z0) * (k / n); if (clear(s, a, b)) { x = a; z = b; ok = true; } else if (ok || (k / n) * d > 0.5) break; } // collé à un étal, il peut en partir ; jamais à travers
  return [x, z];
}

function pin(m, n, x, z) {
  const u = m.userData, q = u.duoP || (u.duoP = { x: 0, z: 0 }), cx = n.gridX * CM, cz = n.gridY * CM;
  if (u.spot !== q) { q.was = u.spot && u.spot.tx === cx && u.spot.tz === cz ? u.spot : null; q.tx = undefined; u.spot = q; } else if (q.cx !== cx || q.cz !== cz) { q.tx = undefined; q.was = null; } // sa case avance : le corps finit ce qu'il fait
  q.cx = cx; q.cz = cz; q.x = x; q.z = z; u.stT = 0; u.lnP = null; if (u.off && u.off.talk) u.off = null;
}
function back(m, n) { // il reprend sa route, retourne à son ouvrage, ou reste où il est
  const u = m.userData, q = u.duoP; if (!q || u.spot !== q) return;
  if (q.was) { u.spot = q.was; q.was = null; } else if (Math.hypot(n.gridX * CM - q.x, n.gridY * CM - q.z) > 1.9) u.spot = null;
}
function face(m, o, sec = 0.5, pri = 2) { // le corps et les yeux vers l'autre (une recrue aussi : npc_life ne la tourne pas)
  const u = m.userData, a = Math.atan2(o.position.x - m.position.x, o.position.z - m.position.z);
  holdLook(m, { m: o, sec, pri }); if (low(u) || u.seat) return; u.faceT = a; if (u.mv && u.spd < 0.25) u.mv.yaw = a;
}
function play(m, c, o) { const R = c && rigOf(m); return R && R.has(c) ? R.play(m, c, undefined, o) : null; }

// Le client chez l'autre : à portée de main, un geste de temps en temps, une réponse.
function waits(ctx, s, near, dt) {
  for (const it of near) {
    const a = it.a, m = it.mesh, u = m.userData;
    if (!a || !(a.with >= 0) || !a.verb || !a.arrived || a.inside || it.d2 > 400 || u.duo || u.tkT > 0 || s.combat || held(u) || low(u) || !rigOf(m)) { if (u.wtS && !u.duo) u.wtS = null; continue; }
    const o = ctx.entityMeshes.get(a.with + 1), ou = o && o.userData; if (!rigOf(o) || ou.hide) { u.wtS = null; continue; }
    let w = u.wtS; if (!w || w.j !== a.with || w.v !== a.verb) w = u.wtS = { j: a.with, v: a.verb, t: 1 + (it.i % 5) * 0.3, k: 0, ok: 0, x: 0, z: 0, ox: 0, oz: 0 };
    here(o, A2); if (!w.ok || Math.hypot(A2[0] - w.ox, A2[1] - w.oz) > 0.4) { here(m, A1); w.ox = A2[0]; w.oz = A2[1]; w.ok = 2;
      const X = across(s, it.i, a.with); if (X) { const c = across.pins(X, 1)[0]; w.x = c[0]; w.z = c[1]; w.ok = 1; } // devant le comptoir
      const P = X ? null : duoStep.place(A1[0], A1[1], A2[0], A2[1], DUO.wait, 1, 3); if (P) { const q = toward(s, A1[0], A1[1], P[0], P[1]); w.x = q[0]; w.z = q[1]; w.ok = 1; } }
    if (w.ok === 1) pin(m, getNpc(s, it.i, N), w.x, w.z); else if (Math.hypot(m.position.x - o.position.x, m.position.z - o.position.z) > 3) continue; // celui qu'il vient voir est assis plus loin : ni gestes ni regard tenu
    face(m, o); if (/^(heal|learn)$/.test(a.verb) && !ou.duo && !low(ou) && !held(ou) && !(ou.tkT > 0) && o !== ctx.entityMeshes.get(s.playerIdx + 1)) { ou.act = 'idle'; face(o, m); } // le soigneur, le maître : tout à lui
    if ((w.t -= dt) > 0 || u.spd > 0.2 || u.rig.busy > 0 || u.talkT > 0) continue;
    const b = waitBeat(a.verb, it.i, w.k++); w.t = DUO.beat[0] + ((it.i * 7 + w.k * 5) % 10) / 10 * DUO.beat[1]; if (!b) continue;
    play(m, b[0]); if (b[1] && LATE.length < 8) LATE.push({ t: 0.7, m: o, o: m, c: b[1] });
  }
}
const A1 = [0, 0], A2 = [0, 0];

function answer(q) { // celui chez qui l'on est : il lève les yeux ; s'il n'a rien en main, il répond du geste
  const u = q.m.userData; if (!rigOf(q.m) || u.duo || held(u) || u.tkT > 0) return;
  if (!q.bye && !CALM.test(u.act || '')) { holdLook(q.m, { m: q.o, sec: 1.6, pri: 1 }); u.nodK = 1; return; }
  holdLook(q.m, { m: q.o, sec: 1.8, pri: 1, face: !low(u) }); if (u.rig.busy > 0 || u.spd > 0.3 || low(u)) u.nodK = 1; else play(q.m, q.c);
}

const leave = (m) => { const u = m.userData, q = u.duoP; if (q && u.spot === q && !u.duo) { u.spot = q.was || null; q.was = null; } }; // fini de parler : il rend sa place
// En dialogue : il fait le pas (jamais le héros), et le garde.
function talk(ctx, s, dt) {
  const B = ctx.talkBody, on = B && B.idx >= 0 && B.nm && B.pm && !s.combat; if (S.tk && (!on || S.tk.i !== B.idx)) { if (S.go) leave(S.go.m); S.go = { m: S.tk.m, t: 1.4 }; S.tk = null; }
  if (S.go) { if (on && B.nm === S.go.m) S.go = null; else if ((S.go.t -= dt) <= 0 || s.combat) { leave(S.go.m); S.go = null; } } // l'adieu d'abord (bye)
  if (!on) return;
  const m = B.nm, pm = B.pm, u = m.userData; if (!rigOf(m)) return;
  if (!S.tk) S.tk = { i: B.idx, m, ok: 0, x: 0, z: 0, hx: 0, hz: 0 };
  const T = S.tk, n = getNpc(s, B.idx, N); if (u.duo) { T.ok = 0; return; }
  if (!u.faction) face(m, pm, 0.4, 2);
  if (pm.userData.seat && !pm.userData.sitS) return; // le héros en selle, sur un siège de charrette : on lui parle d'où l'on est, pas dans l'encolure
  if ((held(u) && !u.tote) || low(u) || n.bitFlags & (FL.COMBAT | FL.ASLEEP)) return; // chargé, il vient aussi
  here(pm, A2); if (!T.ok || Math.hypot(A2[0] - T.hx, A2[1] - T.hz) > 0.4) {
    here(m, A1); T.hx = A2[0]; T.hz = A2[1]; T.ok = 2; const X = across(s, B.idx, s.playerIdx), d = Math.hypot(A1[0] - A2[0], A1[1] - A2[1]); if (X) { const c = across.pins(X, 0.9)[0]; T.x = c[0]; T.z = c[1]; T.ok = 1; pin(m, n, T.x, T.z); return; } if (d > 4.3) return; // derrière son comptoir, il y reste, en face du héros ; hélé de loin : on se parle d'où l'on est
    const g = DUO.talk[0] + ((B.idx * 37) % 100) / 100 * (DUO.talk[1] - DUO.talk[0]), P = d >= 0.95 && d <= DUO.talk[1] + 0.08 ? [A1[0], A1[1]] : duoStep.place(A1[0], A1[1], A2[0], A2[1], g, 1, 3.2);
    const q = P && toward(s, A1[0], A1[1], P[0], P[1]); if (q && Math.hypot(q[0] - A2[0], q[1] - A2[1]) < DUO.talk[1] + 0.35) { T.x = q[0]; T.z = q[1]; T.ok = 1; } // un mur l'en empêche : il reste où il est
  }
  if (T.ok === 1) pin(m, n, T.x, T.z);
}

// Chaque image (duo_fx.stepDuo).
export function stepNear(ctx, s, dt) {
  for (let k = LATE.length - 1; k >= 0; k--) { const q = LATE[k]; if ((q.t -= dt) > 0) continue; LATE.splice(k, 1); if (!s.combat) (q.fn || answer)(q, s); }
  talk(ctx, s, dt); if (ctx.npcLife && ctx.npcLife.near) waits(ctx, s, ctx.npcLife.near, dt);
}
Object.assign(stepNear, { pin, back, face, play, here, clear, toward, low, held, rigOf });

// Le dialogue se ferme (body_fx.quit) : l'adieu part un instant plus tard, sauf combat, mort, départ au loin ou scène à deux en cours.
stepNear.bye = (i, nm, pm) => { if (nm && pm && LATE.length < 8) LATE.push({ t: 0.25, i, m: nm, o: pm, fn: bye }); };
function bye(q, s) {
  const u = q.m.userData, pu = q.o.userData, n = getNpc(s, q.i, N); if (!rigOf(q.m) || !rigOf(q.o) || u.duo || pu.duo || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.HOSTILE | FL.COMBAT | FL.ASLEEP)) return;
  if (Math.hypot(q.m.position.x - q.o.position.x, q.m.position.z - q.o.position.z) > 5) return;
  const P = s._tc && s._tc.get(q.i), c = waitBeat.bye(toneFor(s, q.i, toneOf(opinionOf(s, q.i))), hash2D(q.i, s.day, s.minute) >>> 0, !!(P && P.go > s.tick)); // il coupe et s'en va (talk_clock.js)
  if (c[0]) { holdLook(q.m, { m: q.o, sec: 1.5, pri: 2 }); if (low(u) || held(u) || (u.spd > 0.3 && !/^wave/.test(c[0]))) u.nodK = 1; else { play(q.m, c[0]); u.fgT = 6; } }
  if (c[1] && LATE.length < 8) LATE.push({ t: 0.45, m: q.o, o: q.m, c: c[1], bye: 1 });
}
