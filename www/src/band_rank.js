// www/src/band_rank.js — Brigand est un métier : une bande a un chef, un lieutenant, ses hommes et ses recrues (pur, 0 DOM/Three ; aléa :
// hachage). Le chef prend la plus grosse part du butin, le lieutenant le seconde et lui succède s'il tombe ; une recrue l'est sept jours.
// Une bande veut survivre (outlaws.js : garde-manger, rapines, désertions) et s'étendre : riche, nourrie et nombreuse, elle essaime — le
// lieutenant part fonder la sienne sur une autre route avec une partie des hommes. Un lieutenant ambitieux, quand la bande a faim ou que le
// chef garde tout, le défie : le plus fort commande, le vaincu meurt ou s'en va. Tout se fait hors de la vue du héros ; chaque fait est
// noté au registre des causes (heir, coup, split) et peut devenir une nouvelle. La fiche de la bande garde r.lt (lieutenant), r.ch (chef).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { registry, note, setState } from './causes.js';
import { roadNear, settled, TOWNS } from './habitat.js';
import { slay, toCivil, relocate, inView, bring } from './cause_acts.js';
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';
import { placeModule } from './building.js';

const FL = MATH_CAPS.FLAGS, N = {}, ARMED = { band: 1, hold: 1, gang: 1 };
export const BAND = Object.freeze({ recruit: 7, coupGap: 5, ambit: Object.freeze(['proud', 'hot', 'sly', 'bold', 'greedy']), cruel: Object.freeze(['hot', 'grim', 'proud']),
  split: 6, food: 4, purse: 40, max: 9, chief: 2, lt: 1, apart: 40 });
const roll = (s, a, b, k) => (hash2D(a, s.day * 13 + b, s.seed ^ 0xb4d) >>> 0) % k;
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(s.dv.getUint8(i * 64 + 32) & FL.ALIVE);
const temper = (s, i) => traitsOf(s, i).temper.k;
const might = (s, i) => { const n = getNpc(s, i, N); return n.level * 10 + n.hp / 4 + (n.injuryFlags ? -15 : 0); };

// Rang de l'être i dans sa bande : 0 chef, 1 lieutenant, 2 homme, 3 recrue ; -1 s'il n'est pas d'une bande (meute, harde, bourg…).
export function rankOf(s, i) {
  const e = s.ext[i], r = e && e.grp !== undefined && s.w && s.w.cz && s.w.cz.g[e.grp]; if (!r || !ARMED[r.k]) return -1;
  if (!(e.lead >= 0)) return 0;
  if (r.lt === i) return 1;
  return e.bj !== undefined && s.day - e.bj < BAND.recruit ? 3 : 2;
}
const RANK_FR = [['chef', 'cheffe'], ['lieutenant', 'lieutenante'], ['homme de la bande', 'femme de la bande'], ['recrue', 'recrue']];
export const rankName = (s, i) => { const k = rankOf(s, i); return k < 0 ? '' : RANK_FR[k][personOf(s, i).sex === 1 ? 1 : 0]; };

// Le chef de la bande gid, son lieutenant, ses membres vivants (index), lus dans les fiches (sans le cache horaire des groupes).
export function bandOf(s, gid) {
  const ids = []; let chief = -1;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.grp !== gid || !alive(s, i) || e.tamed || e.follow) continue; ids.push(i); if (!(e.lead >= 0)) chief = i; }
  const r = s.w && s.w.cz && s.w.cz.g[gid]; return { ids, chief: chief >= 0 ? chief : ids[0] ?? -1, lt: r && alive(s, r.lt) && ids.includes(r.lt) ? r.lt : -1 };
}
function crown(s, ids, L) { for (const i of ids) if (s.ext[i]) s.ext[i].lead = i === L ? -1 : L; } // tous suivent le nouveau chef
function pickLt(s, ids, chief) { let b = -1, bv = -1; for (const i of ids) { const e = s.ext[i]; if (i === chief || (getNpc(s, i, N).ageLife & 7) < 3 || (e.bj !== undefined && s.day - e.bj < BAND.recruit)) continue; const v = might(s, i); if (v > bv) { bv = v; b = i; } } return b; } // jamais une recrue

function coup(s, g, r, B) { // le lieutenant défie le chef : le plus fort commande ; le vaincu meurt (vainqueur cruel) ou part
  const a = B.lt, c = B.chief, va = might(s, a) + roll(s, g.id, 7, 30), vc = might(s, c) + roll(s, g.id, 8, 30) + 10; // le chef a l'avantage d'être chef
  const [win, lose] = va > vc ? [a, c] : [c, a];
  crown(s, B.ids, win); r.ch = win; r.lt = -1;
  if (BAND.cruel.includes(temper(s, win))) slay(s, lose, 'coup', g.id, false); else if (r.k === 'gang') { delete s.ext[lose].grp; delete s.ext[lose].lead; s.ext[lose].ob = g.id; note(s, 'quit', g.id, { town: r.t[1], why: 'coup' }); } // un voleur du bourg garde son toit et son métier (guild.js)
  else { const T = toCivil(s, lose, g.x, g.y); if (s.ext[lose]) s.ext[lose].ob = g.id; note(s, 'quit', g.id, { town: T, why: 'coup' }); }
  note(s, 'coup', g.id, { by: a, on: c, won: win === a ? 1 : 0 });
}

