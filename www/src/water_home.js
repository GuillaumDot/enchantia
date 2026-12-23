// www/src/water_home.js — L'eau de la maison (pur, 0 DOM/Three/aléa). Chaque foyer (les habitants d'une même maison, ext.house) a sa
// cruche, en seaux : on y boit en rentrant (une gorgée quand la soif vient), on y prend l'eau de la soupe à chaque repas ; quand elle
// baisse, celui qui tient la maison (« au foyer » d'abord, sinon l'adulte le moins pris par un poste) va au puits avec les seaux
// (water_goals.js). Plus d'eau à la maison : on mange du pain sec (le repas nourrit moins) et la soif monte jusqu'à ce qu'on aille boire
// au puits, à la rivière ou à la taverne. Ne compte que pour les foyers qui ont un puits ou de l'eau vive à portée ; les camps, bandes,
// soldats et voyageurs boivent comme avant à leurs propres réserves. État transitoire : s.wt.jar (cruches), s.wt.hh (foyers de l'heure).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { transientOf } from './climate.js';
import { tradeOf } from './livelihood.js';
import { TX } from './textile_jobs.js';
import { wellsAll, waterNear, WELL } from './wells.js';

const FL = MATH_CAPS.FLAGS, N = {}, OFF = FL.PLAYER | FL.BEAST | FL.HOSTILE | FL.DEAD | FL.PRISON;
// jar : seaux de la cruche ; sip : une gorgée ; cook : la soupe d'un repas ; low : il est temps d'y aller ; carry : seaux d'un voyage
// (big : foyer nombreux, trois seaux) ; drink : soif qui fait boire à la maison ; thirsty : soif qui fait sortir boire ; cap : un habitant
// ne meurt pas de soif hors-champ (comme la faim, needs.js) ; dry : part d'un repas sans eau (pain sec)
export const HOME = Object.freeze({ jar: 5, sip: 0.25, cook: 0.4, low: 1.6, carry: 2, big: 4, drink: 40, thirsty: 110, cap: 230, dry: 0.6 });
const RANK = { home: 0, peasant: 2, farmer: 2, fisher: 2, logger: 2, hunter: 3, mason: 3, groom: 3, miller: 4, smith: 4, merchant: 4, innkeeper: 5, priest: 4, herbalist: 4, watch: 6, scout: 6, soldier: 9, ...TX.rank };
export const houseKey = (e) => (e && e.house ? (e.house[0] + 4096) * 8192 + e.house[1] + 4096 : -1);
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

function wet(s, T, k, x, y) { // le foyer a-t-il de l'eau à portée (puits à WELL.reach, ou eau vive) ? une fois par maison
  const W = T.hin || (T.hin = new Map()); if (W.has(k)) return W.get(k);
  let ok = wellsAll(s).some((w) => !w.dead && Math.hypot(w.x - x, w.y - y) <= WELL.reach); if (!ok) ok = !!waterNear(s, x, y, WELL.water);
  W.set(k, ok); return ok;
}

// Les foyers de l'heure : Map clé de maison -> { k, x, y (porte), L (habitants), who (porteur d'eau, -1 si personne) }. Seuls ceux qui
// ont de l'eau à portée ; la maison du héros reste à household.js.
export function hhOf(s) {
  const T = transientOf(s), now = s.day * 24 + Math.floor(s.minute / 60);
  if (T.hh && T.hhT === now && T.hhN === s.npcCount) return T.hh;
  let live = 0; for (const w of wellsAll(s)) if (!w.dead) live++;
  if (T.hinN !== live) { T.hinN = live; T.hin = null; } // un puits bâti ou détruit : chaque foyer regarde de nouveau d'où vient son eau
  const M = new Map(), pe = s.playerIdx >= 0 ? s.ext[s.playerIdx] : null, pk = houseKey(pe);
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !e.house || e.follow || e.go || e.cart !== undefined) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & OFF) continue;
    const k = houseKey(e); if (k === pk) continue;
    let H = M.get(k);
    if (!H) { const d = e.home || e.house; if (!wet(s, T, k, e.house[0], e.house[1])) continue; H = { k, x: d[0], y: d[1], L: [], who: -1, r: 99 }; M.set(k, H); }
    H.L.push(i);
    if ((n.ageLife & 7) >= 3 && !(n.bitFlags & FL.EMPLOYEE)) { const r = RANK[tradeOf(s, i, n, e)] ?? 3; if (r < H.r) { H.r = r; H.who = i; } }
  }
  T.hh = M; T.hhT = now; T.hhN = s.npcCount;
  return M;
}
// Le foyer de l'habitant i (ou null : pas de maison, ou pas d'eau à portée).
export const homeOf = (s, i, e = s.ext[i]) => { const k = houseKey(e); return k < 0 ? null : hhOf(s).get(k) || null; };

