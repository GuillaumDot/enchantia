// www/src/decree.js — Les décrets du maire (pur, 0 DOM/Three/aléa). Un décret contente un clan et en fâche un autre, et il coûte pour de vrai :
// 1 pain gratuit (la caisse paie le repas des plus pauvres)      2 taxe (un vingtième des bourses pleines va à la caisse)
// 3 greniers fermés (plus un grain ne sort du bourg)             4 corvée (les champs rendent plus, les bras se plaignent)
// 5 fête (viande, bière et cuivres du bourg, un soir de liesse)  6 prix du pain plafonné (le peuple respire, les marchands vont vendre ailleurs)
// 7 franchise (plus d'octroi : les charrettes affluent)          8 levée (on arme des bras : war_day.js)
// Un maire en prend un tous les quatre jours s'il en voit le besoin, selon son tempérament, ses clans et sa caisse ; huit jours, deux à la fois au plus.
// Ils sont cloués au panneau du bourg. État : s.w.pw.dc = { bourg: [[genre, dernier jour, voulu par (clan, -1 : lui-même)]] }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { townOf, goodPrice, stepEconomyDay } from './economy.js';
import { tollOf } from './amity_trade.js';
import { townIds } from './amity.js';
import { mayorOf } from './mayor.js';
import { pwOf, pwCheck } from './power.js';
import { daysOf } from './power_need.js';
import { chiefMind, AIM } from './chief.js';
import { moodsOf, nudge, clanWhy, clansIn, CLAN } from './clans.js';
import { herald, PN } from './power_lines.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const DEC = Object.freeze({ bread: 1, tax: 2, granary: 3, corvee: 4, feast: 5, cap: 6, free: 7, levy: 8 });
export const DEC_FR = Object.freeze({ 1: 'le pain gratuit', 2: 'une taxe sur les bourses', 3: 'la fermeture des greniers', 4: 'la corvée aux champs', 5: 'une fête', 6: 'le pain à prix fixe', 7: 'la franchise d\'octroi', 8: 'la levée des bras' });
export const RULE = Object.freeze({ pace: 4, days: 8, max: 2, floor: 7, dole: 12, rate: 0.05, top: 6, cap: 0.7, corvee: 1.2 });
// Ce que chaque décret vaut aux clans [marchands, paysans, temple, garde, peuple], et ce qu'ils en disent.
const FEEL = { 1: [[0, 0, 12, 0, 16], 'le pain gratuit'], 2: [[-10, -6, 0, 6, -14], 'la taxe'], 3: [[-14, 4, 0, 0, 8], 'les greniers fermés'], 4: [[2, -20, -3, 0, -8], 'la corvée'], 5: [[6, 8, 10, 6, 14], 'la fête'], 6: [[-16, -6, 4, 0, 12], 'le pain à prix fixe'], 7: [[18, 0, 0, -3, 2], 'la franchise'], 8: [[-4, -14, -5, 10, -8], 'la levée'] };

