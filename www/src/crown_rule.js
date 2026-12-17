// www/src/crown_rule.js — Le roi gouverne (pur, 0 DOM/Three/aléa). Chaque roi a son humeur, tirée de lui seul (juste, avare, guerrier,
// fastueux) : l'avare garde plus d'or avant de rien lâcher et ne donne qu'à moitié, le guerrier lève volontiers des hommes, le fastueux
// tient une cour coûteuse et donne des fêtes. Les maires (mayor.js) lui adressent les requêtes de leur bourg : grain contre la disette,
// bois contre le froid, planches pour les toits qui fuient, soldats contre une bande. Chaque matin, en audience, il en tranche deux :
// accordée, il achète le bien au bourg qui en a de trop (le trésor paie la caisse du vendeur, le bien voyage) ou fait lever des hommes ;
// refusée, le bourg s'en souvient (colère, unrest.js) et la nouvelle court. Au conseil, quand le trésor déborde, il donne une fête à
// Brumeval (l'argent va à la caisse du bourg, la colère de la capitale retombe). Les comptes du royaume se tiennent par dizaine de jours.
// Sauvegardé dans s.w.rk : pt (requêtes [bourg, sorte, jour]), nf (refus récents), lg et lp (comptes de la dizaine en cours et de la précédente).
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { CROWN, chronicle, crownPay, stepCrownDay } from './crown.js';
import { GOODS, townOf, townPay, goodPrice } from './economy.js';
import { ARMY, guardFrom } from './army.js';

const N = {};
// pets : requêtes en attente au plus ; keep : jours avant qu'une requête oubliée ne se perde ; hear : requêtes tranchées par audience ;
// days : jours de besoin envoyés ; levy : hommes de plus accordés à une garnison ; feast : prix d'une fête ; ledger : jours d'une page de comptes ;
// refuse : colère d'un refus (le tiers si le trésor est vide) ; cap : garnison la plus forte qu'un bourg peut demander ; units : garnisons du
// royaume au plus ; keepIn : jours de royaume gardés en caisse en plus de la réserve du conseil ; most : jours de royaume donnés par requête.
// aid : part du trop-plein d'une caisse prise en aide extraordinaire ; rich : planchers de dîme au-dessus desquels une caisse déborde ;
// aidMad : colère du bourg qui paie l'aide.
export const RULE = Object.freeze({ pets: 8, keep: 12, hear: 2, days: 3, levy: 1, feast: 40, ledger: 10, refuse: 6, cap: 8, units: 16, keepIn: 3, most: 1, aid: 0.15, rich: 3, aidMad: 2 });
export const TEMPER_FR = Object.freeze(['juste', 'avare', 'guerrier', 'fastueux']);
export const PET_FR = Object.freeze(['du grain', 'du bois de chauffe', 'des planches pour les toits', 'des soldats']);
export const LEDGER_FR = Object.freeze(['dîme', 'solde', 'cour', 'secours', 'aumônes', 'fêtes', 'bourses']);
// lo / hi : jours de réserve en plus (ou en moins) pour le conseil ; court : train de la cour ; give : part des secours accordés ;
// arms : envie de lever des hommes ; feast : goût des fêtes.
const TEMPER = [{ lo: 0, hi: 0, court: 1, give: 1, arms: 1, feast: 1 }, { lo: 3, hi: 6, court: 1, give: 0.5, arms: 0.5, feast: 0 },
  { lo: 0, hi: 0, court: 1, give: 0.7, arms: 2, feast: 0.5 }, { lo: -1, hi: -4, court: 2, give: 1, arms: 0.7, feast: 2 }];
const GOOD = [GOODS.indexOf('grain'), GOODS.indexOf('wood'), GOODS.indexOf('plank')];

export const temperOf = (s, R) => (R.k >= 0 ? (hash2D(R.ke | 0, 0x7e, 5) >>> 0) % 4 : 0);
const tm = (s, R) => TEMPER[temperOf(s, R)];

// Branche l'humeur du roi sur le conseil et la cour (crown.js) ; sans effet la deuxième fois.
export function installRule() {
  stepCrownDay.bounds = (s, R) => { const t = tm(s, R); return [CROWN.reserve + t.lo, CROWN.flush + t.hi]; };
  stepCrownDay.court = (s, R) => CROWN.court * tm(s, R).court;
}