const jars = (s) => { const T = transientOf(s); return T.jar || (T.jar = new Map()); };
// Seaux dans la cruche de la maison k (pleine au premier regard : un chargement trouve les cruches remplies).
export const jarOf = (s, k) => { const J = jars(s); return J.has(k) ? J.get(k) : HOME.jar; };
// Verse n seaux dans la cruche (le reste déborde). Retourne le niveau.
export function fillJar(s, k, n) { const v = Math.min(HOME.jar, jarOf(s, k) + n); jars(s).set(k, v); return v; }
// Prend n seaux de la cruche ; false s'il n'y en a pas assez.
export function takeJar(s, k, n) { const v = jarOf(s, k); if (v < n) return false; jars(s).set(k, Math.round((v - n) * 100) / 100); return true; }

// Chez lui ? (dans sa maison, ou à deux pas de sa porte)
export function atHome(s, i, n, e) {
  const r = s.rt && s.rt[i]; if (r && r.in === 1) return true;
  return (!!e.home && cheb(n.gridX, n.gridY, e.home[0], e.home[1]) <= 2) || cheb(n.gridX, n.gridY, e.house[0], e.house[1]) <= 1;
}

// Crochet body.human (stepBody.quench) : la soif d'un habitant après une heure. Chez lui, il boit à la cruche ; dehors, elle monte
// (water_goals l'envoie boire). Hors du système (pas de foyer au puits) : comme avant, il boit à ses réserves.
export function quench(s, i, n, e, t) {
  const H = homeOf(s, i, e); if (!H) return t >= 96 ? 0 : t;
  if (t >= HOME.drink && atHome(s, i, n, e) && takeJar(s, H.k, HOME.sip)) { s.events.push({ t: 'water_sip', idx: i, tick: s.tick }); return 0; }
  return Math.min(HOME.cap, t);
}
// Crochet needs.human (stepNeeds.cook) : part du repas que la marmite donne (1 ; HOME.dry sans eau à la maison). La soupe d'un foyer
// se fait une fois par repas : la première bouche servie prend l'eau, les autres mangent de la même marmite.
export function cook(s, i, e, hour) {
  const H = homeOf(s, i, e); if (!H) return 1;
  const T = transientOf(s), C = T.ck || (T.ck = new Map()), now = s.day * 24 + hour, c = C.get(H.k);
  if (c && c[0] === now) return c[1];
  const ok = takeJar(s, H.k, HOME.cook) ? 1 : HOME.dry; C.set(H.k, [now, ok]);
  if (ok < 1) s.events.push({ t: 'water_none', k: H.k, idx: i, tick: s.tick });
  return ok;
}
// Ce que dit l'habitant de l'eau de la maison ('' : rien à en dire).
export function jarLine(s, i) {
  const H = homeOf(s, i); if (!H) return '';
  const v = jarOf(s, H.k);
  return v < 0.5 ? 'Plus une goutte à la maison : il faut aller au puits.' : v < HOME.low ? 'La cruche est presque vide.' : '';
}
