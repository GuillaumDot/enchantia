// www/src/outlaws.js — Les bandes de brigands vivent de ce qu'elles prennent (pur, 0 DOM/Three ; aléa = graine). Plus de gages tombés
// du ciel ni de repas payés trois sous dans la forêt : une bande mange ce qu'il y a dans son garde-manger (r.f, en jours-homme), le
// remplit en dépouillant les attelages qui passent à son point d'embuscade (vrais biens de la charrette : vivres, pièces, marchandises
// qu'elle écoule ensuite à moitié prix dans un bourg qui ne la connaît pas) ou en rançonnant la nuit un hameau sans muraille ni garnison du roi. Trop de
// jours le ventre vide : elle change de route, ses hommes désertent (ils rentrent chez eux ou mendient). Le repaire retranché des
// Écorcheurs (k 'hold') ne détrousse personne : il vit de la dîme des bandes, recueille leurs déserteurs et en veut au roi (r.p).
// La pègre d'une ville (k 'gang') : des habitants sans le sou qui volent la nuit le grenier et les bourses du bourg.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, goodPrice, townPay } from './economy.js';
import { cartsOf } from './caravan.js';
import { registry, groupsOf, setState, note } from './causes.js';
import { roadNear, townNear } from './habitat.js';
import { slay, inView } from './cause_acts.js';
import { recruit, foundBand } from './outlaw_fate.js';
import { armyAt } from './army.js';
import { lawOf } from './zone_law.js';
import { mayCross } from './zone_border.js';
import { dares, startRush } from './cart_rush.js';

const FL = MATH_CAPS.FLAGS, N = {}, FOOD = [1, 3, 2, 0], ARMED = (k) => k === 'band' || k === 'hold';
export const OUTLAW = Object.freeze({ meal: 1 / 3, larder: 9, near: 2, cut: 0.6, hungry: 150, quit: 3, tithe: 0.2, racket: 0.15, theft: 0.2 });
const r1 = (v) => Math.round(v * 10) / 10, guarded = (s, T) => armyAt(s, T.x, T.y, (T.r | 0) + 8) >= 2; // une garnison du roi (2 soldats) tient le hameau

// La pègre : dans chaque ville murée, les trois adultes les plus pauvres qui n'ont ni toit ni métier sûr. Une seule fois (installCauses).
export function seedOutlaws(s, I) {
  const C = registry(s);
  for (const T of SETTLEMENTS) {
    if (T.kind !== 'city' && T.kind !== 'town') continue;
    const poor = [];
    for (let i = 0; i < s.npcCount; i++) {
      const e = s.ext[i], n = getNpc(s, i, N); if (!e || e.town !== T.id || e.site !== undefined || e.grp !== undefined || e.job === 'merchant' || (e.cls | 0) === 0) continue;
      if ((n.bitFlags & (FL.ALIVE | FL.CIVIL | FL.MARRIED | FL.PLAYER | FL.EMPLOYEE)) !== (FL.ALIVE | FL.CIVIL) || (n.ageLife & 7) < 3) continue;
      poor.push([n.copper, i]);
    }
    poor.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (poor.length < 6) continue;
    const id = C.n++; C.g[id] = { k: 'gang', st: 'idle', d: s.day, t: ['t', T.id], o: ['hunger', T.id], f: 0, c: 0, p: [T.x, T.y] };
    poor.slice(0, 3).forEach(([, i], m) => { s.ext[i].grp = id; s.ext[i].lead = m ? poor[0][1] : -1; });
  }
  return I;
}

function rob(s, c, g, r) { // l'attelage c tombe dans l'embuscade de la bande g : vivres d'abord, puis la bourse, puis la moitié du reste
  const need = Math.max(0, g.n * OUTLAW.larder - r.f); let took = 0;
  for (const k of FOOD) { const q = Math.min(Math.floor(c.g[k] || 0), Math.ceil(need - took)); if (q > 0) { c.g[k] -= q; took += q; if (!(c.g[k] > 0)) delete c.g[k]; } }
  const coins = Math.floor(c.c * OUTLAW.cut), L = r.l || (r.l = {}); c.c -= coins;
  for (const k in c.g) { if (FOOD.includes(+k)) continue; const q = Math.floor(c.g[k] / 2); if (q > 0) { c.g[k] -= q; L[k] = (L[k] | 0) + q; } }
  r.f = r1(r.f + took); r.c = (r.c | 0) + coins; c.rb = s.day;
  setState(s, g.id, 'ambush'); note(s, 'rob', g.id, { cart: c.id, road: c.r, x: c.x, y: c.y, food: took, coins }, 1);
}

