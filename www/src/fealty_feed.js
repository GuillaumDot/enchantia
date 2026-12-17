// www/src/fealty_feed.js — Ce qui fait monter ou baisser la fidélité (pur, 0 DOM/Three/aléa). Trois sources, pour le héros comme
// entre habitants : (1) ce que le suzerain fait, retenu par la mémoire du monde (memo.remember.after) : il soigne, sauve, donne, enseigne,
// tient parole (elle monte) ; il bat, vole, ment, trahit sa parole, tue un proche (elle chute) ; et ce qu'on lui voit faire aux autres
// (le pieux ne suit pas un assassin, le hardi admire qui abat la bête) ; (2) ce qui arrive sous ses ordres (écoute des événements) :
// la victoire partagée, les camarades tombés, les coups reçus de sa main, les soins, la faim à la gamelle ; (3) chaque jour, ce que vaut
// sa condition : la solde qui vient ou non, la bande qui mange ou non, un chef plus faible que soi, la colère du bourg envers maire et
// roi, le temps passé ensemble, la cohésion de l'escouade, le regret du métier. Chacun revient doucement vers son naturel (REST).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { traitsOf } from './hero_traits.js';
import { MK, kinOf } from './memo.js';
import { unrestOf } from './unrest.js';
import { cohesion, squadOf } from './squad_bonds.js';
import { FEAL, liegeOf, sway, noteWhy, fyOf, bindTo, seenLiege, alive } from './fealty.js';

const FL = MATH_CAPS.FLAGS, N = {}, H = {}, Q = {};
// Ce qu'un acte du suzerain fait à la fidélité : part de la colonne de sentiment de memo.MK (victime, proche, témoin) et sa raison.
export const FEED = Object.freeze({ b: 0.5, kin: 0.8, see: 0.6, won: 5, fell: 3, hit: 8, care: 8, hunger: 5, unpaid: 6, paid: 2, beast: 8,
  served: 3, bond: 2, regret: 3, gap: 3, town: 0.15, drift: 1, weak: 3, strong: 1, max: 24 });
const WHY_OF = { kill: ['', 'kin_killed', 'cruel'], slay: ['', '', 'brave'], save: ['saved', 'kin_saved', 'brave'], help: ['helped', 'helped', ''], gift: ['gift', '', ''],
  teach: ['taught', '', ''], rob: ['robbed', 'robbed', 'cruel'], theft: ['robbed', 'robbed', ''], beat: ['beaten', 'beaten', 'cruel'], spare: ['spared', '', 'spared'],
  promise: ['kept', '', ''], broke: ['broke', 'broke', ''], kept: ['kept', '', ''], lie: ['lied', '', ''], burn: ['cruel', 'cruel', 'cruel'], avenge: ['kept', 'kept', 'brave'] };
// Naturel de chacun : là où sa fidélité revient, à la longue, sans rien vivre de marquant.
export const REST = Object.freeze({ loyal: 175, stoic: 150, pious: 150, gentle: 145, jovial: 140, hardy: 135, dreamy: 130, bold: 125, curious: 125, thrifty: 120,
  proud: 120, wary: 115, grim: 115, hot: 110, greedy: 105, sly: 95 });
const AMBIT = /^(proud|hot|greedy|sly|bold)$/, ADMIRE = /^(proud|bold|hot)$/;

// Écoute de la mémoire (remember.after) : l'acte m = [jour, genre, auteur, victime, lieu, force, détail, …témoins] touche la fidélité
// de la victime, de ses proches et des témoins dont l'auteur est le suzerain.
export function feedMemo(s, m, w0) {
  const a = m[2], K = MK[m[1]], W = WHY_OF[K && K[0]]; if (a < 0 || !W) return 0;
  const f = Math.min(1, (w0 || K[1]) / K[1]); let k = 0;
  const hit = (i, col, mul, why) => { if (!why || i < 0 || i === a) return; const L = liegeOf(s, i); if (!L || L.j !== a) return; const d = K[col] * mul * f; if (Math.abs(d) >= 1) { sway(s, i, d, why, L); k++; } };
  hit(m[3], 3, FEED.b, W[0]);
  if (m[3] >= 0 && W[1]) for (const j of kinOf(s, m[3])) hit(j, 4, FEED.kin, W[1]);
  for (let z = 7; z < m.length; z++) if (m[z] !== m[3]) hit(m[z], 5, FEED.see, W[2]);
  return k;
}

