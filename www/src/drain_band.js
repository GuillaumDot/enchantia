// www/src/drain_band.js — La bande de brigands qui se terre sous un bourg (pur : 0 DOM/Three ; aléa = graine). L'égout est aussi la cachette des
// brigands, quand ils en ont une raison : la nuit qui suit un coup (attelage dépouillé, hameau rançonné : r.a, causes.js), la bande dont le camp est à
// portée d'un bourg, d'une cité ou d'un village descend par ses bouches et se tient tout au fond, loin des échelles, le temps que la route l'oublie ;
// celle qui se terre pour de bon (état « hide » : chassée par la troupe du roi, ou plus rien à prendre) y reste tant que cela dure. Ce sont les brigands
// du monde, pas des êtres de plus : leur camp est vide pendant ce temps, et le registre des causes ne dit toujours que le camp (personne ne sait où
// ils sont). On les trouve en descendant ; la ronde du soir (genre 2) peut tomber dessus : la bande file alors dans la nuit et ne revient pas de sitôt.
// La crue les chasse comme les autres. Une bande payée pour tenir une route (power_band.js) reste sur sa route.
// Le trajet du camp à la bouche se fait à pied, hors de vue (mind_go.farStep) ; un lac ou une falaise peut l'arrêter : passé le temps du trajet, celui
// qui n'est pas arrivé est posé à la bouche (ou à son camp, au retour), sans témoin. transientOf(s).bnd : être -> minute d'arrivée, relu de ext.dn.
//   stepBand(s) : toutes les dix minutes (chores)      netOf(s, g, r) -> le réseau où se terrer, ou null
// État : ext.dn genre 8 (drain_crew.js), tenu de dix minutes en dix minutes ; r.dh = jour jusqu'où la bande débusquée ne redescend pas.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { levelOf } from './fold.js';
import { surfX, underX } from './under.js';
import { groupsOf, note } from './causes.js';
import { DK, drainPlan } from './drain_plan.js';
import { LAYER, drainUnit, drainOf } from './drain_map.js';
import { under, wayIn } from './drain_walk.js';
import { crewOf, stepDrains } from './drain_crew.js';
import { stepOutlawsMinute } from './outlaws.js';
import { transientOf } from './climate.js';
import { GO, freeNear, inBubble } from './mind_go.js';
import { inView } from './cause_acts.js';

// far : cases du camp au bord du bourg ; heat : jours après un coup ; night : heures où l'on descend ; hold : minutes tenues d'un pas à l'autre ;
// seen : minute où passe la ronde ; see : une fois sur combien elle les voit ; away : jours sans redescendre une fois débusquée ; camp : cases autour du camp où l'on est rentré
export const DBAND = Object.freeze({ kind: 8, far: 60, heat: 1, night: Object.freeze([23, 4.5]), hold: 40, seen: 1237, see: 4, away: 6, camp: 12 });
const FL = MATH_CAPS.FLAGS, N = {}, K = drainPlan.K, OUT = FL.PRISON | FL.COMBAT | FL.FLEE | FL.DEAD | FL.GHOST | FL.CARCASS;
const cheb = (x, y, a, b) => Math.max(Math.abs(x - a), Math.abs(y - b)), now = (s) => s.day * 1440 + s.minute, wet = (s, id) => !!(stepDrains.wet && stepDrains.wet(s, id));

export function netOf(s, g, r) { // le réseau le plus proche du camp, hors du bourg qu'elle rançonne, et pas sous la crue
  let b = null, bd = DBAND.far + 1; const x = surfX(g.x);
  for (const q of drainUnit.reg(s).L) { const T = q.T, d = cheb(T.x, T.y, x, g.y) - (T.r | 0); if (d < bd && !(r && r.t && r.t[0] === 't' && r.t[1] === q.id) && !wet(s, q.id)) { bd = d; b = q; } }
  const U = b && drainUnit(s, b.id); return U && stepDrains.near(s, U, { gridX: x, gridY: g.y }) < 1e9 ? U : null;
}
function spot(s, U) { // la case libre la plus proche du fond : le réduit le plus loin des échelles, puis les quais autour
  const D = drainUnit.reg(s), beds = new Set(U.plan.nooks.map(([x, y]) => K(x, y))), T = new Set(), xy = (q) => [(q | 0) >> 16, (q << 16) >> 16];
  for (const j of crewOf(s)) { const G = s.ext[j] && s.ext[j].dn; if (G && G.length > 4) T.add(G[3] * 65536 + G[4]); }
  if (!U.bdn) {
    const F = U.mouths.map((m) => drainOf.foot(m)); let bd = -1;
    for (const [q, k] of U.plan.at) { if (k !== DK.nook || beds.has(q)) continue; const [x, y] = xy(q); let d = 1e9; for (const f of F) d = Math.min(d, cheb(x, y, surfX(f[0]), f[1])); if (d > bd) { bd = d; U.bdn = [x, y]; } }
    if (!U.bdn) U.bdn = U.plan.hall;
  }
  let b = null, bc = 1e9;
  for (const [q, k] of U.plan.at) {
    if ((k !== DK.nook && k !== DK.walk) || beds.has(q) || D.solid.has(q)) continue; const [x, y] = xy(q), X = underX(x, LAYER), c = cheb(x, y, U.bdn[0], U.bdn[1]) * 2 + (k === DK.walk ? 3 : 0);
    if (c < bc && !T.has(X * 65536 + y)) { bc = c; b = [X, y]; }
  }
  return b;
}

