// www/src/way_life.js — Les chemins au fil des jours (pur, 0 DOM/Three/aléa) : l'ouvrage du héros minute par minute, tant qu'il reste à pied
// d'œuvre (ses compagnons à deux pas l'aident) ; les bras qu'un bourg ou que le héros paie, aux heures de travail ; l'estime d'un bourg pour qui lui
// fait une route ; le sentier que plus personne ne prend et que l'herbe referme ; le chantier déserté, clos là où il en est.
// Tout passe par ways.workWay : le même pas de chemin pour tous. Transitoire : s.wt.lay = { id, end, n, far } (l'ouvrage du héros).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { transientOf } from './climate.js';
import { townOf, townPay } from './economy.js';
import { addRepute } from './repute.js';
import { party } from './rest.js';
import { useNet, stepNet, feedNet } from './way_net.js';
import { WAYS, WAY, waysOf, wayById, wayAt, ptsOf, frontOf, workWay, tearWay, cutWay, rebuildWays, quoteWay } from './ways.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
// from, to : heures ouvrées des bras payés ; hands : bras d'une équipe ; hand : minutes d'ouvrage par bras et par minute (ils vont et viennent) ; slow : à vue, tant que personne n'est au front ;
// near : cases du héros où l'équipe avance à vue ; mate, mates, mateR : aide d'un compagnon, combien au plus, à combien de cases ; far : minutes
// loin du front avant de lâcher ; coin : pas pour un cuivre sur le chantier d'un bourg ; edge : cases autour d'un bourg où un chemin est « à lui »
export const WLIFE = Object.freeze({ from: 8, to: 17, hands: 2, hand: 0.5, slow: 0.15, near: 70, mate: 0.5, mates: 2, mateR: 6, far: 25, coin: 4, edge: 14, rep: { trail: 2, road: 6, court: 6 }, help: 5 });
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
export const townNear = (x, y, pad = WLIFE.edge, ok = null) => { let T = null, bd = 1e9; for (const t of TOWNS) { if (ok && !ok(t)) continue; const d = Math.hypot(t.x - x, t.y - y) - t.r; if (d < pad && d < bd) { bd = d; T = t; } } return T; };

// Le héros se met à l'ouvrage au bout end du chantier id. Retourne { ok, x, y, clip, text } ; il avance ensuite avec stepWays.
export function startLay(s, id, end = 0) {
  const q = wayById(s, id), F = q && frontOf(s, q, end); if (!F || s.playerIdx < 0) return { ok: false, text: 'Le chantier est fini.' };
  const L = startLay.of(s), n = getNpc(s, s.playerIdx, N); if (n.fatigue > WAYS.tired) return { ok: false, text: 'Tu ne tiens plus debout.' };
  if (!L || L.id !== id || L.end !== end) transientOf(s).lay = { id, end, n: 0, far: 0 };
  return { ok: true, x: F.x, y: F.y, clip: startLay.clip(q, F.k), text: '' };
}
startLay.of = (s) => (s.wt && s.wt.lay) || null;
startLay.clip = (q, k) => (q.k === 'trail' ? (k % 5 === 4 ? 'dig' : 'hoe') : k % 4 === 3 ? 'dig' : 'lay_stone'); // débroussailler, niveler, poser
export function stopLay(s, why = 'left', text = '') {
  const L = startLay.of(s); if (!L) return false; s.wt.lay = null;
  s.events.push({ t: 'lay_end', id: L.id, n: L.n, pay: L.pay | 0, why, text, idx: s.playerIdx, tick: s.tick }); return true;
}

function heroMinute(s) {
  const L = startLay.of(s); if (!L || s.playerIdx < 0) return;
  const i = s.playerIdx, p = getNpc(s, i, P), q = wayById(s, L.id), F = q && frontOf(s, q, L.end);
  if (!F) { stopLay(s, 'done', 'C\'est fini.'); return; }
  if (s.combat || !(p.bitFlags & FL.ALIVE) || p.bitFlags & FL.ASLEEP) { stopLay(s, 'broken'); return; }
  if (cheb(p, F.x, F.y) > WAYS.reach) { if (++L.far > WLIFE.far) stopLay(s, 'left'); return; }
  L.far = 0; let m = 0; for (const j of party(s)) if (j !== i && m < WLIFE.mates && !s.ext[j].tamed && cheb(getNpc(s, j, N), F.x, F.y) <= WLIFE.mateR) m++;
  const r = workWay(s, i, L.id, L.end, 1 + m * WLIFE.mate); L.n += r.n;
  if (r.n && q.t !== undefined && !q.me) { // sur le chantier d'un bourg, sa caisse paie qui l'aide, et on s'en souvient
    const a = q.hs | 0, b = q.hs = a + r.n, t = townOf(s, q.t), k = Math.floor(b / WLIFE.coin) - Math.floor(a / WLIFE.coin);
    if (k && t && t.c >= k) { t.c -= k; setNpc(s, i, { copper: getNpc(s, i, N).copper + k }); L.pay = (L.pay | 0) + k; }
  }
  if (r.done) stopLay(s, 'done', `${WAY[q.k].label} : c'est fini !`); else if (!r.ok) stopLay(s, r.need || 'left', r.text);
}

