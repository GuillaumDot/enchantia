// www/src/occupy.js — Un bourg pris (pur) : le vainqueur y prélève sa part et y laisse une garnison ; les gens paient, se taisent, puis résistent. À la paix la
// garnison rentre. Prendre avec clémence rapporte moins et passe mieux ; le sac rapporte tout et ne se pardonne pas. ost.oc[bourg] = { b occupant, d jour,
// r résistance 0-100, o ost de garnison, k 0 clémence | 1 rançon de guerre | 2 sac, t impôts levés }. L'argent voyage dans la bourse du chef : qui le tue
// le trouve sur lui.
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, townWage, townPay } from './economy.js';
import { igniteLot } from './fire.js';
import { r1, living } from './zone_ledger.js';
import { chiefMind, AIM } from './chief.js';
import { nudge, clanWhy } from './clans.js';
import { wrong, warsOf, sideOf, CAS } from './war.js';
import { treatyOf } from './treaty.js';
import { inView } from './cause_acts.js';
import { PH, ostW, ostAt, ostsOf, ostById, menOf, versus, score, raiseOst, disband, leave, join, chiefIn, grip, ostCheck } from './ost.js';
import { fileOf, lie, stride, nightAt, rest, aim } from './ost_march.js';
import { fell, homeward, engage } from './battle.js';

const N = {}, roll = (s, a, b) => ((hash2D(a, b, s.seed ^ 0x0cc0) >>> 0) % 1000) / 1000, FOODS = [1, 0, 2, 3];
// purse, larder : parts de la caisse et du grenier prises (clémence, rançon, sac) ; tax : impôt par jour ; grow : résistance par jour ; plot, ambush, rise :
// seuils (sabotage, embuscade, soulèvement) ; stay : jours de garnison après une paix qui soumet ; men : garnison
export const OCC = Object.freeze({ purse: [0.12, 0.2, 0.35], larder: [0.15, 0.25, 0.4], tax: 0.08, grow: 5, plot: 40, ambush: 70, rise: 100, stay: 10, men: [3, 5], pts: 55, wear: 18 });
export const occOf = (s, id) => ((ostAt(s) || {}).oc || {})[id] || null;
export const holderOf = (s, id) => { const c = occOf(s, id); return c ? c.b : id; };
const square = (T) => [Math.round(T.x), Math.round(T.y) + 1];

// Ce que l'ost emporte : n pièces dans la bourse du chef, des vivres dans les sacs.
export function plunder(s, o, id, k) {
  const t = townOf(s, id), c = chiefIn(s, o); if (!t || c < 0) return 0; const n = townWage(s, id, Math.max(0, Math.floor(t.c * OCC.purse[k]))); setNpc(s, c, { copper: getNpc(s, c, N).copper + n }); o.lt = (o.lt | 0) + n;
  for (const g of FOODS) { const u = Math.min(r1(t.g[g] * OCC.larder[k]), Math.max(0, o.m.length * 12 - o.f)); if (u > 0) { t.g[g] = r1(t.g[g] - u); o.f = r1(o.f + u); } } return n;
}
export function share(s, o) { // au retour : la moitié à la caisse, le reste aux hommes
  const c = o.c, n = c >= 0 && living(s, c) ? Math.min(o.lt | 0, getNpc(s, c, N).copper) : 0; delete o.lt; if (o.f > 0) { const t = townOf(s, o.t); if (t) t.g[1] = r1(t.g[1] + o.f); o.f = 0; } if (n < 1) return 0;
  const L = menOf(s, o), half = n >> 1, each = L.length ? Math.floor((n - half) / L.length) : 0; setNpc(s, c, { copper: getNpc(s, c, N).copper - half - each * L.length }); townPay(s, o.t, half); for (const i of L) setNpc(s, i, { copper: getNpc(s, i, N).copper + each }); return n;
}