// Écoute des événements du cœur (s.taps, par fealty_tick) : combats, coups, soins, gamelle, morts dans une bande.
export function feedEvents(s, ev) {
  const F = fyOf(s), me = s.playerIdx; let k = 0;
  for (const e of ev) {
    if (e.t === 'combat_start' && me >= 0) F.cb = { m: squadOf(s).filter((i) => i !== me), fell: 0, won: 0 };
    else if (e.t === 'death') {
      if (F.cb && F.cb.m.includes(e.idx)) F.cb.fell++;
      else if (F.cb && e.by >= 0 && (e.by === me || F.cb.m.includes(e.by))) F.cb.won++;
      const g = s.ext[e.idx] && s.ext[e.idx].grp; if (g !== undefined) (F.gf || (F.gf = {}))[g] = ((F.gf || {})[g] | 0) + 1; // un frère de bande, un loup de la meute tombé
    } else if (e.t === 'combat_end' && F.cb) {
      const C = F.cb; F.cb = null; if (!alive(s, me)) continue;
      for (const i of C.m) { if (!alive(s, i)) continue; const L = liegeOf(s, i); if (!L || L.j !== me) continue; if (C.won) sway(s, i, FEED.won, 'won', L); if (C.fell) sway(s, i, -FEED.fell * Math.min(3, C.fell), 'fell', L); k++; }
    } else if (e.t === 'hit' && e.a >= 0 && e.d >= 0 && e.a !== e.d) { const L = liegeOf(s, e.d); if (L && L.j === e.a) { sway(s, e.d, -FEED.hit, 'beaten', L); k++; } }
    else if (e.t === 'care' && e.a >= 0 && e.d >= 0 && e.a !== e.d) { const L = liegeOf(s, e.d); if (L && L.j === e.a) { sway(s, e.d, FEED.care, 'cared', L); k++; } }
    else if (e.t === 'body' && /^mate_(hunger|thirst)$/.test(e.k)) noteWhy(s, e.idx, 'hungry', -FEED.hunger); // body.js a déjà ôté sa part de fidélité
  }
  return k;
}

// Chaque jour, pour chaque être qui sert quelqu'un : sa condition, le temps, le retour à son naturel. -> nombre d'êtres touchés.
export function stepFealtyDay(s) {
  const me = s.playerIdx, F = fyOf(s), R = s.w && s.w.rk, ctx = { me, hero: me >= 0 ? getNpc(s, me, H) : null, coh: me >= 0 ? cohesion(s) : 0, sq: me >= 0 ? squadOf(s).length : 0, R };
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === me) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    const L = liegeOf(s, i);
    if (seenLiege(s, i, L) && L.k !== 'hero') bindTo(s, i, L); // un nouveau chef, un nouveau capitaine : on repart de zéro, ou presque
    if (!L) continue;
    day(s, i, n, L, ctx); k++;
  }
  F.gf = null;
  return k;
}

function day(s, i, n, L, X) {
  const e = s.ext[i] || {}, beast = !!(n.bitFlags & FL.BEAST), T = beast ? '' : traitsOf(s, i).temper.k, j = L.j, q = getNpc(s, j, Q); let d = 0;
  const go = (v, why) => { if (v) { sway(s, i, v, why, L); d += v; } };
  if (beast) { // la bête : la gamelle, et rien d'autre ne compte
    if (n.hunger > 150) go(-FEED.beast, 'hungry'); else if (n.hunger < 60 && n.loyalty < 200) go(1, 'fed');
    return drift(s, i, n, L, 150, d);
  }
  if (L.k === 'spouse') return d; // le foyer (household.js) fait chaque aube la fidélité du conjoint
  if (L.k === 'hero') {
    if (s.day % 3 === 0 && /^(loyal|stoic|pious)$/.test(T)) go(FEED.served, 'served');
    if (X.sq > 1) { if (X.coh >= 60) go(FEED.bond, 'bond'); else if (X.coh <= 15) go(-FEED.bond, 'bond'); }
    if (e.pf && e.pf[2] >= 45) go(-FEED.regret, 'regret'); // il regrette son métier (mate_past.js)
    if (X.hero && ADMIRE.test(T) && X.hero.esteem >= 170) go(FEED.strong, 'strong');
    if (X.hero && AMBIT.test(T) && n.level >= X.hero.level + 4) go(-FEED.weak, 'weak'); // suivre plus faible que soi lui pèse
  } else if (L.k === 'chief') {
    if (n.hunger > 140) go(-FEED.hunger, 'hungry'); // une bande qui ne mange plus ne tient plus
    if (q.level >= n.level + 2) go(FEED.strong, 'strong'); else if (AMBIT.test(T) && n.level > q.level + 2) go(-FEED.weak, 'weak'); // le lieutenant qui guette la place
    const g = (s.wt && s.wt.fy && s.wt.fy.gf) ? s.wt.fy.gf[e.grp] | 0 : 0; if (g) go(-FEED.fell * Math.min(3, g), 'fell');
  } else if (L.k === 'officer' || (L.k === 'king' && e.unit !== undefined)) {
    const u = X.R && e.unit !== undefined ? X.R.u[e.unit] : null;
    if (u && u.n > 0) go(-FEED.unpaid * Math.min(3, u.n), 'unpaid'); else if (u) go(FEED.paid, 'paid'); // la solde (army.payArmy) : u.n jours sans
  } else if ((L.k === 'mayor' || L.k === 'king') && e.town !== undefined) { // l'habitant et le maire : la colère du bourg fait la fidélité
    const a = unrestOf(s, e.town).a, want = 175 - a * 1.6, gap = Math.round((want - n.loyalty) * FEED.town);
    if (Math.abs(gap) >= 2) go(gap, gap < 0 ? 'angry' : 'content');
    return d;
  }
  return drift(s, i, n, L, REST[T] ?? 128, d);
}
// Sans rien de marquant aujourd'hui, la fidélité revient d'un cran vers son naturel (rest).
function drift(s, i, n, L, rest, d) {
  if (d) return d; const v = getNpc(s, i, N).loyalty, k = v < rest ? FEED.drift : v > rest ? -FEED.drift : 0;
  if (k) sway(s, i, k, '', L);
  return k;
}
