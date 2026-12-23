// www/src/greet_fx.js — Les saluts entre habitants à l'écran (règles dans greet_peer.js). Quatre fois par seconde, on cherche deux êtres
// proches du héros qui se croisent à 2-5 m : la distance d'abord, le lien ensuite, et une seule fois par paire et par demi-journée. Deux
// saluts à la fois au plus. L'un lève la main, l'autre répond 0,3 à 0,6 s après ; la tête seule se tourne, le corps garde sa marche.
// Le rendu ne fait que lire le monde : rien ici n'écrit dans la simulation.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { greetFor } from './gesture.js';
import { halfDay } from './greet_peer.js';
import { fitGesture, holdsOf } from './hands_free.js';
import { holdLook } from './body_focus.js';

const FL = MATH_CAPS.FLAGS, N = {}, HOLD = { nolo: true }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const PEERS = { near: 2, far: 5, sight: 20, max: 2, hold: 2.2, rest: 12 }; // m, m, m du héros, saluts à la fois, durée d'un salut (s), repos d'un être entre deux saluts (s)

function ready(s, it, t) { // rien ne l'occupe : ni parole, ni geste, ni combat, ni sommeil, ni frayeur
  const m = it.mesh, u = m.userData, R = u.rig; if (u.beast || !R || !R.flow || !m.visible || u.hide || u.fight || u.duo || u.agS || it.d2 > PEERS.sight * PEERS.sight) return false;
  if (u.talkT > 0 || u.tkT > 0 || u.ntc || R.busy > 0.3 || (u.grP || 0) > t || (u.fcs && u.fcs.pri >= 2 && u.fcs.t < u.fcs.sec) || /^(fear|engage|mourn|alert|play)$/.test(u.mood || '')) return false;
  const f = getNpc(s, it.i, N).bitFlags; return !!(f & FL.ALIVE) && !(f & (FL.ASLEEP | FL.COMBAT | FL.HOSTILE)) && holdsOf(u.act) !== 'still';
}
// Un signe de m : la tête vers l'autre, la main libre. Rend le geste joué, ou null.
export function signTo(m, o, g) {
  const u = m.userData, R = u.rig, f = g ? fitGesture(g, holdsOf.now(u), true, fitGesture.held(u)) : null;
  holdLook(m, { m: o, sec: PEERS.hold, pri: 1 });
  if (!f || !R.has(f.g)) return null;
  const e = R.play(m, f.g, undefined, HOLD); if (e) e.keep = 1; return f.g;
}
// Il détourne la tête d'un point (x, z) : les yeux de l'autre côté, un temps.
export function lookAway(m, x, z, sec) {
  const a = Math.atan2(x - m.position.x, z - m.position.z), side = wrap(a - m.rotation.y) >= 0 ? -1 : 1, w = m.rotation.y + side * 0.95;
  return holdLook(m, { x: m.position.x + Math.sin(w) * 4, z: m.position.z + Math.cos(w) * 4, h: 1.3, sec, pri: 1 });
}

export function stepPeers(s, L, A, dt) {
  const P = A.pg || (A.pg = { half: -1, done: new Set(), q: [], on: [], slot: -1 });
  for (let k = P.q.length - 1; k >= 0; k--) { const r = P.q[k]; if ((r.t -= dt) > 0) continue; P.q.splice(k, 1); if (r.m.visible && !r.m.userData.fight && !(r.m.userData.talkT > 0)) signTo(r.m, r.o, r.g); } // la réponse
  const slot = Math.floor(A.t * 4); if (slot === P.slot) return; P.slot = slot;
  const hd = halfDay(s), W = L.near, t = A.t; if (hd !== P.half) { P.half = hd; P.done.clear(); }
  for (let k = P.on.length - 1; k >= 0; k--) if (P.on[k] <= t) P.on.splice(k, 1);
  for (let i = 0; i < W.length && P.on.length < PEERS.max; i++) {
    const a = W[i]; if (a.mesh.userData.beast) continue;
    for (let j = i + 1; j < W.length; j++) {
      const b = W[j], p = a.mesh.position, q = b.mesh.position, dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz; if (d2 < PEERS.near * PEERS.near || d2 > PEERS.far * PEERS.far || b.mesh.userData.beast) continue;
      const ua = a.mesh.userData, ub = b.mesh.userData, wa = ua.spd > 0.3, wb = ub.spd > 0.3; if (!wa && !wb) continue; // l'un des deux au moins passe
      const ra = a.mesh.rotation.y, rb = b.mesh.rotation.y, dir = Math.atan2(dx, dz); if ((wa && wb && Math.cos(ra - rb) > 0.5) || Math.cos(dir - ra) < -0.2 || Math.cos(dir - rb) > 0.2) continue; // ils vont du même pas, ou l'un tourne le dos à l'autre
      const key = Math.min(a.i, b.i) * 8192 + Math.max(a.i, b.i); if (P.done.has(key) || !ready(s, a, t)) continue; if (!ready(s, b, t)) continue;
      P.done.add(key); // une fois par paire et par demi-journée, salut ou pas : le lien n'est lu qu'ici
      const g = greetFor.peer ? greetFor.peer(s, a.i, b.i, { walkA: wa, walkB: wb }) : null; if (!g) continue;
      const M = g.by === a.i ? a.mesh : b.mesh, O = M === a.mesh ? b.mesh : a.mesh; P.on.push(t + PEERS.hold); M.userData.grP = O.userData.grP = t + PEERS.rest;
      if (g.cold) { holdLook(g.cold === 'stare' ? M : O, { m: g.cold === 'stare' ? O : M, sec: PEERS.hold, pri: 1 }); lookAway(g.cold === 'stare' ? O : M, (g.cold === 'stare' ? M : O).position.x, (g.cold === 'stare' ? M : O).position.z, PEERS.hold); } // rivaux : l'un fixe, l'autre se détourne
      else { signTo(M, O, g.g); P.q.push({ m: O, o: M, g: g.r, t: g.lag }); }
      break;
    }
  }
}