// Chaque minute de jeu : un attelage passe-t-il au point d'embuscade d'une bande (hors de la vue du héros) ?
export function stepOutlawsMinute(s) {
  const hour = s.minute / 60; if (hour < 6 || hour >= 19) return 0;
  const R = s.w.cz.g, I = groupsOf(s); let k = 0;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || r.k !== 'band' || r.st === 'racket' || !r.w || r.lay > s.day || g.ad < 2 || g.near || inView(s, r.w[0], r.w[1])) continue;
    if ((r.a && r.a[0] === s.day) || (r.f >= g.n * OUTLAW.larder * 0.6 * lawOf(s, g.lead).raid && (r.c | 0) >= 20)) continue; // un coup par jour au plus, et seulement quand le garde-manger se vide (plus tôt dans un pays occupé, bien plus tard dans un pays pacifié)
    for (const c of cartsOf(s)) if (c.st === 0 && c.rb !== s.day && !c.esc && Math.max(Math.abs(c.x - r.w[0]), Math.abs(c.y - r.w[1])) <= OUTLAW.near) { if (dares(s, c, (hash2D(c.id, g.id, s.day) >>> 0) % 100)) { c.rb = s.day; startRush(s, c); s.events.push({ t: 'cart_dash', id: c.id, idx: c.drv, x: c.x, y: c.y, tick: s.tick }); break; } rob(s, c, g, r); k++; break; } // un roulier hardi force le passage (cart_rush.js) // c.esc : escorte (fil royaume)
  }
  return k;
}

function eat(s, g, r) { // repas pris au garde-manger de la bande
  for (const i of g.ids) {
    const n = getNpc(s, i, N); if (n.hunger < 40) continue;
    if (r.f >= OUTLAW.meal) { r.f = r1(r.f - OUTLAW.meal); setNpc(s, i, { hunger: Math.max(0, n.hunger - 70) }); }
  }
}

function racket(s, g, r, h) { // la nuit, la bande descend sur un hameau : vivres et pièces ; une muraille et des gardes la font payer
  const T = SETTLEMENTS[r.t[1]], t = T && townOf(s, T.id); if (!t || inView(s, T.x, T.y, 10)) return;
  if (guarded(s, T)) { retarget(s, g, r); return; } // des soldats sont venus se poster : la bande cherche ailleurs
  let took = 0, want = Math.max(0, g.n * OUTLAW.larder - r.f);
  for (const k of FOOD) { const q = Math.min(t.g[k] * OUTLAW.racket, want - took); if (q > 0.5) { t.g[k] = r1(t.g[k] - q); took += q; } }
  const coins = Math.floor(Math.max(0, t.c) * 0.1); t.c -= coins; r.c = (r.c | 0) + coins; r.f = r1(r.f + took);
  note(s, 'racket', g.id, { town: T.id, food: Math.round(took), coins }, 1);
  if (T.walls.length && g.n > 1 && !((hash2D(g.id, h, s.seed ^ 0x9a7d) >>> 0) % 5)) { const d = g.ids.find((i) => i !== g.lead); if (d !== undefined && ((stepOutlawsHour.take && stepOutlawsHour.take(s, d, T.id)) || slay(s, d, 'guard', -1, false))) note(s, 'loss', g.id, { town: T.id }); } // pris vivant, il sera jugé sur la place (trial_src.js)
}

function theft(s, g, r) { // la pègre : le grenier la nuit, et la bourse la mieux garnie du bourg
  const T = SETTLEMENTS[r.t[1]], t = T && townOf(s, T.id); if (!t) return;
  let poor = 0; for (const i of g.ids) if (getNpc(s, i, N).copper < 3) poor++;
  if (!poor && t.want < 1) { setState(s, g.id, 'idle'); return; } // le ventre plein et la bourse garnie : la pègre se tient tranquille
  let rich = -1, rc = 20;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== T.id || e.grp === g.id) continue; const n = getNpc(s, i, N); if (n.bitFlags & FL.ALIVE && !(n.bitFlags & FL.PLAYER) && n.copper > rc) { rc = n.copper; rich = i; } }
  let coins = 0; if (rich >= 0) { coins = Math.floor(rc * OUTLAW.theft); setNpc(s, rich, { copper: rc - coins }); }
  const food = Math.min(t.g[1], g.n); t.g[1] = r1(t.g[1] - food);
  for (const i of g.ids) { const n = getNpc(s, i, N); setNpc(s, i, { copper: n.copper + Math.floor(coins / g.n), hunger: Math.max(0, n.hunger - Math.round(70 * food / g.n)) }); }
  setState(s, g.id, 'theft', ['t', T.id]); note(s, 'theft', g.id, { town: T.id, coins, food: Math.round(food), from: rich }, 1);
}

// Une heure de jeu : repas, rapines de nuit (rançon d'un hameau, vols de la pègre).
export function stepOutlawsHour(s, I, R, hour) {
  const h = s.day * 24 + hour;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || !g.n) continue;
    if (ARMED(r.k) && (hour === 7 || hour === 12 || hour === 19)) eat(s, g, r);
    if (r.k === 'band' && r.st === 'racket' && hour === 2 && !g.near && !(r.lay > s.day) && r.f < g.n * OUTLAW.larder * 0.6) racket(s, g, r, h); // seulement quand le garde-manger se vide
    if (r.k === 'gang' && hour === 3 && !g.near) theft(s, g, r);
  }
}

