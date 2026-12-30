// www/src/ost_plan.js — Qui part en guerre, avec qui, contre quoi (pur). Au matin d'une guerre déclarée, chaque chef compte ses hommes, ses vivres et ceux d'en
// face : il lève un ost et marche sur le bourg ennemi, court au secours d'un ami assiégé, ou reste derrière ses murs. Tout sort du bourg : les hommes laissent
// leur poste, les sacs vident le grenier, la solde vide la caisse. Un ost de défense (q 2) réunit ceux qui tiennent la place quand l'ennemi arrive.
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, townWage } from './economy.js';
import { crewOf, mercAt } from './merc.js';
import { r1, mightOf, living } from './zone_ledger.js';
import { chiefMind, AIM } from './chief.js';
import { warsOf, sideOf, W } from './war.js';
import { tradeOf } from './livelihood.js';
import { willOf } from './mind_will.js';
import { OST, PH, join, ostAt, ostsOf, ostById, fitFor, raiseOst, menOf, versus, disband } from './ost.js';
import { aim, wetOn } from './ost_march.js';
import { closed, siegeSpot, besieger } from './siege.js';
import { holderOf, occOf, rise } from './occupy.js';

const N = {}, roll = (s, a, b) => ((hash2D(a, b, s.seed ^ 0x09a1) >>> 0) % 1000) / 1000, sum = (s, L) => L.reduce((a, i) => a + Math.max(4, mightOf(s, i)), 0), FOODS = [1, 0, 2, 3];
// odds : force espérée au-dessus de laquelle on marche ; relief : celle du secours ; keep : jours de vivres laissés au bourg ; least : jours de vivres sans
// lesquels on ne part pas ; far : cases de route au plus ; pay : cuivres par homme et par jour de campagne ; late : jours de guerre qui rendent hardi ; open :
// avantage de qui défend un bourg ouvert ; ring : ce qu'il faut pour cerner des murs sans craindre une sortie (la faim fait le reste) ; wall : habitants qui montent aux murs avec le guet
export const PLAN = Object.freeze({ odds: 0.9, relief: 0.65, keep: 2.5, least: 3, far: 700, pay: 1, late: 8, open: 1.1, ring: 0.8, wall: 5, raid: [2, 4, 1.5] });

// Les hommes que le bourg id peut mettre en campagne, du plus fort au plus faible : levés, la moitié du guet, les épées louées, quelques volontaires.
export function poolOf(s, id, all = false) {
  const G = [], V = [], out = []; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== id || !fitFor(s, i) || e.unit !== undefined || e.grp !== undefined) continue; if (e.levy) out.push(i); else if (e.guet || tradeOf(s, i) === 'watch') G.push(i); else if (willOf(s, i).brave >= (all ? 0.45 : 0.6) && !e.job && getNpc(s, i, N).ageLife % 8 < 5) V.push(i); }
  const C = mercAt(s); if (C) for (const g in C.g) { const k = C.g[g].k; if (k && k.t === 'guard' && k.at === id && k.st === 1) for (const i of crewOf(s, +g)) if (fitFor(s, i)) out.push(i); }
  const by = (a, b) => mightOf(s, b) - mightOf(s, a) || a - b; G.sort(by); V.sort(by); return out.concat(all ? G : G.slice(0, Math.max(0, Math.min(G.length - OST.keep, Math.ceil(G.length / 2)))), V.slice(0, all ? PLAN.wall : chiefMind(s, id).war >= 2 ? OST.vol : 1)).sort(by);
}
rise.men = (s, id, n) => { const L = []; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.town === id && e.unit === undefined && e.grp === undefined && fitFor(s, i) && willOf(s, i).brave >= 0.45) L.push(i); } return L.sort((a, b) => mightOf(s, b) - mightOf(s, a) || a - b).slice(0, n); };

// Ceux qui tiennent la place id : la garnison si elle est occupée, sinon un ost de défense, levé à l'arrivée de l'ennemi.
export function defend(s, id) {
  const c = occOf(s, id); if (c) return ostById(s, c.o); const o = ostsOf(s).find((q) => q.q === 2 && q.t === id);
  if (o) { if (s.minute % 60 === 0 && o.m.length < OST.max && !o.rt) { for (const i of poolOf(s, id, true).slice(0, OST.max - o.m.length)) join(s, o, i); o.n = Math.max(o.n, o.m.length); } return o; } // ceux qui dormaient ou travaillaient les rejoignent
  return raiseOst(s, id, { to: id, q: 2, m: poolOf(s, id, true).slice(0, OST.max), f: 0, mo: 74 });
}
export const wallK = (T) => (closed(T) ? PLAN.ring : PLAN.open);
export function strengthOf(s, id) { const c = occOf(s, id), g = c && ostById(s, c.o); return g ? sum(s, menOf(s, g)) : sum(s, poolOf(s, id, true).slice(0, OST.max)); }

const larder = (s, id) => { const t = townOf(s, id); return t ? FOODS.reduce((a, g) => a + t.g[g], 0) : 0; };
function pack(s, id, need) { const t = townOf(s, id); let f = 0; for (const g of FOODS) { const u = r1(Math.min(t.g[g], need - f)); if (u > 0) { t.g[g] = r1(t.g[g] - u); f = r1(f + u); } } return f; }