// La place est prise. b : l'ost qui la tenait (ou null). mild : elle s'est rendue. -> 'free' libérée, sinon la dureté 0 | 1 | 2.
export function take(s, o, b, mild = 0) {
  const id = o.to, T = SETTLEMENTS[id], O = ostW(s), old = O.oc[id], m = chiefMind(s, o.t), w = warsOf(s).find((x) => sideOf(x, o.t) * sideOf(x, holderOf(s, id)) < 0), ally = versus(s, o.t, id) < 0 || o.t === id; delete o.as; delete o.tr; delete o.so; delete o.x;
  if (old) { delete O.oc[id]; const g = ostById(s, old.o); if (g && g !== b) homeward(s, g, 1); } if (b) { if (b.q === 2) disband(s, b); else homeward(s, b, 1); } for (const q of [...O.L]) if (q !== o && q.to === id && q.ph !== PH.home && q.ph !== PH.hold && versus(s, q.t, o.t) <= 0) homeward(s, q);
  if (ally) { score(s, o.t, old ? old.b : o.t, 30); s.events.push({ t: 'ost', k: 'freedtown', town: o.t, to: id, from: old ? old.b : -1, tick: s.tick }); for (let c = 0; c < 5; c++) nudge(s, id, c, 12); homeward(s, o); return 'free'; }
  const k = mild ? 0 : m.war >= 3 && m.purse >= 2 || m.war + m.guile >= 5 || m.aim === AIM.wealth && m.war >= 2 ? 2 : 1, coins = plunder(s, o, id, k); score(s, o.t, id, w && (w[0] === id || w[1] === id) ? OCC.pts : OCC.pts >> 1); if (w) { const j = sideOf(w, id) > 0 ? 6 : 7; w[j] = r1(Math.min(120, w[j] + OCC.wear)); }
  if (k === 2) { const H = (T.lots || []).filter((l) => /house|shack/.test(l.kind) && !l.part); for (let q = 0; q < 2 && H.length; q++) igniteLot(s, T, H[Math.floor(roll(s, id * 5 + q, s.day) * H.length)], 'war'); } wrong(s, id, o.t, [8, 16, 34][k], CAS.feud); for (let c = 0; c < 5; c++) nudge(s, id, c, [-6, -10, -18][k]);
  const L = menOf(s, o).filter((i) => i !== o.c), n = Math.max(0, Math.min(OCC.men[1], Math.max(OCC.men[0], L.length >> 1), L.length)), stay = L.slice(0, n), g = raiseOst(s, o.t, { to: id, q: 0, m: [], f: 0, mo: Math.min(80, o.mo) }); for (const i of stay) { leave(s, o, i); join(s, g, i); } g.n = stay.length; g.ph = PH.hold; g.z = [...square(T), -1]; chiefIn(s, g); g.f = r1(Math.min(o.f, stay.length * 3)); o.f = r1(o.f - g.f);
  O.oc[id] = { b: o.t, d: s.day, r: [6, 18, 36][k], o: g.id, k, t: 0 }; s.events.push({ t: 'ost', k: 'fallen', town: o.t, to: id, how: k, mild: mild ? 1 : 0, coins, x: square(T)[0], y: square(T)[1], tick: s.tick }); if (!stay.length) { delete O.oc[id]; disband(s, g); } homeward(s, o); return k;
}