function fence(s, g, r) { // le butin se revend à moitié prix dans le bourg le plus proche qui n'est pas leur proie
  const L = r.l; if (!L) return;
  const T = (townNear(g.x, g.y, (q) => !(r.t && r.t[0] === 't' && r.t[1] === q.id)) || {}).T, t = T && townOf(s, T.id); if (!t) return;
  let got = 0; const keep = stepOutlawsDay.keep ? stepOutlawsDay.keep(s, g) : 0; // la part qui reste au trésor du repaire, et grossit avec son âge (foyer_loot.js)
  for (const k in L) { const p = goodPrice(s, T.id, +k) * 0.5, q = Math.min(L[k] - Math.ceil(L[k] * keep), Math.floor(Math.max(0, t.c) / Math.max(0.5, p))); if (q > 0) { t.g[+k] += q; t.c -= q * p; got += q * p; L[k] -= q; } if (!(L[k] > 0)) delete L[k]; }
  if (!Object.keys(L).length) delete r.l;
  if (got >= 1) { r.c = (r.c | 0) + Math.floor(got); note(s, 'fence', g.id, { town: T.id, coins: Math.floor(got) }); }
}
function buy(s, g, r) { // de quoi tenir : on envoie quelqu'un au marché avec la bourse commune
  const want = g.n * OUTLAW.larder - r.f; if (want < g.n || r.c < 5) return;
  const T = (townNear(g.x, g.y, (q) => !(r.t && r.t[0] === 't' && r.t[1] === q.id) && townOf(s, q.id).want < 2) || {}).T, t = T && townOf(s, T.id); if (!t) return;
  for (const k of [1, 0]) { const p = goodPrice(s, T.id, k), q = Math.floor(Math.min(want, t.g[k] * 0.2, r.c / Math.max(0.5, p))); if (q > 0) { t.g[k] -= q; t.c += q * p; r.c = Math.floor(r.c - q * p); r.f = r1(r.f + q); return; } }
}
function spend(s, g, r) { // comme tout le monde (livelihood.js) : au-delà de 26 c par homme, le quart du superflu part en taverne et en ripailles
  const ease = g.n * 26; if (r.c <= ease) return;
  const T = (townNear(g.x, g.y, (q) => !(r.t && r.t[0] === 't' && r.t[1] === q.id)) || {}).T; if (!T) return;
  const sp = (r.c - ease) >> 2; r.c -= sp; townPay(s, T.id, sp);
}
function retarget(s, g, r) { // la route la plus passante à portée du camp, sinon le hameau sans muraille le plus proche
  const traffic = {}; for (const c of cartsOf(s)) if (c.st < 2) traffic[c.r] = (traffic[c.r] | 0) + 1;
  let best = null, bv = 0;
  for (const k in traffic) { const w = roadNear(g.x, g.y, [+k]); if (w.d <= 90 && mayCross(s, g.id, g.x, g.y, w.x, w.y) && traffic[k] / (1 + w.d / 30) > bv) { bv = traffic[k] / (1 + w.d / 30); best = w; } }
  if (best && !(r.t && r.t[0] === 'r' && r.t[1] === best.r && r.st !== 'hide')) { setState(s, g.id, 'roam', ['r', best.r]); r.w = [best.x, best.y]; for (const i of g.ids) s.ext[i].work = r.w; note(s, 'aim', g.id, { road: best.r }); return; }
  const H = townNear(g.x, g.y, (q) => !q.walls.length && townOf(s, q.id).g.slice(0, 4).reduce((a, b) => a + b, 0) > 20 && !guarded(s, q), 80);
  if (H) { setState(s, g.id, 'racket', ['t', H.T.id]); delete r.w; note(s, 'aim', g.id, { town: H.T.id }); return; }
  setState(s, g.id, 'hide');
}

// Un jour de jeu : faim, butin écoulé, achats, nouvelle cible, désertions, recrues, dîme au repaire retranché.
export function stepOutlawsDay(s, I, R) {
  for (const g of [...I.G.values()]) {
    const r = R[g.id]; if (!r || !ARMED(r.k) || !g.n) continue;
    r.h = g.hun >= OUTLAW.hungry ? (r.h | 0) + 1 : 0; // jours le ventre vide
    fence(s, g, r); buy(s, g, r); spend(s, g, r);
    if (r.k === 'band') {
      const idle = !r.a || s.day - r.a[0] > 4;
      if (r.st === 'roam' && s.day - r.d >= 1) setState(s, g.id, r.t && r.t[0] === 't' ? 'racket' : 'ambush');
      else if ((idle && s.day - r.d > 4) || r.h >= 2) retarget(s, g, r);
      const H = [...I.G.values()].find((q) => R[q.id] && R[q.id].k === 'hold');
      if (H && r.c >= 10) { const p = Math.floor(r.c * OUTLAW.tithe); r.c -= p; R[H.id].c = (R[H.id].c | 0) + p; } // la dîme au repaire
    }
    if (r.c > 20) for (const i of g.ids) setNpc(s, i, { copper: getNpc(s, i, N).copper + 1 }), r.c--; // la part de chacun
    recruit(s, I, R, g, r);
  }
  foundBand(s, I, R);
  return 0;
}
