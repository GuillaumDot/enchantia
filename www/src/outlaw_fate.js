// www/src/outlaw_fate.js — D'où viennent les brigands, et où ils s'en vont (pur, 0 DOM/Three ; aléa = graine). Personne ne devient
// brigand par hasard : la disette d'un bourg (want, economy.js) jette sur les routes ses adultes sans le sou et sans attache ; une bande
// qui a de quoi nourrir une bouche de plus les recrute, et quand la faim dure assez, ils fondent leur propre bande au bord de la route
// la plus proche. Une bande affamée perd ses hommes : ils rejoignent le repaire retranché s'il a de quoi les nourrir, sinon ils rentrent
// chez eux ou mendient (cause_acts.toCivil). La pègre d'une ville grossit quand la ville a faim, et se dissout quand elle mange à sa faim.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { registry, note } from './causes.js';
import { roadNear, settled, TOWNS } from './habitat.js';
import { townOf } from './economy.js';
import { placeModule } from './building.js';
import { toOutlaw, toCivil, relocate, inView, bring } from './cause_acts.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const RANKS = Object.freeze({ band: 7, hold: 14, gang: 6, ruin: 3, found: 5, far: 160, gap: 10 }); // tailles maximales ; disette qui jette sur les routes, qui fonde une bande ; portée ; jours entre deux fondations

// Adultes sans le sou ni attache du bourg id, hors de la vue du héros : ceux que la disette met sur les routes.
export function destitute(s, id, max = 3, rich = 2) {
  const out = [];
  for (let i = 0; i < s.npcCount && out.length < max; i++) {
    const e = s.ext[i]; if (!e || e.town !== id || e.site !== undefined || e.grp !== undefined || e.follow || e.job === 'merchant' || (e.cls | 0) === 0) continue;
    const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.CIVIL | FL.MARRIED | FL.PLAYER | FL.EMPLOYEE)) !== (FL.ALIVE | FL.CIVIL) || (n.ageLife & 7) < 3 || n.copper > rich || inView(s, n.gridX, n.gridY)) continue;
    out.push(i);
  }
  return out;
}

// Recrues et départs d'une bande (ou du repaire, ou de la pègre) g, une fois par jour.
export function recruit(s, I, R, g, r) {
  const hold = [...I.G.values()].find((q) => R[q.id] && R[q.id].k === 'hold'), HR = hold && R[hold.id];
  if (r.k === 'band' && (r.h | 0) >= 3) { // la faim dure : un homme s'en va
    const i = [...g.ids].reverse().find((j) => j !== g.lead || g.n === 1); if (i === undefined) return;
    if (HR && HR.f >= hold.n * 3 && hold.n < RANKS.hold && relocate(s, [i], hold.x, hold.y, true)) { Object.assign(s.ext[i], { grp: hold.id, lead: hold.lead, work: [hold.x, hold.y] }); note(s, 'join', g.id, { to: hold.id }); }
    else { const T = toCivil(s, i, g.x, g.y); note(s, 'quit', g.id, { town: T }); }
    return;
  }
  if (r.k === 'gang') {
    const t = townOf(s, r.t[1]); if (!t) return;
    if (r.st === 'idle' && s.day - r.d >= 10) { for (const i of g.ids) delete s.ext[i].grp; return; } // la ville mange à sa faim : la pègre se défait
    if (t.want >= 2 && g.n < RANKS.gang) { const i = destitute(s, r.t[1], 1)[0]; if (i !== undefined) { Object.assign(s.ext[i], { grp: g.id, lead: g.lead }); note(s, 'join', g.id, { town: r.t[1] }); } }
    return;
  }
  if (g.n >= RANKS[r.k] || (r.f < g.n * 6 && (r.c | 0) < 30)) return; // pas de quoi nourrir une bouche de plus
  for (const T of TOWNS) {
    const t = townOf(s, T.id); if (!t || t.want < RANKS.ruin || Math.hypot(T.x - g.x, T.y - g.y) > RANKS.far) continue;
    const i = destitute(s, T.id, 1)[0]; if (i === undefined) continue;
    toOutlaw(s, i, g.id, [g.x, g.y], r.w); s.ext[i].lead = g.lead; if (r.c >= 5) r.c -= 5;
    note(s, 'join', g.id, { town: T.id, why: 'ruin' }); return;
  }
}

function campSpot(s, T) { // un coin à l'écart du bourg, à portée de route, dégagé
  for (let a = 0; a < 8; a++) for (const d of [34, 44, 54]) {
    const x = Math.round(T.x + Math.cos(a * Math.PI / 4) * (T.r + d)), y = Math.round(T.y + Math.sin(a * Math.PI / 4) * (T.r + d)), w = roadNear(x, y);
    if (w.d < 5 || w.d > 18 || settled(x, y, 10) || inView(s, x, y)) continue;
    const at = bring.free(s, x, y); if (at) return { x: at[0], y: at[1], w };
  }
  return null;
}

// Une disette qui dure (want >= 5) fait naître une bande : des gens du bourg qui n'ont plus rien prennent la route. Une fois par bourg
// et par dix jours au plus. Retourne le nombre de bandes fondées.
export function foundBand(s, I, R) {
  const C = registry(s), fd = C.fd || (C.fd = {}); let k = 0;
  for (const T of TOWNS) {
    const t = townOf(s, T.id); if (!t || t.want < RANKS.found || (fd[T.id] !== undefined && s.day - fd[T.id] < RANKS.gap)) continue;
    const who = destitute(s, T.id, 4); if (who.length < 3) continue;
    const at = campSpot(s, T); if (!at) continue;
    const id = C.n++; R[id] = { k: 'band', st: 'ambush', d: s.day, o: ['hunger', T.id], t: ['r', at.w.r], w: [at.w.x, at.w.y], f: 3, c: 0, p: [at.x, at.y] };
    for (const i of who) toOutlaw(s, i, id, [at.x, at.y], R[id].w);
    for (const i of who.slice(1)) s.ext[i].lead = who[0];
    placeModule(s, who[0], 'campfire', at.x, at.y, { free: true });
    fd[T.id] = s.day; note(s, 'found', id, { town: T.id, x: at.x, y: at.y }); k++;
  }
  return k;
}