// Comptes : [jour d'ouverture, dîme, solde, cour, secours, aumônes, fêtes, bourses].
export function ledger(s, R, k, v) {
  if (!R.lg || s.day - R.lg[0] >= RULE.ledger) { if (R.lg) R.lp = R.lg; R.lg = [s.day, 0, 0, 0, 0, 0, 0, 0]; }
  if (k >= 1 && v) R.lg[k] = Math.round(R.lg[k] + v);
}

// Un maire adresse une requête au roi (sorte : 0 grain, 1 bois, 2 planches, 3 soldats). Rend true si elle est nouvelle.
export function petition(s, R, town, kind, by = -1) {
  const P = R.pt || (R.pt = []);
  if (P.some((p) => p[0] === town && p[1] === kind) || P.length >= RULE.pets || (R.nf || []).some((p) => p[0] === town && p[1] === kind && s.day - p[2] < RULE.keep)) return false; // refusée : on ne redemande pas avant douze jours
  P.push([town, kind, s.day]); s.events.push({ t: 'petition', town, kind, idx: by, tick: s.tick });
  return true;
}
export const petitionsOf = (R, town) => (R.pt || []).filter((p) => town === undefined || p[0] === town);

// Achète au bourg qui en a le plus de trop le bien k pour le bourg id ; le trésor paie la caisse du vendeur. -> cuivres dépensés, 0 sinon.
function ship(s, R, id, k, spare) {
  const t = townOf(s, id); if (!t) return 0;
  const want = k === GOOD[2] ? 6 : Math.max(4, Math.round(t.pop * RULE.days * (k === GOOD[1] ? 0.6 : 1)));
  let src = -1, best = 0;
  for (const T of SETTLEMENTS) { if (T.id === id || !(T.r > 0)) continue; const o = townOf(s, T.id); if (!o) continue; const extra = o.g[k] - Math.max(4, o.pop * (k === GOOD[2] ? 0.3 : 2) * (o.want || o.cold ? 3 : 1)); if (extra > best) { best = extra; src = T.id; } } // le vendeur garde de quoi tenir deux jours (six s'il a déjà faim ou froid)
  if (src < 0 || best < 2) return 0;
  const each = goodPrice(s, src, k), u = Math.floor(Math.min(want, best, spare / Math.max(0.01, each))), price = Math.ceil(u * each); // ce que la caisse permet
  if (u < 2 || price > spare) return 0;
  const paid = crownPay(s, R, price); townPay(s, src, paid);
  townOf(s, src).g[k] -= u; t.g[k] += u;
  return paid;
}

// L'audience du matin (kingdom.js, chaque jour) : le roi tranche les plus anciennes requêtes. cost = un jour de royaume ; ro = rosters.
// -> [[bourg, sorte, accordée]].
export function hearPetitions(s, R, cost, ro) {
  const P = R.pt || (R.pt = []), out = []; if (R.k < 0 || !P.length) return out;
  const t = tm(s, R), floor = cost * (CROWN.reserve + RULE.keepIn + t.lo); // le roi garde de quoi payer ses hommes avant de donner
  for (let n = 0; n < RULE.hear && P.length; n++) {
    const [id, kind, d] = P.shift(); let ok = false;
    const spare = Math.min(cost * RULE.most, Math.max(0, R.c - floor) * t.give); // au plus un jour de royaume par requête
    if (kind < 3) { const c = ship(s, R, id, GOOD[kind], spare); if (c) { ok = true; ledger(s, R, 4, c); } }
    else {
      const uid = R.u.findIndex((u) => u && !u.r && u.t === id), size = uid >= 0 ? (ro[uid] || []).length : 0;
      if (uid >= 0 && R.u[uid].b < RULE.cap && spare > ARMY.pay * 10 / t.arms) { R.u[uid].b = Math.max(R.u[uid].b, size) + RULE.levy; ok = true; } // la garnison recrutera dès que le trésor le permet
      else if (uid < 0 && spare > ARMY.pay * 5 / t.arms) { const T = SETTLEMENTS[id], near = nearestUnit(R, ro, T); if (near >= 0 && guardFrom(s, R, near, T.x, T.y, ARMY.post, ro)) ok = true; else if (near < 0 && R.u.length < RULE.units && spare > ARMY.pay * 20 / t.arms) { R.u.push({ t: id, c: -1, o: 0, n: 0, m: 0, b: 2 }); ok = true; } } // trop loin de toute troupe : une garnison neuve, levée parmi les pauvres du bourg (army.js)
    }
    if (!ok && s.day - d < RULE.keep && kind < 3 && R.c >= floor) { P.push([id, kind, d]); continue; } // rien à acheter nulle part : elle attend son tour
    out.push([id, kind, ok]);
    if (ok) chronicle(s, R, kind === 3 ? 'levy' : kind === 2 ? 'works' : 'relief', id);
    else { const u = R.ur[id]; if (u) u[0] = Math.min(100, u[0] + (R.c >= floor ? RULE.refuse : RULE.refuse / 3)); chronicle(s, R, 'refused', id); (R.nf || (R.nf = [])).push([id, kind, s.day]); if (R.nf.length > RULE.pets) R.nf.shift(); }
    s.events.push({ t: 'audience', town: id, kind, ok, tick: s.tick });
  }
  return out;
}
function nearestUnit(R, ro, T) {
  let b = -1, bd = ARMY.reach;
  R.u.forEach((u, k) => { if (!u || u.r || u.m || (ro[k] || []).length < 2) return; const G = SETTLEMENTS[u.t], d = G ? Math.hypot(G.x - T.x, G.y - T.y) : 1e9; if (d < bd) { bd = d; b = k; } });
  return b;
}

