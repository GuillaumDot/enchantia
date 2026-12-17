// www/src/band_view.js — Ce que chacun pense des brigands, et ce qu'il en fait (pur, 0 DOM/Three ; aléa : hachage). Brigand est un
// métier : on peut le prendre par choix (goût du gain, de l'aventure, rancune contre la couronne, un frère dans la bande), pas seulement
// par la faim (outlaw_fate.destitute). Chacun a son avis (viewOf, -100..100) : tempérament, métier, bourse, disette du bourg, proches dans
// une bande, souvenirs (memo.js : dépouillé, un proche tué, ou épargné, aidé). L'avis décide : rejoindre une bande qui a de quoi le
// nourrir, la ravitailler en douce (ami), l'ignorer (indifférent), ou la dénoncer au guet (ennemi juré : un méfait de plus au registre,
// d'où battues et expéditions, expedition.js). Dans la bande aussi on trahit : un homme rusé ou cupide file avec la caisse, ou vend le
// camp au guet. Une fois par jour (cause_tick, après band_rank), hors de la vue du héros ; chaque fait est noté au registre des causes.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { note } from './causes.js';
import { TOWNS } from './habitat.js';
import { townOf } from './economy.js';
import { toOutlaw, toCivil, inView } from './cause_acts.js';
import { traitsOf } from './hero_traits.js';
import { tradeOf } from './livelihood.js';
import { heldBy, strength, MK } from './memo.js';
import { RANKS } from './outlaw_fate.js';
import { unrestOf } from './unrest.js';
import { bandOf, rankOf } from './band_rank.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, ARMED = { band: 1, hold: 1 };
export const VIEW = Object.freeze({
  temper: Object.freeze({ greedy: 22, sly: 16, hot: 12, bold: 10, grim: 8, curious: 4, dreamy: 4, gentle: -22, pious: -26, loyal: -18, thrifty: -10, stoic: -6, proud: -4, jovial: -2 }),
  job: Object.freeze({ watch: -45, soldier: -50, court: -60, mayor: -40, merchant: -30, innkeeper: -20, priest: -30, herbalist: -12, scout: -18, beggar: 26, miner: 10, logger: 6, hunter: 4, peasant: 4 }),
  poor: 16, rich: -16, want: 4, ire: 4, young: 8, kin: 34, join: 28, friend: 14, foe: -22, inform: -48, far: 70, room: 3, odds: 4, betray: 12, reward: 12 });
const roll = (s, a, b, k) => (hash2D(a, s.day * 7 + b, s.seed ^ 0x51e) >>> 0) % k;
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(s.dv.getUint8(i * 64 + 32) & FL.ALIVE);
const outlaw = (s, j) => { const e = s.ext[j], r = e && e.grp !== undefined && s.w && s.w.cz && s.w.cz.g[e.grp]; return !!r && (ARMED[r.k] || r.k === 'gang'); };

// Avis de l'habitant i sur les brigands (-100 les hait, 0 indifférent, 100 prêt à en être). Un brigand pense du bien des siens.
export function viewOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i]; if (!e || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST) return 0;
  if (n.bitFlags & FL.HOSTILE) return 80;
  let v = VIEW.temper[traitsOf(s, i).temper.k] | 0;
  v += VIEW.job[tradeOf(s, i, n, e)] | 0;
  v += (n.copper | 0) < 3 ? VIEW.poor : (n.copper | 0) > 60 ? VIEW.rich : 0;
  const t = e.town !== undefined ? townOf(s, e.town) : null; if (t) v += Math.min(5, t.want | 0) * VIEW.want; // la disette pousse vers la route
  if (e.town !== undefined) v += Math.min(16, Math.floor(unrestOf(s, e.town).a / VIEW.ire)); // la colère contre la couronne (dîme, gages impayés)
  if ((e.age | 0) && e.age <= 25) v += VIEW.young; // le goût de l'aventure
  if (e.fam !== undefined) for (let j = 0; j < s.npcCount; j++) { const q = s.ext[j]; if (q && j !== i && q.fam === e.fam && alive(s, j) && s.dv.getUint32(j * 64 + 32, true) & FL.HOSTILE) { v += VIEW.kin; break; } } // un frère, un fils dans une bande
  for (const m of heldBy(s, i, (m) => m[2] >= 0 && m[2] !== i && outlaw(s, m[2]))) { const K = MK[m[1]], r = m[3] === i ? K[3] : K[4]; v += Math.round(r * strength(s, m) / K[1] / 2); } // dépouillé, un proche tué : la rancune ; épargné, aidé : la gratitude
  if (e.ob !== undefined) v -= 30; // chassé d'une bande : il en garde de l'amertume
  return Math.max(-100, Math.min(100, Math.round(v)));
}
export const stanceOf = (v) => (v >= VIEW.join ? 'join' : v >= VIEW.friend ? 'friend' : v <= VIEW.inform ? 'hate' : v <= VIEW.foe ? 'foe' : 'none');
const STANCE_FR = { join: 'les envie', friend: 'les comprend', none: 'n\'en pense rien', foe: 'les craint et les méprise', hate: 'les hait' };
export const stanceLine = (s, i) => STANCE_FR[stanceOf(viewOf(s, i))];

