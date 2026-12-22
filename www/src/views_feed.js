// www/src/views_feed.js — Comment les avis se forgent jour après jour (pur, 0 DOM/Three/aléa). Chaque nuit, chacun repense à ce qu'il a
// vu la veille (souvenirs du jour, memo.js) : un garde qui frappe, un vol sous le nez du guet, un étranger qui détrousse ou qui rend
// service, le prêtre qui soigne, un enterrement dans la maison ; puis à ce qu'il a vécu (le ventre creux, les verres, la fatigue de
// l'ouvrage). Ce qui reste s'écrit dans ext.vw (views.learnView) et s'efface d'un cran par semaine. Événement { t: 'views', n }.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { traitsOf } from './hero_traits.js';
import { MK, kinOf } from './memo.js';
import { townOf } from './economy.js';
import { VT, VIEWS, learnView } from './views.js';

const FL = MATH_CAPS.FLAGS, N = {}, A = {};
const BAD = /^(kill|rob|theft|burn|beat|broke|lie)$/, GOOD = /^(save|help|gift|spare|kept|teach|avenge)$/, TAKE = /^(kill|rob|theft|burn)$/;
const N0 = Object.freeze({ want: 0 }); // bourg absent de l'économie (economy.townOf rend null) : pas de disette à lui reprocher
const adult = (s, i) => { if (i < 0 || i >= s.npcCount || i === s.playerIdx) return false; const n = getNpc(s, i, N); return !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & (FL.BEAST | FL.GHOST)) && (n.ageLife & 7) >= 2; };
const roleOf = (s, a) => (a === s.playerIdx ? 'hero' : a >= 0 && a < s.npcCount ? npcRole(getNpc(s, a, A), s.ext[a]) : a <= -10 ? 'beast' : '');

// Ce que l'observateur o retient du souvenir m (o en est la victime, un proche, un témoin ou on le lui a raconté). Rend le nombre d'avis touchés.
function fromMemory(s, o, m, k) {
  const a = m[2], b = m[3], ra = roleOf(s, a), eo = s.ext[o] || {}, ea = a >= 0 ? s.ext[a] || {} : {}, me = o === b, out = ra === 'bandit' || ra === 'cultist' || ra === 'warlord';
  const stranger = a === s.playerIdx || (a >= 0 && (ea.town === undefined || ea.town !== eo.town)); let n = 0;
  if (BAD.test(k)) {
    if (ra === 'guard') n += learnView(s, o, VT.guard, -3, 'abuse');
    else { if (stranger && a >= 0) n += learnView(s, o, VT.strange, me ? -3 : -2, 'crime'); if (eo.town !== undefined && (TAKE.test(k) || out)) n += learnView(s, o, VT.guard, me ? -2 : -1, me ? 'robbed' : 'crime'); }
  } else if (GOOD.test(k)) {
    if (ra === 'guard') n += learnView(s, o, VT.guard, 2, 'saved'); else if (ra === 'priest') n += learnView(s, o, VT.gods, 2, 'saved'); else if (ra === 'merchant') n += learnView(s, o, VT.trade, 2, 'kind');
    if (stranger && a >= 0) n += learnView(s, o, VT.strange, 2, 'kind');
    if (k === 'teach' && me) n += learnView(s, o, VT.work, 1, 'taught');
  } else if (k === 'slay') { if (ra === 'guard') n += learnView(s, o, VT.guard, 1, 'safe'); else if (stranger && a >= 0) n += learnView(s, o, VT.strange, 1, 'kind'); }
  else if (k === 'maul' && me && eo.town !== undefined) n += learnView(s, o, VT.town, -1, 'plight');
  return n;
}

// Chaque nuit (sim_core.simDay) : la semaine efface, la veille s'apprend, le vécu pèse. Rend { learnt, faded }.
export function stepViewsDay(s) {
  let learnt = 0, faded = 0;
  if (s.day % VIEWS.fade === 0) for (let i = 0; i < s.npcCount; i++) { // un cran de moins par semaine : la rancune et l'engouement retombent
    const e = s.ext[i], L = e && e.vw; if (!L) continue;
    for (let k = 0; k < L.length; k += 3) { L[k + 1] -= Math.sign(L[k + 1]); faded++; }
    for (let k = L.length - 3; k >= 0; k -= 3) if (!L[k + 1]) L.splice(k, 3);
    if (!L.length) delete e.vw;
  }
  const M = s.w && s.w.mo ? s.w.mo.L : [];
  for (const m of M) {
    if (m[0] !== s.day - 1 || !MK[m[1]]) continue; const k = MK[m[1]][0], seen = new Set();
    for (const o of [m[3], ...m.slice(7)]) if (o !== m[2] && !seen.has(o) && adult(s, o)) { seen.add(o); learnt += fromMemory(s, o, m, k); }
    if (k === 'kill' && m[3] >= 0) for (const o of kinOf(s, m[3])) if (!seen.has(o) && adult(s, o)) { seen.add(o); learnt += learnView(s, o, VT.gods, traitsOf(s, o).temper.k === 'pious' ? 1 : -2, 'mourn'); }
  }
  for (let i = 0; i < s.npcCount; i++) { // ce qu'il a vécu hier : la faim, les verres, l'ouvrage qui use
    const e = s.ext[i]; if (!e || e.town === undefined || e.follow || !adult(s, i)) continue; const n = getNpc(s, i, N);
    if (n.hunger > VIEWS.hungry && e.town < 100 && (townOf(s, e.town) || N0).want >= 1) learnt += learnView(s, i, VT.king, -1, 'hunger');
    if (n.intox > VIEWS.drunk) learnt += learnView(s, i, VT.inn, 1, 'drink');
    if (n.fatigue > VIEWS.tired) learnt += learnView(s, i, VT.work, -1, 'tired');
  }
  if (learnt && s.events) s.events.push({ t: 'views', n: learnt, tick: s.tick });
  return { learnt, faded };
}