const atWork = (s, q, e) => { let n = 0; for (const r of (s.wt && s.wt.workAct || new Map()).values()) if (r.way === q.i && r.end === e && r.active) n++; return n; }; // ceux qu'on voit penchés sur ce bout (job_world.js)
function crews(s) { // les bras payés : à vue près du héros, à l'heure au loin
  const h = s.minute / 60; if (h < WLIFE.from || h >= WLIFE.to || s.weather === 3) return 0; let k = 0;
  const p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null;
  for (const q of [...waysOf(s)]) {
    if (q.d !== undefined || !q.cw) continue; const near = p && cheb(p, q.x, q.y) < WLIFE.near + (q.c ? q.c.length / 2 : 0); if (!near && s.minute % 60) continue;
    const t = q.t !== undefined ? townOf(s, q.t) : null; if (t && !(t.pop > 0)) continue; k++;
    const m = 60 * WLIFE.hand * q.cw / 2; for (const e of [0, 1]) if (q.d === undefined) workWay(s, -1, q.i, e, near ? atWork(s, q, e) || WLIFE.slow : m);
  }
  return k;
}
export const hireQuote = (s, q) => { const P2 = ptsOf(q), n = P2.length, g = quoteWay(s, q.k === 'court' ? q : { k: q.k, pts: P2.slice(q.a, n - q.b).length > 1 ? P2.slice(q.a, n - q.b) : P2.slice(-2) }); return Math.max(1, g.pay); };
// Le héros paie des bras du bourg voisin pour finir son chantier (pierre comprise). Retourne { ok, text, pay }.
export function hireHands(s, id) {
  const q = wayById(s, id), i = s.playerIdx; if (!q || q.d !== undefined) return { ok: false, text: 'Le chantier est fini.' }; if (q.cw) return { ok: false, text: 'Une équipe y travaille déjà.' };
  const P2 = ptsOf(q), at = P2[P2.length >> 1], T = townNear(at[0], at[1], 90, (t) => (townOf(s, t.id) || {}).pop > 0); if (!T) return { ok: false, text: 'Aucun bourg assez proche pour envoyer des bras.' };
  const pay = hireQuote(s, q), n = getNpc(s, i, N); if (n.copper < pay) return { ok: false, text: `Il faut ${pay} cuivres pour l'équipe.`, pay };
  setNpc(s, i, { copper: n.copper - pay }); townPay(s, T.id, pay); q.cw = WLIFE.hands; q.p = 1; q.t = T.id; q.u = s.day;
  return { ok: true, pay, town: T.id, text: `${T.name} envoie ses bras : le chantier avance de 8 h à 17 h.` };
}

// Écoute des événements du cœur (s.taps) : un chemin achevé par le héros, ou avec son aide, se sait au bourg.
export function feedWays(s, ev) {
  let k = 0; feedNet(s, ev);
  for (const e of ev) {
    if (e.t !== 'way_done') continue; const q = wayById(s, e.id); if (!q || q.rw) continue;
    const own = q.me && !q.rw, aid = !q.me && (q.hs | 0) >= WLIFE.help; delete q.hs; if (!own && !aid) continue; q.rw = 1; k++;
    const P2 = ptsOf(q), S = new Set(); if (aid) S.add(q.t); else for (const c of [P2[0], P2[P2.length >> 1], P2[P2.length - 1]]) { const T = townNear(c[0], c[1]); if (T) S.add(T.id); }
    for (const id of S) addRepute(s, id, Math.max(1, Math.round(WLIFE.rep[q.k] * Math.min(1, P2.length / 20))), 0);
  }
  return k;
}

function stepWaysDay(s) { // l'herbe referme le sentier que plus personne ne prend ; le chantier déserté s'arrête là
  let n = 0;
  for (const q of [...waysOf(s)]) {
    const idle = s.day - q.u; if (q.d === undefined) { if (!q.cw && idle > WAYS.stale) { cutWay(s, q.i); n++; } continue; }
    if (q.k !== 'trail') continue; if (q.t !== undefined || townNear(q.x, q.y, 6) || (!q.me && q.o >= 0 && getNpc(s, q.o, N).bitFlags & FL.ALIVE)) { q.u = s.day; continue; } // un bourg, son auteur l'entretiennent
    if (idle > WAYS.fade) { tearWay(s, q.i); n++; }
  }
  return n;
}

// Chaque pas du cœur (sim_core.simTick) ; ne travaille qu'au changement de minute. Retourne les équipes à l'œuvre.
export function stepWays(s, clk) {
  if (!clk || !waysOf(s).length) return 0;
  if (clk === 2) stepWaysDay(s);
  heroMinute(s); if (!(s.minute % 60)) stepNet(s); // les chemins finis rejoignent le réseau des charrettes
  if (s.playerIdx >= 0) { const p = getNpc(s, s.playerIdx, P), q = wayAt(s, p.gridX, p.gridY); if (q) q.u = s.day; } // il y passe : le sentier reste ouvert
  return crews(s);
}
export function installWays(s) { // monde neuf ou rechargé : la couche du sol, l'écoute
  if (!(s.taps || (s.taps = [])).includes(feedWays)) s.taps.push(feedWays);
  const n = rebuildWays(s); useNet(s); return n;
}
