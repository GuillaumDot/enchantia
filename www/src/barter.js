// www/src/barter.js — Un échange entre deux habitants (pur, 0 DOM/Three/aléa) : l'un a de trop ce que l'autre cherche (barter_need.js).
// Selon l'affinité, la bourse, le caractère et l'urgence : il le donne (les siens, l'ami dans le besoin), le prête (un outil, quelques
// cuivres), le troque contre ce qu'il cherchait lui-même, le vend à un prix discuté, ou le refuse à qui il ne peut pas voir. Tout change
// vraiment de sac et de bourse, rien ne se crée. Un prêt se rend (barter_goals.js) ; gardé trop longtemps, il se paie en rancune.
// État sauvegardé : ext.ln = [[prêteur, son id, objet, n, jour, fâché]] chez l'emprunteur. Événements : npc_trade { idx: vendeur, from:
// acheteur, c, item, n } ; gift { idx: qui reçoit, from, item, n, why: 'gift'|'lend'|'back', need: 1 s'il en avait besoin } ; barter { a, b, give, gn, take, tn }.
import { getNpc, setNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { affOf, favor, willOf } from './mind_will.js';
import { haggle } from './knack_jobs.js';
import { leaseOf, giveBack } from './owner.js';
import { NEED, WORDS, wantsOf, spareOf, meets, worth, shareOf, isFood, isTool, trader } from './barter_need.js';

const N = {}, A = {}, B = {};
// kin : affinité de ceux à qui l'on donne ; friend : du voisin à qui l'on prête ; foe : de celui à qui l'on refuse ; dear : prix accepté
// (part de la valeur) ; fair : écart de valeur admis dans un troc ; keep : cuivres gardés ; days : jours avant qu'un prêt pèse ; loans : prêts à la fois
export const BARTER = Object.freeze({ kin: 60, friend: 22, foe: -30, dear: 1.35, fair: 0.6, keep: 5, days: 6, loans: 2, coin: 5, small: 8 });
const ANY = Object.freeze({ k: 'food', n: 1, w: 10 });
const inv = (s, i) => { const e = s.ext[i]; return e.inv || (e.inv = {}); };
const put = (o, k, n) => { o[k] = (o[k] | 0) + n; if (!(o[k] > 0)) delete o[k]; };
const ev = (s, o) => s.events.push({ ...o, tick: s.tick });

// Prix de n × k que x demande à y : valeur du lieu, adoucie par l'amitié, durcie par l'avarice et le talent de marchandeur ; ni l'un ni
// l'autre n'ignore le prix qu'on lui a dit d'ailleurs (askPrice.know, barter_tips.js).
export function askPrice(s, x, y, k, n = 1, W = willOf(s, x)) {
  let v = worth(s, x, k) * (1 - affOf(s, x, y) / 400) * haggle(s, y, x) * (0.88 + W.greed * 0.3);
  if (askPrice.know) v = askPrice.know(s, x, y, k, v);
  return Math.max(1, Math.round(v * n));
}
askPrice.know = null;
// Le troc le plus juste : a (≤ n) objets à c1 contre b (≤ m) objets à c2 ; null si l'écart de valeur choque.
askPrice.swap = (n, c1, m, c2) => {
  let best = null;
  for (let a = 1; a <= n; a++) for (let b = 1; b <= m; b++) { const r = (b * c2) / (a * c1), d = Math.abs(1 - r); if (r >= BARTER.fair && r <= 1 / BARTER.fair && (!best || d < best.d - 1e-9 || (d < best.d + 1e-9 && a > best.a))) best = { a, b, d }; }
  return best;
};

// L'échange où x cède [k, q] à y qui cherche w : { v, x, y, k, n, c?, k2?, n2?, w } ou null. v : gift, lend, swap, sell, no (refus), dear.
function form(s, x, y, k, q, w, h) {
  const aff = affOf(s, x, y), W = willOf(s, x), py = getNpc(s, y, A), tool = isTool(k), one = tool || k === 'bandage' || k === 'rope';
  let n = Math.min(q, one ? 1 : w.n); const o = { x, y, k, w: w.w }, urgent = w.w >= NEED.urgent;
  if (aff <= BARTER.foe) return w.w >= NEED.real ? { ...o, v: 'no', n } : null;
  if (!tool && (aff >= BARTER.kin || (urgent && worth(s, x, k) <= BARTER.small && (aff >= BARTER.friend || (W.kind >= 0.6 && py.copper < BARTER.keep))))) return { ...o, v: 'gift', n };
  const mine = shareOf(s, x)[k] > 0; // sorti de son ouvrage pour être vendu : ça ne se prête pas
  if (tool && !mine && aff >= BARTER.friend && (s.ext[y].ln || []).length < BARTER.loans) return dealOf.trust && !dealOf.trust(s, x, y) ? { ...o, v: 'no', n: 1, why: 'debt' } : { ...o, v: 'lend', n: 1 }; // on ne prête plus à qui ne rend pas
  const Ly = spareOf(s, y), c1 = askPrice(s, x, y, k, 1, W), broke = py.copper < c1 + NEED.purse; // troc : ce que x cherchait, sinon des vivres (tout le monde mange), à valeur proche
  for (const z of [...wantsOf(s, x), ANY]) {
    const m = z === ANY ? Ly.find((q2) => isFood(q2[0]) && q2[0] !== k) : meets(s, x, z, Ly); if (!m || m[0] === k || !(broke || w.swap || (h >>> 6) % 4)) continue;
    const c2 = askPrice(s, y, x, m[0], 1); const best = askPrice.swap(n, c1, Math.min(m[1], isTool(m[0]) ? 1 : 4), c2);
    if (best) return { ...o, v: 'swap', n: best.a, k2: m[0], n2: best.b };
  }
  if (w.swap) return null;
  // vente : y paie s'il en a les moyens et que le prix n'est pas fou
  const keep = urgent ? 0 : BARTER.keep, top = worth(s, y, k) * (BARTER.dear + w.w / 120);
  if (c1 > top + 0.5) return w.w >= NEED.real ? { ...o, v: 'dear', n: 1, c: c1 } : null;
  for (; n > 0; n--) { const c = askPrice(s, x, y, k, n, W); if (py.copper - c >= keep) return { ...o, v: 'sell', n, c }; }
  if (tool && aff >= 0 && W.kind >= 0.3 && (s.ext[y].ln || []).length < BARTER.loans && !(dealOf.trust && !dealOf.trust(s, x, y))) return { ...o, v: 'lend', n: 1 }; // pas de quoi payer : qu'il travaille d'abord
  return urgent && W.kind >= 0.45 && worth(s, x, k) <= BARTER.small ? { ...o, v: 'gift', n: 1 } : null;
}

// Le meilleur échange possible entre a et b, là, tout de suite (le besoin le plus pressé d'abord), ou null. only : objet visé.
export function dealOf(s, a, b, only = '') {
  if (!trader(s, a) || !trader(s, b)) return null;
  const h = hash2D(a * 977 + b, s.day * 24 + (s.minute / 60 | 0), s.seed | 0) >>> 0; let best = null;
  for (const [x, y] of [[a, b], [b, a]]) {
    const L = spareOf(s, x).filter((z) => !only || z[0] === only); if (!L.length) continue;
    for (const w of wantsOf(s, y)) {
      if (best && w.w <= best.w) break;
      const m = meets(s, y, w, L); if (!m) continue;
      const d = form(s, x, y, m[0], m[1], w, h); if (d && (!best || d.w > best.w)) best = d;
      if (d) break;
    }
  }
  if (best || only) return best;
  for (const [x, y] of [[a, b], [b, a]]) { // plus un sou, et un ami en face qui en a : quelques cuivres prêtés
    const p = getNpc(s, x, A), q = getNpc(s, y, B), l = s.ext[y].ln || [];
    if ((q.copper | 0) <= 2 && (p.copper | 0) >= 40 && affOf(s, x, y) >= 45 && l.length < BARTER.loans && !l.some((r) => r[2] === 'copper') && !(dealOf.trust && !dealOf.trust(s, x, y))) return { v: 'lend', x, y, k: 'copper', n: BARTER.coin, w: 60 };
  }
  return null;
}
dealOf.trust = null;

// Fait l'échange d (bourses, sacs, prêt noté, reconnaissance, événement). Rend vrai si quelque chose a changé de mains.
export function doDeal(s, d) {
  const { x, y, k, n } = d;
  if (d.v === 'no' || d.v === 'dear') return false;
  if (k !== 'copper' && !((inv(s, x)[k] | 0) >= n)) return false;
  const eid = getNpc(s, x, N).entityId | 0;
  if (d.v === 'sell') {
    const c = d.c, py = getNpc(s, y, A).copper | 0; if (py < c) return false;
    setNpc(s, y, { copper: py - c }); setNpc(s, x, { copper: (getNpc(s, x, B).copper | 0) + c });
    move(s, x, y, k, n); const P = s.playerIdx, i = x === P ? y : x;
    if (x === P || y === P) { ev(s, { t: 'coin', idx: i }); ev(s, { t: 'hand', idx: i, from: x, to: y, k: x === P ? 'sell' : 'buy', key: k, pay: 1 }); } // avec le héros : de la main à la main (duo_fx.js)
    else ev(s, { t: 'npc_trade', idx: x, from: y, c, item: k, n });
  } else if (d.v === 'swap') {
    if (!((inv(s, y)[d.k2] | 0) >= d.n2)) return false;
    move(s, x, y, k, n); move(s, y, x, d.k2, d.n2); ev(s, { t: 'barter', a: x, b: y, give: k, gn: n, take: d.k2, tn: d.n2 });
  } else {
    if (k === 'copper') { setNpc(s, x, { copper: getNpc(s, x, A).copper - n }); setNpc(s, y, { copper: (getNpc(s, y, B).copper | 0) + n }); } else move(s, x, y, k, n);
    if (d.v === 'lend') (s.ext[y].ln || (s.ext[y].ln = [])).push([x, eid, k, n, s.day, 0]);
    if (d.v === 'lend' || d.w >= NEED.urgent) favor(s, y, x, d.v === 'lend' ? 6 : 8); // le carnet ne retient que ce qui compte
    ev(s, { t: 'gift', idx: y, from: x, item: k, n, why: d.v, need: d.v === 'gift' && d.w >= NEED.urgent ? 1 : 0 });
  }
  if (doDeal.tap) doDeal.tap(s, d);
  return true;
}
doDeal.tap = null;
// n × k passent du sac de x à celui de y ; ce que y vient d'avoir compte pour sa journée. Un outil à soi : il rend celui qu'il louait.
function move(s, x, y, k, n) {
  put(inv(s, x), k, -n); if (shareOf(s, x)[k] > 0) shareOf.add(s, x, k, -Math.min(n, shareOf(s, x)[k]));
  if (isTool(k) && leaseOf(s, y, k) >= 0) giveBack(s, y, k);
  put(inv(s, y), k, n); if (y === s.playerIdx) return; // le sac du héros n'est pas rangé le soir
  if (!isTool(k)) shareOf.add(s, y, '+' + k, n);
  if (isFood(k) || k === 'ale') shareOf.add(s, y, 'fav', 1);
}
doDeal.move = move; // à la balance, plusieurs objets d'un coup (trade_deal.js)

// --- les prêts ---
const gave = (s) => { const T = transientOf(s); return T.gv || (T.gv = new Map()); }; // qui vient de rendre quoi : il ne le redemande pas aussitôt
wantsOf.gave = (s, i, k) => { const d = gave(s).get(i + '|' + k); return d !== undefined && s.day - d < 3; };
const same = (s, r) => (getNpc(s, r[0], N).entityId | 0) === r[1] && !!(N.bitFlags & 1);
// Les prêts que i doit rendre : [[prêteur, id, objet, n, jour, fâché]] (prêteur encore en vie).
export const loansOf = (s, i) => ((s.ext[i] || {}).ln || []).filter((r) => same(s, r));
// i rend son prêt r au prêteur (l'objet, ou les cuivres). Vrai si c'est rendu.
export function repay(s, i, r) {
  const e = s.ext[i], L = e && e.ln, at = L ? L.indexOf(r) : -1; if (at < 0) return false;
  const [j, , k, n] = r, drop = () => { L.splice(at, 1); if (!L.length) delete e.ln; };
  if (!same(s, r)) { drop(); return false; }
  if (k === 'copper') { const c = getNpc(s, i, A).copper | 0; if (c < n) return false; setNpc(s, i, { copper: c - n }); setNpc(s, j, { copper: (getNpc(s, j, B).copper | 0) + n }); } else {
    if (!((inv(s, i)[k] | 0) >= n)) { if (i !== s.playerIdx) { drop(); favor(s, j, i, -10); } return false; } // le héros l'a peut-être laissé au coffre : il le doit toujours
    put(inv(s, i), k, -n); put(inv(s, j), k, n);
  }
  drop(); if (k !== 'copper') gave(s).set(i + '|' + k, s.day); favor(s, j, i, s.day === r[4] ? 0 : s.day - r[4] > BARTER.days ? 1 : 4); // rendu dans l'heure : rien à en dire
  ev(s, { t: 'gift', idx: j, from: i, item: k, n, why: 'back' });
  return true;
}
// Chaque aube : le mort ne doit plus rien ; un prêt gardé trop longtemps fâche le prêteur (une fois), et il le dira (barter_tips.js).
export function stepLoansDay(s) {
  let sour = 0;
  s.ext.forEach((e, i) => {
    if (!e || !e.ln) return;
    const L = getNpc(s, i, A).bitFlags & 1 ? e.ln.filter((r) => { if (!same(s, r)) return false; if (r[2] === 'copper' || i === s.playerIdx || (e.inv && e.inv[r[2]] > 0)) return true; favor(s, r[0], i, -10); return false; }) : []; // perdu ou vendu : le prêteur ne l'oublie pas
    for (const r of L) if (!r[5] && s.day - r[4] > BARTER.days) { r[5] = 1; sour++; favor(s, r[0], i, -8); ev(s, { t: 'debt', idx: i, to: r[0], item: r[2], n: r[3] }); if (stepLoansDay.tell) stepLoansDay.tell(s, r[0], i, r[2]); }
    if (L.length) e.ln = L; else delete e.ln;
  });
  return sour;
}
stepLoansDay.tell = null;