// La garnison, minute par minute : de jour sur la place et aux entrées, la nuit autour d'un feu, un homme sur quatre debout.
export function garrison(s, g) {
  const T = SETTLEMENTS[g.to], [x, y] = square(T), h = (s.minute / 60) | 0, L = fileOf(s, g); if (!L.length) return; if (nightAt(h)) { lie(s, g, L, x, y); return; }
  const q = Math.floor(s.minute / 45), E = T.gates || []; L.forEach((i, m) => { grip(s, i); const down = s.ext[i].ko > s.tick; rest(s, i, down); if (down) return; const e = m && E.length ? E[(m + q) % E.length] : null, d = e ? Math.hypot(e.x - T.x, e.y - T.y) || 1 : 1; if (e) stride(s, i, Math.round(e.x - (e.x - T.x) / d * 3), Math.round(e.y - (e.y - T.y) / d * 3)); else stride(s, i, x + (m % 3) - 1, y + 1); });
}
export function occDay(s) {
  const O = ostAt(s); if (!O) return []; const out = [];
  for (const k in O.oc) {
    const id = +k, c = O.oc[k], g = ostById(s, c.o), t = townOf(s, id), T = SETTLEMENTS[id]; if (!g || !menOf(s, g).length || !t) { if (g) homeward(s, g, 1); delete O.oc[k]; score(s, id, c.b, 12); s.events.push({ t: 'ost', k: 'empty', town: c.b, to: id, tick: s.tick }); out.push([id, 'free']); continue; }
    if (versus(s, c.b, id) <= 0) { const tr = treatyOf(s, c.b, id); if (c.u === undefined) c.u = tr && tr[0] === c.b && tr[2] >= 2 ? s.day + OCC.stay : s.day; if (s.day >= c.u) { homeward(s, g); delete O.oc[k]; s.events.push({ t: 'ost', k: 'left', town: c.b, to: id, tick: s.tick }); out.push([id, 'left']); continue; } }
    const n = townWage(s, id, Math.max(0, Math.floor(t.c * OCC.tax))); townPay(s, c.b, n); c.t += n; let need = g.f > g.m.length * 2 ? 0 : g.m.length * 1.5; for (const q of FOODS) { const u = r1(Math.min(t.g[q], need)); if (u > 0) { t.g[q] = r1(t.g[q] - u); g.f = r1(g.f + u); need = r1(need - u); } }
    c.r = Math.min(100, r1(c.r + OCC.grow + t.want + c.k * 2 - (g.m.length >= 5 ? 1.5 : 0) - (c.k ? 0 : 2))); const L = menOf(s, g), i = L[Math.floor(roll(s, id, s.day) * L.length)], [x, y] = square(T);
    if (c.r >= OCC.rise && !inView(s, x, y)) { rise(s, id, c, g); out.push([id, 'rise']); }
    else if (c.r >= OCC.ambush && roll(s, id * 3, s.day) < 0.45 && !inView(s, x, y)) { fell(s, i, -1); c.r = r1(c.r - 8); s.events.push({ t: 'ost', k: 'ambush', town: c.b, to: id, idx: i, tick: s.tick }); out.push([id, 'ambush']); }
    else if (c.r >= OCC.plot && roll(s, id * 7, s.day) < 0.4) { g.f = r1(g.f * 0.4); g.mo = Math.max(10, r1(g.mo - 8)); s.events.push({ t: 'ost', k: 'plot', town: c.b, to: id, tick: s.tick }); out.push([id, 'plot']); }
  }
  return out;
}
export const risen = (s, id) => ostsOf(s).some((q) => q.t === id && q.to === id && q.q === 0 && q.ph !== PH.home); // déjà soulevé
export const rise = (s, id, c, g) => { if (risen(s, id)) return null; const L = rise.men ? rise.men(s, id, 8) : []; if (L.length < 3) { c.r = 80; return null; } const T = SETTLEMENTS[id], b = raiseOst(s, id, { to: id, q: 0, m: L, f: L.length * 2, mo: 80 }); b.ph = PH.march; aim(s, b, T.x, T.y + 1, T.x, T.y + 1); s.events.push({ t: 'ost', k: 'rise', town: c.b, to: id, n: L.length, tick: s.tick }); engage(s, b, g, ...square(T)); return b; }; // les gens du bourg prennent les armes contre la garnison
rise.men = null; // f(s, bourg, combien) -> volontaires (ost_plan.js)

export function occWhy(s, id, c, add) { const q = occOf(s, id); if (q) add([-8, -9, -6, -14, -10][c] - q.k * 3, 'l\'occupant est dans nos murs'); for (const k in (ostAt(s) || {}).oc || {}) if (s.w.ost.oc[k].b === id && c === 3) add(5, 'nos couleurs flottent ailleurs'); }
export function installOccupy() { if (!clanWhy.more.includes(occWhy)) clanWhy.more.push(occWhy); }
ostCheck.more.push((s, O) => { for (const k in O.oc) { const c = O.oc[k]; if (!SETTLEMENTS[k] || !SETTLEMENTS[c.b] || !(c.r >= 0 && c.r <= 100) || !Number.isFinite(c.t)) return 'occupation mal formée : ' + k + ' ' + JSON.stringify(c); if (+k === c.b) return 'un bourg s\'occupe lui-même : ' + k; } return ''; });
