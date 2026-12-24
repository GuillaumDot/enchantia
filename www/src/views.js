// www/src/views.js — Les avis de chacun (pur, 0 DOM/Three/aléa). Chaque habitant pense quelque chose du roi, du guet, des marchands, du
// temple, de la taverne, des étrangers, de son ouvrage, de son bourg et du héros, et il sait pourquoi. L'avis se forge pendant la partie :
// ce qu'il a (bourse, maison, grenier du bourg), ce qu'il fait (métier, années, fatigue, verres), ce qu'il voit (les souvenirs qu'il
// garde, memo.js : vols, meurtres, secours, leçons) et ce qu'on lui dit en causant (views_talk.js). Une part se lit dans l'état à chaque
// fois (base), l'autre s'apprend et reste : ext.vw = [sujet, écart, raison, …] (4 sujets au plus, ±6, s'efface d'un cran par semaine).
// Les avis sur les gens : affOf (mind_will.js : sang, voisinage, métier, services, souvenirs) avec sa raison la plus forte (personView).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { traitsOf } from './hero_traits.js';
import { storyOf } from './npc_story.js';
import { tradeOf } from './livelihood.js';
import { townOf } from './economy.js';
import { illOf } from './body.js';
import { standing } from './repute.js';
import { ask } from './talk_links.js';
import { MK, holds, heldBy, kinOf } from './memo.js';
import { affOf } from './mind_will.js';
import { opinionOf, bondOf } from './npc_bonds.js';

const FL = MATH_CAPS.FLAGS, N = {}, A = {}, B = {};
export const VIEW = Object.freeze(['king', 'guard', 'trade', 'gods', 'inn', 'strange', 'work', 'town', 'hero']); // ordre figé : l'indice est sauvegardé (ext.vw)
export const VT = Object.freeze(Object.fromEntries(VIEW.map((k, j) => [k, j])));
export const VWHY = Object.freeze(['heard', 'tax', 'hunger', 'pay', 'rich', 'poor', 'anger', 'loyal', 'temper', 'band', 'serf', 'role', 'safe', 'robbed', 'abuse',
  'saved', 'prices', 'sell', 'mourn', 'faith', 'sick', 'drink', 'study', 'came', 'crime', 'kind', 'skill', 'tired', 'idle', 'born', 'plight', 'want', 'cold', 'outlaw',
  'hard', 'fame', 'shame', 'novice', 'clients', 'taught', 'fed']); // ordre figé (sauvegardé) : ajouter en fin
export const VW = Object.freeze(Object.fromEntries(VWHY.map((k, j) => [k, j])));
export const VIEWS = Object.freeze({ max: 9, learn: 6, heard: 3, keep: 4, fade: 7, hungry: 170, drunk: 60, tired: 200, rich: 90, poor: 8 });
const OUT = /^(bandit|raider_bow|cultist|warlord)$/;
const clamp = (v, m) => Math.max(-m, Math.min(m, Math.round(v)));
const alive = (s, j) => j != null && j >= 0 && j < s.npcCount && !!(getNpc(s, j, B).bitFlags & FL.ALIVE);

// Ce que l'habitant i est, a et fait, lu dans l'état : { n, e, role, tr, tm, st, T, rich, poor }.
function ctxOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, role = npcRole(n, e), T = e.town !== undefined && e.town < 100 ? townOf(s, e.town) : null;
  return { n, e, role, tr: tradeOf(s, i, n, e), tm: traitsOf(s, i).temper.k, st: storyOf(s, i), T, rich: n.copper >= VIEWS.rich, poor: n.copper <= VIEWS.poor };
}
const mourning = (s, e) => [e.spouse, ...(e.children || []), ...(e.parents || [])].some((j) => j != null && j >= 0 && j < s.npcCount && !alive(s, j));

