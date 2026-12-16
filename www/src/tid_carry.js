// www/src/tid_carry.js — Ceux qui portent les nouvelles (pur, 0 DOM/Three/aléa). Pas de rumeur qui vole toute seule d'un bourg à l'autre :
// chaque habitant qui voyage (roulier sur sa charrette, cavalier, messager de la garde, éclaireur, chasseur venu en ville, soldat, mendiant,
// compagnon du héros) emporte ce que savait le lieu qu'il quitte, et le raconte au premier lieu habité où il arrive ; il en repart avec ce
// qu'on y sait. Un témoin emporte ce qu'il a vu. Le sac du messager porte aussi les lettres : une lettre ne part qu'avec quelqu'un qui va
// là où elle va (cavalier, charrette), ou de relais en relais avec les messagers de la garde. Tout ceci est transitoire (s.wt.nvc) : après
// un chargement, chacun repart de ce que sait le lieu où il se tient ; seules les lettres en attente sont sauvegardées (s.w.nv.p).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { transientOf } from './climate.js';
import { placeAt } from './repute.js';
import { tidOf, tidById, learn, newsAt } from './tidings.js';
import { CROWN } from './crown.js';
import { gzCarry, gzPick } from './gazette.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const CARRY = Object.freeze({ every: 60, near: 30, keep: 40 }); // minutes entre deux tournées ; un voyageur dans les champs d'un lieu y est déjà ; ids gardés au plus
const memo = (s) => transientOf(s).nvc || (transientOf(s).nvc = { m: new Map(), v: {}, at: -1 });
const howOf = (e) => (e.job === 'carter' ? 'carter' : e.ride ? 'rider' : 'walker');
// Qui peut porter une nouvelle : un humain adulte vivant, pas un brigand, pas le héros (lui la raconte de vive voix : interact_news.js).
export function carrierOk(s, i, n = getNpc(s, i, N)) {
  const e = s.ext[i]; if (!e || i === s.playerIdx) return false;
  const f = n.bitFlags; return !!(f & FL.ALIVE) && !(f & (FL.BEAST | FL.HOSTILE | FL.PRISON | FL.GHOST)) && n.faction === 1 && (n.ageLife & 7) >= 3;
}
const ver = (s, p) => memo(s).v[p] | 0;
learnVersion.on = false;
function learnVersion(s, t, p) { const M = memo(s); M.v[p] = (M.v[p] | 0) + 1; } // un lieu qui apprend : ceux qui y sont l'apprennent aussi

// Le porteur i sait aussi la nouvelle id (témoin, compagnon qui a vu le haut fait du héros).
export function give(s, i, id) { const M = memo(s); let m = M.m.get(i); if (!m) { m = { p: -2, s: new Set(), l: [], v: -1, g: 0 }; M.m.set(i, m); } m.s.add(id); return m; }
export const carried = (s, i) => { const m = memo(s).m.get(i); return m ? [...m.s] : []; };

// Une tournée (toutes les CARRY.every minutes de jeu) : qui est arrivé dans un lieu y raconte ce qu'il porte, et en repart chargé.
export function stepCarry(s, clk) {
  if (!clk || s.minute % CARRY.every) return 0;
  const M = memo(s), T = tidOf(s), cache = {}; let told = 0;
  if (!learnVersion.on) { learn.on(learnVersion); learnVersion.on = true; }
  const ids = (p) => cache[p] || (cache[p] = newsAt(s, p).map((x) => x.t.i));
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N); if (!carrierOk(s, i, n)) { if (M.m.has(i) && !(n.bitFlags & FL.ALIVE)) M.m.delete(i); continue; }
    const e = s.ext[i], p = placeAt(n.gridX, n.gridY); let m = M.m.get(i);
    if (!m) { if (p < 0) continue; m = { p, s: new Set(ids(p)), l: [], v: ver(s, p), g: gzPick(s, p) }; M.m.set(i, m); continue; } // premier regard : il sait ce que sait son lieu
    if (p < 0) continue; // sur la route, dans les bois : il ne raconte rien à personne
    if (p === m.p) { if (m.v !== ver(s, p)) { for (const id of ids(p)) m.s.add(id); m.v = ver(s, p); } if (!m.l.length) pickLetters(s, T, i, e, p, m); continue; } // il est resté : il apprend ce qui arrive
    const how = howOf(e); told += dropLetters(s, T, i, p, m) + gzCarry(s, m, p); // il arrive : les lettres, la Gazette, puis ce qu'il raconte
    for (const id of m.s) { const t = tidById(s, id); if (!t) m.s.delete(id); else if (learn(s, t, p, how)) told++; }
    for (const id of ids(p)) m.s.add(id); // et il apprend ce qu'on sait ici
    if (m.s.size > CARRY.keep) m.s = new Set([...m.s].slice(-CARRY.keep));
    m.p = p; m.v = ver(s, p); m.g = Math.max(m.g, gzPick(s, p)); pickLetters(s, T, i, e, p, m);
  }
  return told;
}

// Lettres : [id, de, pour, porteur (-1 : attend), jour]. Une plume du lieu écrit à la capitale ce qui est grave, et aux voisins l'avis de recherche.
export function post(s, id, from, to) {
  const T = tidOf(s); if (from === to || from < 0 || to < 0 || T.p.some((l) => l[0] === id && l[2] === to)) return false;
  T.p.push([id, from, to, -1, s.day]); if (T.p.length > 24) T.p.shift(); return true;
}
const destOf = (s, e) => (e.ride ? (e.ride[4] ? e.town : e.ride[3]) : e.job === 'carter' ? cartTo(s, e.cart) : -9);
const cartTo = (s, id) => { const c = ((s.w && s.w.carts) || []).find((q) => q.id === id); return c && c.to !== undefined ? c.to : -9; };
function pickLetters(s, T, i, e, p, m) { // le sac : ce qui va là où il va ; le messager de la garde prend tout (il relaie)
  const dst = destOf(s, e), msg = e.ride && e.cls === 0;
  for (const l of T.p) if (l[1] === p && l[3] === -1 && (l[2] === dst || msg)) { l[3] = i; m.l.push(l); }
}
function dropLetters(s, T, i, p, m) { // arrivé : les lettres pour ici sont lues ; les autres attendent ici le messager suivant, sauf celles qu'il garde pour sa route
  let n = 0; const dst = destOf(s, s.ext[i] || {});
  for (const l of m.l.splice(0)) {
    const t = tidById(s, l[0]), j = T.p.indexOf(l); if (!t || j < 0) continue;
    if (l[2] === p) { T.p.splice(j, 1); if (learn(s, t, p, 'letter')) n++; }
    else if (l[2] === dst) m.l.push(l); else { l[1] = p; l[3] = -1; } // relais
  }
  return n;
}
// Où le cavalier du lieu `town` devrait aller pour porter le courrier en attente (riders.js) : id du lieu, ou -1.
export function postWant(s, town) { const l = (tidOf(s).p || []).find((q) => q[1] === town && q[3] === -1); return l ? l[2] : -1; }
// Une plume (scribes.js) écrit ce que le lieu vient d'apprendre de grave : au roi, et l'avis de recherche aux bourgs voisins.
export function writeLetters(s, t, p, near = []) {
  let n = 0; if (t.lv < 2) return n;
  if (p !== CROWN.seat && t.kn[CROWN.seat] === undefined && post(s, t.i, p, CROWN.seat)) n++;
  for (const q of near) if (t.kn[q] === undefined && post(s, t.i, p, q)) n++;
  return n;
}
