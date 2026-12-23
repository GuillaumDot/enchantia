// www/src/way_mind.js — L'habitant qui bat son propre sentier (pur, 0 DOM/Three/aléa). Qui traverse chaque jour l'herbe et les ronces pour aller à
// son ouvrage finit par s'y faire un chemin : un but du cerveau commun (mind_goals : chooseGoal.more) et un verbe (mind_verbs : runStep.more),
// avec le geste même du héros (ways.workWay : tant de minutes par pas, à pied d'œuvre). Il s'arrête le soir, reprend un autre jour.
// Un seul sentier ouvert à la fois par bourg, chacun y pense à son tour. Transitoire : s.wt.wayEye (qui a déjà regardé aujourd'hui).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { runStep } from './mind_verbs.js';
import { chooseGoal } from './mind_goals.js';
import { mindLine } from './mind.js';
import { waysOf, wayById, frontOf, workWay, openWay, quoteWay } from './ways.js';
import { planRoute } from './way_route.js';

const FL = MATH_CAPS.FLAGS, N = {};
// turn : jours entre deux regards d'un même habitant ; own : sentiers d'habitants sur l'île ; min, max : pas à battre ; far : cases du logis
// à l'ouvrage ; sc : note du but (manger 80-95, se soigner 60-100, corvée d'eau 56-80) ; shift : pas battus d'une traite
export const WMIND = Object.freeze({ turn: 9, own: 14, min: 4, max: 60, far: 48, sc: 47, shift: 24, day: [7, 18] });
const FREE = /^(work|wander|social)$/, SAY = 'Je me fais un sentier jusqu\'à mon ouvrage : assez de ronces dans les jambes.';
const mine = (s) => waysOf(s).filter((q) => q.o >= 0 && !q.me && q.t === undefined);

function wants(s, i, act) { // un sentier à finir, sinon un à ouvrir
  const h = s.minute / 60, e = s.ext[i]; if (!FREE.test(act) || h < WMIND.day[0] || h > WMIND.day[1] || !e) return null;
  const L = mine(s), q = L.find((o) => o.o === i && o.d === undefined);
  if (q) return { k: 'trail', sc: WMIND.sc, S: [{ k: 'lay', id: q.i, n: WMIND.shift }], o: { min: WMIND.shift * 4 } };
  if (!e.home || !e.work || (hash2D(i, 0x7a1, s.seed) >>> 0) % WMIND.turn !== s.day % WMIND.turn || L.length >= WMIND.own) return null;
  const W = transientOf(s), D = W.wayEye && W.wayEye.d === s.day ? W.wayEye : (W.wayEye = { d: s.day, s: new Set(), n: 0 }); if (D.s.has(i) || D.n >= 6) return null; D.s.add(i);
  const n = getNpc(s, i, N); if (n.bitFlags & (FL.HOSTILE | FL.BEAST | FL.PLAYER) || n.fatigue > 150 || Math.max(Math.abs(e.home[0] - e.work[0]), Math.abs(e.home[1] - e.work[1])) > WMIND.far) return null;
  if (L.some((o) => o.d === undefined && (s.ext[o.o] || {}).town === e.town)) return null; D.n++;
  const r = planRoute(s, 'trail', e.home, e.work), t = r && planRoute.trim(s, r), g = t && t.pts.length > 1 ? quoteWay(s, t) : null; if (!g || !g.ok || g.todo < WMIND.min || g.todo > WMIND.max) return null;
  return { k: 'trail', sc: WMIND.sc, S: [{ k: 'lay', t, n: WMIND.shift }], o: { min: WMIND.shift * 4 } };
}

function lay(s, i, m, st, now, n, e, near) { // battre le sentier, pas après pas
  const R = runStep; if (st.id === undefined) { const o = openWay(s, i, st.t); if (!o.ok) return -1; st.id = o.q.i; delete st.t; }
  const q = wayById(s, st.id); if (!q || q.d !== undefined || (st.n | 0) <= 0) return 1;
  const F = frontOf(s, q, 0); if (!F) return 1; const g = R.reach(s, i, m, F.x, F.y, 1); if (g <= 0) { m.lt = 0; return g; }
  if (near && now % 3 === 0) R.gesture(s, i, 'job', 'job', F.k % 5 === 4 ? 'dig' : 'hoe', F.x, F.y); // le même geste que le héros (way_life.startLay.clip)
  const r = workWay(s, i, q.i, 0, m.lt ? Math.min(3, now - m.lt) : 1); m.lt = now; st.n -= r.n || 0;
  if (r.done) return 1; return r.ok || r.far ? 0 : r.need === 'rest' ? 1 : -1; // à bout : il reprendra un autre jour
}
function line(s, i, m) { return m.k === 'trail' ? SAY : line.prev ? line.prev(s, i, m) : ''; }

export function installWayMind(s) { // une fois (sim_core.installSim), après le cerveau
  if (!chooseGoal.more.includes(wants)) chooseGoal.more.push(wants);
  runStep.more.lay = lay; if (mindLine.more !== line && line.prev === undefined) { line.prev = mindLine.more; mindLine.more = line; }
  return s;
}
installWayMind.wants = wants;