// Les gens d'un bourg proche du camp (x, y), adultes, éveillés ou non, hors de la vue du héros : ceux que la bande peut toucher.
function folkNear(s, x, y, far) {
  const out = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.grp !== undefined || e.follow || e.town === undefined) continue;
    const n = getNpc(s, i, O); if ((n.bitFlags & (FL.ALIVE | FL.CIVIL | FL.PLAYER | FL.BEAST)) !== (FL.ALIVE | FL.CIVIL) || (n.ageLife & 7) < 3) continue;
    if (Math.hypot(n.gridX - x, n.gridY - y) > far || inView(s, n.gridX, n.gridY)) continue;
    out.push(i);
  }
  return out;
}

function betray(s, g, r, B) { // dans la bande : un rusé ou un cupide file avec la caisse, ou vend le camp au guet
  const c = B.ids.filter((i) => i !== B.chief && ['sly', 'greedy'].includes(traitsOf(s, i).temper.k) && rankOf(s, i) !== 1);
  const i = c[roll(s, g.id, 11, Math.max(1, c.length))]; if (i === undefined) return false;
  const purse = r.c | 0, sell = purse < VIEW.betray;
  const T = toCivil(s, i, g.x, g.y); if (T < 0) return false;
  if (sell) { setNpc(s, i, { copper: getNpc(s, i, N).copper + VIEW.reward }); note(s, 'betray', g.id, { by: i, how: 'sold', town: T }, 2); } // le guet sait où est le camp
  else { r.c = 0; setNpc(s, i, { copper: getNpc(s, i, N).copper + purse }); note(s, 'betray', g.id, { by: i, how: 'purse', c: purse, town: T }); }
  s.ext[i].ob = g.id; return true;
}

// Une fois par jour : qui rejoint une bande par choix, qui la ravitaille, qui la dénonce, qui la trahit. Retourne le nombre de faits.
export function stepBandViews(s, I, R) {
  let k = 0;
  for (const g of [...I.G.values()]) {
    const r = R[g.id]; if (!r || !ARMED[r.k] || !g.n || g.near || inView(s, g.x, g.y)) continue;
    const B = bandOf(s, g.id); if (!B.ids.length) continue;
    if ((r.h | 0) >= 1 || (getNpc(s, B.chief, N).copper > 60 && (r.c | 0) < 5 * B.ids.length)) { if (!roll(s, g.id, 10, VIEW.betray) && betray(s, g, r, B)) { k++; continue; } } // bande qui a faim, chef qui garde tout
    if (roll(s, g.id, 1, VIEW.odds)) continue; // un jour sur quatre, la bande croise du monde
    const folk = folkNear(s, g.x, g.y, VIEW.far); if (!folk.length) continue;
    const i = folk[roll(s, g.id, 2, folk.length)], v = viewOf(s, i), st = stanceOf(v), tn = s.ext[i].town;
    if (st === 'join' && g.n < RANKS[r.k] - (r.k === 'band' ? 0 : 4) && (r.f | 0) >= (g.n + 1) * VIEW.room && !(getNpc(s, i, N).bitFlags & FL.MARRIED)) { // il prend la route, par goût
      if (toOutlaw(s, i, g.id, [g.x, g.y], r.w)) { s.ext[i].lead = B.chief; note(s, 'join', g.id, { town: tn, why: 'will', by: i }); k++; }
    } else if (st === 'friend' || (st === 'join' && (r.f | 0) < 3 * g.n)) { // il ravitaille en douce, contre quelques pièces
      r.f = (r.f | 0) + 2; if ((r.c | 0) >= 2) { r.c -= 2; setNpc(s, i, { copper: getNpc(s, i, N).copper + 2 }); }
      note(s, 'supply', g.id, { town: tn, by: i }); k++;
    } else if (st === 'hate' && TOWNS.some((T) => T.id === tn)) { note(s, 'told', g.id, { town: tn, by: i }, 1); k++; } // il dénonce le camp au guet : un méfait de plus au compte de la bande
  }
  return k;
}