// La part lue dans l'état : [[poids, raison], …] pour le sujet t.
export function baseOf(s, i, t, c = ctxOf(s, i)) {
  const { n, e, role, tr, tm, st, T } = c, P = [], add = (w, why) => { if (w) P.push([w, VW[why]]); };
  const R = s.w && s.w.rk, out = OUT.test(role), pl = e.town === undefined || !(t < 2 || t === 7) ? null : c.pl === undefined ? (c.pl = ask('townPlight', s, e.town)) : c.pl, band = pl && pl.some((p) => p.kind === 'band');
  const temp = (map) => add(map[tm] | 0, 'temper');
  if (t === 0) { // le roi
    if (R) add((2 - R.tax) * 2, 'tax');
    if (T && T.want >= 2) add(-2, 'want'); if (n.hunger > VIEWS.hungry) add(-1, 'hunger');
    if (tr === 'soldier' || e.unit !== undefined) add(3, 'pay'); if (/^(court|mayor)$/.test(tr) || e.job === 'king') add(5, 'role');
    if (c.rich) add(1, 'rich'); if (c.poor && !out) add(-2, 'poor');
    const u = e.town !== undefined ? ask('unrestOf', s, e.town) : null; if (u && u.st) add(-2 * u.st, 'anger');
    if (st && /^(serf|deserter|poacher)$/.test(st.before)) add(-2, 'serf'); if (out) add(-4, 'outlaw'); if (band) add(-1, 'band');
    temp({ loyal: 3, proud: 1, hot: -1, sly: -1 });
  } else if (t === 1) { // le guet
    if (tr === 'watch' || role === 'guard' || e.unit !== undefined) add(5, 'role'); if (out) add(-6, 'outlaw');
    if (st && /^(deserter|poacher|orphan)$/.test(st.before)) add(-2, 'serf');
    if (e.town !== undefined && !out) { if (band || (pl && pl.length)) add(-2, 'band'); else add(1, 'safe'); }
    temp({ wary: 2, loyal: 1, hot: -1, sly: -2, proud: -1 });
  } else if (t === 2) { // les marchands, les prix
    if (/^(merchant|innkeeper)$/.test(tr) || role === 'merchant') add(4, 'sell');
    if (T && T.want >= 1) add(c.poor ? -3 : -1, 'prices'); if (c.poor) add(-1, 'poor'); if (c.rich) add(1, 'rich');
    if (st && st.before === 'peddler') add(2, 'came'); temp({ thrifty: -2, greedy: 2, sly: 1, curious: 1, grim: -1 });
  } else if (t === 3) { // le temple, les dieux
    if (tr === 'priest' || role === 'priest') add(6, 'role'); if (tm === 'pious') add(4, 'faith');
    if (mourning(s, e)) add(tm === 'pious' ? 1 : -3, 'mourn'); if (illOf(n).sev >= 2) add(-1, 'sick');
    if (st && st.before === 'novice') add(-3, 'novice'); if (/^(scholar|mage)$/.test(tr) || role === 'scholar') add(-2, 'study');
    temp({ sly: -1, hot: -1, gentle: 1, loyal: 1 });
  } else if (t === 4) { // la taverne
    if (tr === 'innkeeper') add(6, 'sell'); if (n.intox > 40) add(2, 'drink');
    if (tm === 'pious') add(-3, 'faith'); if (c.poor) add(-1, 'poor');
    temp({ jovial: 3, greedy: 2, curious: 1, thrifty: -2, grim: -1, stoic: -1 });
  } else if (t === 5) { // les étrangers
    if (st && st.came) add(2, 'came'); if (/^(merchant|innkeeper)$/.test(tr)) add(2, 'clients');
    const sd = e.town !== undefined ? standing(s, e.town) : ''; if (sd === 'feared' || sd === 'hated') add(-2, 'shame'); else if (sd === 'honored') add(2, 'fame');
    temp({ wary: -3, curious: 3, jovial: 2, gentle: 1, proud: -1, hot: -1, grim: -1 });
  } else if (t === 6) { // son ouvrage
    if (tr === 'beggar' || role === 'beggar') add(-5, 'idle');
    else { if (st && st.years >= 15) add(2, 'skill'); if (n.fatigue > VIEWS.tired) add(-2, 'tired'); if (/^(miner|logger|mason|peasant)$/.test(tr) || /^(hewer|timberman|putter|sorter|galibot)$/.test(tr)) add(-1, 'hard');
      if (/^(priest|mage|innkeeper|merchant|smith|herbalist)$/.test(tr)) add(1, 'skill'); if (c.rich) add(2, 'rich'); if (c.poor) add(-2, 'poor'); }
    if (e.ap) add(1, 'taught'); temp({ hardy: 1, proud: 1, dreamy: -1, jovial: 1, grim: -1 });
  } else if (t === 7) { // son bourg
    if (st && !st.came && st.home >= 0) add(3, 'born'); else if (st && /^(ruined|outlaw|road)$/.test(st.why)) add(2, 'came');
    if (T && T.want >= 2) add(-2, 'want'); if (T && T.cold >= 2) add(-2, 'cold'); if (pl && pl.some((p) => p.harm >= 2)) add(-2, 'plight');
    if (mourning(s, e)) add(-1, 'mourn'); if (c.rich) add(1, 'rich'); temp({ loyal: 2, gentle: 1, dreamy: -1, curious: -1 });
  }
  return P;
}

// Ce qu'il a appris et qui reste : [[écart, raison], …] pour le sujet t (ext.vw).
const learnt = (e, t) => { const L = e && e.vw, out = []; if (L) for (let k = 0; k < L.length; k += 3) if (L[k] === t) out.push([L[k + 1], L[k + 2]]); return out; };