const sent = (s) => { const T = transientOf(s); if (!T.bnd) { T.bnd = new Map(); for (const i of crewOf(s)) { const G = s.ext[i] && s.ext[i].dn; if (G && G[0] === DBAND.kind) T.bnd.set(i, 0); } } return T.bnd; };
const homeOf = (e) => { const c = e.den || e.hearth; return c && !under(c[0]) ? c : null; }, hid = (s, n) => !inBubble(s, n) && !inView(s, n.gridX, n.gridY), up = (n) => n.gridX >= -1024 && levelOf(n.gridX) === null && !(n.bitFlags & OUT);
const put = (s, i, x, y) => { const c = freeNear(s, x, y, 2) || [x, y]; setNpc(s, i, { gridX: c[0], gridY: c[1] }); }, trip = (x, y, a, b) => Math.ceil(Math.hypot(a - x, b - y) / GO.spd);
function strays(s, M) { // parti d'ici et plus mené par personne (arrêté en route) : il rentre au camp, sans qu'on le voie
  for (const i of [...M.keys()]) {
    const e = s.ext[i], n = getNpc(s, i, N), h = e && homeOf(e); if (!e || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.PRISON || e.follow || e.grp === undefined || !h) { M.delete(i); continue; }
    if (e.dn || !up(n)) continue; if (cheb(n.gridX, n.gridY, h[0], h[1]) <= DBAND.camp) { M.delete(i); continue; }
    if (hid(s, n) && !inView(s, h[0], h[1])) { put(s, i, h[0], h[1]); M.delete(i); }
  }
}

export function stepBand(s) {
  if (s.minute % 10 !== 7 || !s.w || !s.w.cz) return 0; const R = s.w.cz.g, M = sent(s), t = now(s), h = s.minute / 60, night = h >= DBAND.night[0] || h < DBAND.night[1]; let k = 0;
  for (const g of groupsOf(s).G.values()) {
    const r = R[g.id]; if (!r || r.k !== 'band') continue; if (r.dh <= s.day) delete r.dh;
    const low = g.ids.filter((i) => { const G = s.ext[i].dn; return G && G[0] === DBAND.kind; }), id = low.length ? s.ext[low[0]].dn[1] : -1;
    let want = !r.dh && (r.st === 'hide' || (!!r.a && s.day - r.a[0] <= DBAND.heat)) && !stepBand.held(s, g.id);
    if (low.length) {
      if (want && s.minute === DBAND.seen && stepBand.seen(s, g.id, id)) { r.dh = s.day + DBAND.away; want = false; note(s, 'flush', g.id, { town: id }); }
      const stay = want && !wet(s, id);
      for (const i of low) {
        const e = s.ext[i], G = e.dn, n = getNpc(s, i, N), c = homeOf(e);
        if (stay) G[2] = t + DBAND.hold; else if (G[2] > t) { G[2] = t; if (c && cheb(c[0], c[1], G[5], G[6]) > 20) { G[5] = c[0]; G[6] = c[1]; } M.set(i, t + trip(surfX(G[3]), G[4], G[5], G[6])); } // le camp a pu changer de place : c'est là qu'il rentre
        if (!up(n) || t < (M.get(i) || 0) || !hid(s, n)) continue; const q = stay ? wayIn(s, [G[3], G[4]], n.gridX, n.gridY) : { x: G[5], y: G[6] }; // il devrait être arrivé
        if (q && cheb(n.gridX, n.gridY, q.x, q.y) > 2 && !inView(s, q.x, q.y)) put(s, i, q.x, q.y);
      }
      if (!stay) continue;
    }
    if (!want || !night || g.near) continue; const U = low.length ? drainUnit(s, id) : netOf(s, g, r); if (!U || wet(s, U.id)) continue; let m = 0;
    for (const i of g.ids) {
      const e = s.ext[i]; if (e.dn || e.follow || e.tamed || e.cart !== undefined || e.jl || e.ugq || e.ko > s.tick) continue; const n = getNpc(s, i, N), c = up(n) ? spot(s, U) : null, hm = homeOf(e); if (!c) continue;
      if (n.bitFlags & FL.ASLEEP) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); stepDrains.send(s, i, getNpc(s, i, N), DBAND.kind, U.id, t + DBAND.hold, c); m++;
      if (hm && cheb(n.gridX, n.gridY, hm[0], hm[1]) > DBAND.camp) { e.dn[5] = hm[0]; e.dn[6] = hm[1]; } if (!M.has(i)) { const q = wayIn(s, c, n.gridX, n.gridY); M.set(i, t + (q ? trip(n.gridX, n.gridY, q.x, q.y) : 0)); }
    }
    if (m && !low.length) note(s, 'lair', g.id, { town: U.id }); k += m;
  }
  strays(s, M); return k;
}
stepBand.seen = (s, gid, id) => [...crewOf(s)].some((j) => { const G = s.ext[j] && s.ext[j].dn; return !!G && G[0] === 2 && G[1] === id; }) && !((hash2D(gid, id * 977 + s.day, s.seed ^ 0xb8d) >>> 0) % DBAND.see); // la ronde est en bas ce soir, et regarde au bon endroit
stepBand.held = (s, gid) => { const D = stepOutlawsMinute.deal && stepOutlawsMinute.deal(s, gid); return !!D && D[1] === 1; }; // payée pour tenir une route