// Trésor sous la réserve du conseil : le roi demande une aide extraordinaire aux bourgs gardés dont la caisse déborde (plus de rich fois
// le plancher de la dîme). Une part du trop-plein passe au trésor, le bourg grogne un peu ; un bourg en grève ne donne rien. -> cuivres reçus.
export function aidDay(s, R, cost, held = {}) {
  if (R.k < 0 || R.c >= cost * (CROWN.reserve + tm(s, R).lo)) return 0;
  let got = 0;
  for (const id in held) {
    const o = townOf(s, +id), u = R.ur[id]; if (!o || (u && u[1] === 2)) continue;
    const take = Math.floor(Math.max(0, o.c - CROWN.floor * o.pop * RULE.rich) * RULE.aid); if (take < 1) continue;
    o.c -= take; R.c += take; got += take; if (u) u[0] = Math.min(100, u[0] + RULE.aidMad);
  }
  if (got) { ledger(s, R, 1, got); chronicle(s, R, 'aid', CROWN.seat); }
  return got;
}

// Jour de conseil (R.cn === s.day) : le trésor déborde, le roi donne une fête à Brumeval. -> cuivres dépensés.
export function feastDay(s, R, cost) {
  const t = tm(s, R); if (R.k < 0 || R.cn !== s.day || !t.feast) return 0;
  if (R.c / Math.max(1, cost) < (CROWN.flush + t.hi) * (t.feast > 1 ? 0.6 : 0.9)) return 0;
  const paid = townPay(s, CROWN.seat, crownPay(s, R, Math.round(RULE.feast * t.feast)));
  const u = R.ur[CROWN.seat]; if (u) u[0] = Math.max(0, u[0] - 10);
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.town === CROWN.seat && e.site === undefined) { const n = getNpc(s, i, N); setNpc(s, i, { moral: Math.min(255, n.moral + 8) }); } }
  ledger(s, R, 6, paid); chronicle(s, R, 'feast', CROWN.seat);
  return paid;
}

// Les comptes pour la page Royaume : { from, cur: [[libellé, cuivres]…], prev, net } (net : dîme moins tout le reste, dizaine en cours).
export function accountsOf(R) {
  const L = R.lg || [0, 0, 0, 0, 0, 0, 0, 0], rows = (l) => LEDGER_FR.map((name, k) => [name, l ? l[k + 1] | 0 : 0]);
  return { from: L[0], cur: rows(L), prev: R.lp ? rows(R.lp) : null, net: (L[1] | 0) - L.slice(2).reduce((a, x) => a + (x | 0), 0) };
}

// Ce que le roi dit de lui-même en audience.
export function ruleLine(s, R) {
  if (R.k < 0) return '';
  const t = temperOf(s, R), P = R.pt || [];
  const say = ['Je rends à chacun ce qui lui est dû, ni plus ni moins.', 'Un trésor plein ne trahit jamais. Les bourgs apprendront à se suffire.',
    'Un royaume se tient par l\'épée : qu\'on me donne des hommes, je donnerai la paix.', 'Une cour qui brille fait taire les murmures. Qu\'on prépare la prochaine fête !'][t];
  return say + (P.length ? ` J'ai ${P.length} requête${P.length > 1 ? 's' : ''} de mes bourgs à trancher.` : '');
}