// L'avis de i sur le sujet t : { t, v (-9..9), why (raison la plus forte), parts }. t = 8 : le héros (ext.op, et ce qu'il en a vu).
export function viewOf(s, i, t, c) {
  if (t === VT.hero) return heroView(s, i);
  const P = baseOf(s, i, t, c).concat(learnt(s.ext[i], t)); let v = 0, best = null;
  for (const p of P) { v += p[0]; if (!best || Math.abs(p[0]) > Math.abs(best[0]) || (Math.abs(p[0]) === Math.abs(best[0]) && Math.sign(p[0]) === Math.sign(v))) best = p; }
  v = clamp(v, VIEWS.max); if (best && Math.sign(best[0]) !== Math.sign(v)) best = P.filter((p) => Math.sign(p[0]) === Math.sign(v)).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))[0] || best;
  return { t, v, why: best ? VWHY[best[1]] : '', parts: P };
}
// Tous ses avis (sans le héros), du plus tranché au plus tiède.
export function viewsOf(s, i) { const c = ctxOf(s, i), out = []; for (let t = 0; t < VT.hero; t++) out.push(viewOf(s, i, t, c)); return out.sort((a, b) => Math.abs(b.v) - Math.abs(a.v)); }

// L'avis sur le héros : son opinion (ext.op) ramenée à -9..9, et pourquoi (ce qu'il a vu le héros faire, sinon la rumeur du bourg).
export function heroView(s, i) {
  const me = s.playerIdx, e = s.ext[i] || {}; if (me < 0) return { t: VT.hero, v: 0, why: 'unknown', parts: [] };
  const v = clamp(opinionOf(s, i) / 11, VIEWS.max), m = heldBy(s, i, (x) => x[2] === me)[0];
  const why = m ? 'saw:' + MK[m[1]][0] : e.op === undefined ? 'unknown' : e.town !== undefined && /^(honored|feared|hated|liked|disliked)$/.test(standing(s, e.town)) ? 'rumor' : 'met';
  return { t: VT.hero, v, why, parts: [], m };
}

// Ce qu'il retient et garde : l'écart d sur le sujet t, pour la raison why (4 sujets au plus ; le plus tiède cède sa place).
export function learnView(s, i, t, d, why) {
  if (t < 0 || t >= VT.hero || !d || i < 0 || i === s.playerIdx) return 0;
  const e = s.ext[i] || (s.ext[i] = {}), L = e.vw || (e.vw = []), w = typeof why === 'number' ? why : VW[why] | 0; let k = L.indexOf(t);
  while (k >= 0 && k % 3) k = L.indexOf(t, k + 1);
  if (k < 0) { if (L.length >= VIEWS.keep * 3) { let lo = 0; for (let j = 3; j < L.length; j += 3) if (Math.abs(L[j + 1]) < Math.abs(L[lo + 1])) lo = j; if (Math.abs(L[lo + 1]) > Math.abs(d)) return 0; L.splice(lo, 3); } L.push(t, 0, w); k = L.length - 3; }
  if (w !== VW.heard || L[k + 2] === VW.heard || !L[k + 1]) L[k + 2] = w; // ce qu'on a vécu pèse plus que ce qu'on a entendu dire, et garde sa raison
  L[k + 1] = clamp(L[k + 1] + d, L[k + 2] === VW.heard ? VIEWS.heard : VIEWS.learn);
  if (!L[k + 1]) L.splice(k, 3); if (!L.length) delete e.vw;
  return 1;
}

// Ce que i pense de j (un habitant) : { v (-100..100), why } ; why = 'kin', 'saw:<genre>' (ce qu'il l'a vu faire), 'rival', 'trade',
// 'envy', 'friend', 'neighbour', 'stranger'. m : le souvenir qui pèse.
export function personView(s, i, j) {
  const v = affOf(s, i, j), ei = s.ext[i] || {}, ej = s.ext[j] || {};
  if (ei.spouse === j || ej.spouse === i || kinOf(s, i).includes(j)) return { v, why: 'kin' };
  const m = heldBy(s, i, (x) => x[2] === j && MK[x[1]] && Math.abs(MK[x[1]][holds(s, i, x) === 'b' ? 3 : 5]) >= 4)[0];
  if (m) return { v, why: 'saw:' + MK[m[1]][0], m };
  const b = bondOf(s, i, j); if (b === 'rival') return { v, why: 'rival' };
  if (ei.town !== undefined && ei.town === ej.town && v < 0) {
    if (tradeOf(s, i) === tradeOf(s, j) && !/^(home|child|site)$/.test(tradeOf(s, i))) return { v, why: 'trade' };
    if (getNpc(s, j, A).copper > getNpc(s, i, B).copper * 4 + 40) return { v, why: 'envy' };
  }
  return { v, why: b === 'friend' && v > 0 ? 'friend' : b === 'stranger' ? 'stranger' : 'neighbour' };
}
viewOf.ctx = ctxOf;