export const decreesOf = (s, id) => ((s.w && s.w.pw && s.w.pw.dc && s.w.pw.dc[id]) || []).filter((d) => d[1] >= s.day);
export const ruled = (s, id, k) => decreesOf(s, id).some((d) => d[0] === k);
// Le maire proclame le décret k jusqu'à `days` jours. by : le clan qui l'a obtenu (-1 : sa propre idée, 9 : le héros).
export function decree(s, id, k, by = -1, days = RULE.days) {
  const P = pwOf(s), D = P.dc || (P.dc = {}), L = (D[id] || []).filter((d) => d[1] >= s.day && d[0] !== k); if (L.length >= RULE.max) L.shift();
  L.push([k, s.day + (k === DEC.feast ? 0 : days), by]); D[id] = L; if (k === DEC.feast) feast(s, id); FEEL[k][0].forEach((v, c) => nudge(s, id, c, Math.round(v / 3)));
  herald(s, PN.decree, [id, k, by], id, 0); s.events.push({ t: 'decree', k: Object.keys(DEC)[k - 1], town: id, by, tick: s.tick }); return true;
}
const folk = (s, id, test) => { const out = []; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== id || e.site !== undefined || i === s.playerIdx) continue; const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.PRISON)) === FL.ALIVE && (n.ageLife & 7) >= 3 && test(n, e)) out.push([i, n.copper]); } return out.sort((a, b) => a[1] - b[1]); };
function feast(s, id) { // viande et bière du bourg ; ce qu'on paie va aux aubergistes et aux marchands
  const t = townOf(s, id), pop = t.pop | 0; t.g[2] = Math.max(0, Math.round(t.g[2] - pop / 3)); t.g[4] = Math.max(0, Math.round(t.g[4] - pop / 2)); const L = folk(s, id, () => true), sell = clansIn(s, id)[0].lead, pay = Math.min(pop, Math.max(0, Math.floor(t.c * 0.1)));
  if (sell >= 0 && pay > 0) { t.c -= pay; setNpc(s, sell, { copper: getNpc(s, sell, N).copper + pay }); } for (const [i] of L) setNpc(s, i, { hunger: Math.max(0, getNpc(s, i, N).hunger - 60) });
}
// Ce qu'un maire ferait aujourd'hui : [[décret, envie, voulu par]…] du plus pressant au moins pressant.
export function wants(s, id) {
  const t = townOf(s, id), m = chiefMind(s, id), M = moodsOf(s, id), pop = Math.max(1, t.pop | 0), rich = t.c / pop, days = daysOf(s, id), out = [], on = (k) => ruled(s, id, k);
  const add = (k, v, c = -1) => { if (v > 0 && !on(k)) out.push([k, Math.round(v * 10) / 10, c]); }, cry = (c) => (M[c] < CLAN.angry ? 6 : M[c] < 42 ? 3 : 0), kind = m.aim === AIM.people ? 3 : m.aim === AIM.faith ? 2 : 0;
  if (t.want >= 2 && rich >= 3) add(DEC.bread, 5 + cry(4) + kind - m.purse, 4);
  if (rich < 1.5) add(DEC.tax, 8 + m.purse + m.war / 2 - cry(4) * 1.5 - (kind ? 2 : 0));
  if (days < 5 && t.g[0] > 6 && (t.want || days < 3)) add(DEC.granary, 6 + cry(4) / 2 + m.purse / 2, 4);
  if (s.season !== 1 && (t.y ?? 1) < 0.85) add(DEC.corvee, 5 + m.war + (days < 5 ? 3 : 0) - cry(1) * 1.5);
  if (rich > 14 && t.want < 1) add(DEC.feast, 3 + cry(4) + cry(1) / 2 + kind + (m.k === 'jovial' ? 3 : 0) - m.purse * 1.5, M[4] < M[1] ? 4 : 1);
  if (goodPrice(s, id, 1) > goodPrice.base(1) * 1.8 && t.g[0] + t.g[1] > pop) add(DEC.cap, 4 + cry(4) + kind - cry(0) - m.purse, 4);
  if (tollOf(s, id) > 0 && rich > 8) add(DEC.free, 4 + cry(0) * 1.3 + (m.aim === AIM.wealth ? 2 : 0) - m.purse, 0);
  for (const f of wants.more) f(s, id, m, add); return out.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}
wants.more = []; // la levée d'un bourg en guerre (war_day.js)

// Un jour : les décrets en cours s'exécutent, les vieux tombent, et un maire sur quatre décide. Rend [[bourg, décret]].
export function decreeDay(s) {
  const P = pwOf(s), out = [];
  for (const id of townIds()) {
    const t = townOf(s, id); if (!t || !t.pop) continue;
    if (ruled(s, id, DEC.bread)) { let left = Math.min(RULE.dole, Math.max(0, Math.floor(t.c - t.pop))); for (const [i, c] of folk(s, id, (n) => n.copper < 6)) { if (left <= 0) break; const n = Math.min(2, left); setNpc(s, i, { copper: c + n }); left -= n; t.c -= n; } }
    if (ruled(s, id, DEC.tax)) for (const [i, c] of folk(s, id, (n) => n.copper > 30)) { const n = Math.min(RULE.top, Math.floor(c * RULE.rate)); setNpc(s, i, { copper: c - n }); t.c += n; }
    if ((s.day + id) % RULE.pace || mayorOf(s, id) < 0) continue; const w = wants(s, id)[0]; if (w && w[1] >= RULE.floor && decreesOf(s, id).length < RULE.max) { decree(s, id, w[0], w[2]); out.push([id, w[0]]); }
  }
  for (const id in P.dc || {}) { P.dc[id] = P.dc[id].filter((d) => d[1] >= s.day); if (!P.dc[id].length) delete P.dc[id]; } if (P.dc && !Object.keys(P.dc).length) delete P.dc;
  return out;
}

// Crochets : prix plafonné, franchise, corvée, humeur des clans.
export function installDecrees() {
  goodPrice.law = (s, id, k) => (k < 2 && ruled(s, id, DEC.cap) ? RULE.cap : 1); tollOf.free = (s, id) => ruled(s, id, DEC.free); stepEconomyDay.yield.law = (s, id) => (ruled(s, id, DEC.corvee) ? RULE.corvee : 1);
  if (!clanWhy.more.includes(feel)) clanWhy.more.push(feel);
}
function feel(s, id, c, add) { for (const d of decreesOf(s, id)) add(FEEL[d[0]][0][c], FEEL[d[0]][1]); }
(pwCheck.more || (pwCheck.more = [])).push((s, P) => { for (const id in P.dc || {}) for (const d of P.dc[id]) if (!DEC_FR[d[0]] || !(d[1] >= 0) || P.dc[id].length > RULE.max) return 'décret mal formé : ' + id + ' ' + JSON.stringify(P.dc[id]); return ''; });