// Un bourg affamé ne part que vers un grenier plus plein que le sien, avec la moitié de ce qui lui reste (raid : jours de pain exigés, emportés, écart par tête).
// Le chef du bourg id, ce matin de guerre w : { to, q, men, f, spot } ou null. push : on l'y a poussé (ost_talk.js), il se contente de moins.
export function planOf(s, id, w, push = 0) {
  const O = ostAt(s), T = SETTLEMENTS[id], t = townOf(s, id), m = chiefMind(s, id); if (!t || m.i < 0 || occOf(s, id) || besieger(s, id) || ostsOf(s).some((o) => o.t === id && o.ph !== PH.hold) || (O && s.day - (O.rs[id] ?? -99) < OST.rest) || s.day <= w[W.d]) return null;
  const dry = t.want >= 3, L = poolOf(s, id).slice(0, OST.max), spare = dry ? larder(s, id) / 2 : Math.max(0, larder(s, id) - t.pop * PLAN.keep); if (L.length < OST.min) return null; const n = Math.min(L.length, Math.floor(spare / (dry ? PLAN.raid[0] : PLAN.least))); if (n < OST.min) return null;
  const men = L.slice(0, n), me = sum(s, men), k = sideOf(w, id), mine = k > 0 ? [w[0], ...w[10]] : [w[1], ...w[11]], foes = k > 0 ? [w[1], ...w[11]] : [w[0], ...w[10]], f = Math.min(spare, n * (dry ? PLAN.raid[1] : OST.days)), dist = (a) => Math.hypot(SETTLEMENTS[a].x - T.x, SETTLEMENTS[a].y - T.y);
  if (!dry) for (const a of mine) { if (a === id) continue; const g = besieger(s, a); if (g && me >= sum(s, menOf(s, g)) * PLAN.relief) return { to: a, q: 1, men, f, at: g.z }; const c = occOf(s, a); if (c && versus(s, id, c.b) > 0 && me >= strengthOf(s, a) * PLAN.open) return { to: a, q: 0, men, f }; }
  const each = (a) => larder(s, a) / Math.max(1, townOf(s, a) ? townOf(s, a).pop : 1), bold = 0.72 + (dry ? 0.15 : 0) + m.war * 0.13 + (m.aim === AIM.glory || m.aim === AIM.crown ? 0.12 : 0) + Math.min(0.35, Math.max(0, s.day - w[W.d] - 2) / PLAN.late * 0.2) + (k * w[W.sc] < -20 ? 0.1 : 0), X = foes.filter((a) => (!dry || each(a) >= each(id) + PLAN.raid[2]) && (holderOf(s, a) === a || versus(s, id, holderOf(s, a)) > 0)).map((a) => [me * bold / Math.max(1, strengthOf(s, a) * wallK(SETTLEMENTS[a])), a]).filter((q) => q[0] >= PLAN.odds * (push ? 0.65 : 1)).sort((a, b) => b[0] - a[0] || dist(a[1]) - dist(b[1])); if (!X.length) return null;
  return { to: X[0][1], q: 0, men, f, dry };
}
// L'ost est levé ; il s'assemblera à l'aube et partira. -> l'ost, ou null si la route est coupée.
export function campaign(s, id, p) {
  const T = SETTLEMENTS[id], U = SETTLEMENTS[p.to], shut = p.q === 0 && closed(U), z = shut ? siegeSpot(s, U, T.x, T.y) : null, to = p.q === 1 && p.at ? p.at : z || [U.x, U.y + 1], o = raiseOst(s, id, { to: p.to, q: p.q, m: p.men, f: pack(s, id, p.f), mo: 62 + chiefMind(s, id).war * 5 + Math.floor(roll(s, id, s.day) * 10) });
  if (z) o.z0 = z; const r = aim(s, o, T.x, T.y + 1, to[0], to[1], z || p.q === 1 ? 0 : Math.round(U.r) + 9); if (r.length < 6 || r.length / 2 > PLAN.far || wetOn(s, r)) { const t = townOf(s, id); t.g[1] = r1(t.g[1] + o.f); disband(s, o); return null; }
  s.events.push({ t: 'ost', k: 'raise', town: id, to: p.to, q: p.q, n: p.men.length, dry: p.dry ? 1 : 0, tick: s.tick }); return o;
}
// Un jour de guerre : la solde de campagne, puis les décisions.
export function planDay(s) {
  const out = []; for (const o of ostsOf(s)) if (o.q !== 2 && o.ph !== PH.home) { const L = o.m.filter((i) => living(s, i)), n = townWage(s, o.t, L.length * PLAN.pay); if (n < L.length * PLAN.pay) o.mo = Math.max(0, r1(o.mo - 5)); for (let j = 0; j < n; j++) { const i = L[j % L.length]; setNpc(s, i, { copper: getNpc(s, i, N).copper + 1 }); } }
  for (const w of warsOf(s)) { if (w[2] !== 3) continue; for (const id of [w[0], w[1], ...w[10], ...w[11]]) { const p = planOf(s, id, w); if (!p) continue; const o = campaign(s, id, p); if (o) out.push([id, p.to, p.q, p.men.length]); } }
  return out;
}