function campFor(s, g, R) { // une autre route, loin des camps existants, hors de vue, à l'écart des bourgs
  const camps = Object.values(R).filter((q) => ARMED[q.k] && q.p).map((q) => q.p);
  for (let t = 0; t < 40; t++) {
    const T = TOWNS[(hash2D(g.id, t, s.seed ^ 0x5911) >>> 0) % TOWNS.length], a = ((hash2D(t, g.id, s.seed) >>> 0) % 628) / 100, d = T.r + 34 + (t % 3) * 10;
    const x = Math.round(T.x + Math.cos(a) * d), y = Math.round(T.y + Math.sin(a) * d), w = roadNear(x, y);
    if (w.d < 5 || w.d > 18 || settled(x, y, 10) || inView(s, x, y) || camps.some((p) => Math.hypot(p[0] - x, p[1] - y) < BAND.apart)) continue;
    const at = bring.free(s, x, y); if (at) return { x: at[0], y: at[1], w };
  }
  return null;
}

function split(s, g, r, B, R) { // essaimer : le lieutenant et une partie des hommes fondent une bande sur une autre route
  const at = campFor(s, g, R); if (!at) return false;
  const go = [B.lt, ...B.ids.filter((i) => i !== B.chief && i !== B.lt).slice(0, Math.floor(B.ids.length / 2) - 1)], C = registry(s), id = C.n++;
  const f = Math.floor(r.f / 3), c = Math.floor(r.c / 3); r.f -= f; r.c -= c;
  R[id] = { k: 'band', st: 'ambush', d: s.day, o: ['split', g.id], t: ['r', at.w.r], w: [at.w.x, at.w.y], f, c, p: [at.x, at.y], ch: B.lt };
  for (const i of go) Object.assign(s.ext[i], { grp: id, den: [at.x, at.y], hearth: [at.x, at.y], work: [at.w.x, at.w.y], lead: i === B.lt ? -1 : B.lt });
  relocate(s, go, at.x, at.y, true); placeModule(s, B.lt, 'campfire', at.x, at.y, { free: true });
  r.lt = -1; note(s, 'split', g.id, { to: id, n: go.length, x: at.x, y: at.y }); note(s, 'found', id, { from: g.id, x: at.x, y: at.y });
  return true;
}

// Une fois par jour (cause_tick, après outlaws) : succession, lieutenant, parts du chef, défi, essaimage.
export function stepBandRanks(s, I, R) {
  let bands = 0; for (const k in R) if (R[k].k === 'band') bands++;
  for (const g of [...I.G.values()]) {
    const r = R[g.id]; if (!r || !ARMED[r.k] || !g.n) continue;
    const B = bandOf(s, g.id); if (!B.ids.length) continue;
    if (r.ch !== undefined && r.ch !== B.chief && !alive(s, r.ch) && B.lt >= 0) { crown(s, B.ids, B.lt); note(s, 'heir', g.id, { who: B.lt, was: r.ch }); B.chief = B.lt; B.lt = -1; r.lt = -1; } // le chef est tombé : le lieutenant prend sa place
    r.ch = B.chief;
    if (B.lt < 0 && B.ids.length >= 3) { r.lt = B.lt = pickLt(s, B.ids, B.chief); }
    if (r.c > 10 * B.ids.length) { // la part du chef, puis celle du lieutenant
      setNpc(s, B.chief, { copper: getNpc(s, B.chief, N).copper + BAND.chief }); r.c -= BAND.chief;
      if (B.lt >= 0) { setNpc(s, B.lt, { copper: getNpc(s, B.lt, N).copper + BAND.lt }); r.c -= BAND.lt; }
    }
    if (g.near || inView(s, g.x, g.y)) continue;
    const greedy = getNpc(s, B.chief, N).copper > 60 && (r.c | 0) < 5 * B.ids.length;
    if (B.lt >= 0 && ((r.h | 0) >= 1 || greedy) && BAND.ambit.includes(temper(s, B.lt)) && (r.cd === undefined || s.day - r.cd >= BAND.coupGap) && !roll(s, g.id, 3, 3)) { r.cd = s.day; coup(s, g, r, B); continue; }
    if (r.k === 'band' && B.lt >= 0 && B.ids.length >= BAND.split && r.f >= B.ids.length * BAND.food && (r.c | 0) >= BAND.purse && bands < BAND.max && split(s, g, r, B, R)) { bands++; setState(s, g.id, r.st); }
  }
  return bands;
}
