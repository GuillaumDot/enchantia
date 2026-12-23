// www/src/judge.js — Jauger l'autre avant de se battre (pur, 0 DOM/Three/aléa). Plus personne n'attaque « parce qu'il est hostile » :
// chacun pèse ce qu'il vaut, lui et les siens, contre ce que l'autre a l'air de valoir (lame, armure, carrure, blessures qui se voient,
// bande autour de lui), puis ce qu'il y gagne (faim, bourse, territoire, rancune, devoir) et son cran (tempérament, moral, espèce).
// Le temps passé à observer affine l'estimation (o.w de 0 à 1) : l'allure d'abord, le savoir-faire ensuite. Même règle pour tous :
// une bête pour le héros, un brigand pour une recrue, un garde pour une meute. Verdicts : attack (il engage, en s'annonçant), ambush
// (il approche sans se montrer), stand (il se montre et tient sa place : bataille d'ego), pass (il te laisse passer), cold (indifférent),
// shun (il recule, se cache, va chercher de l'aide). Le héros aussi lit l'autre : readOf -> « redoutable », « à ta mesure », « faible ».
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX, ARMOR_MATRIX } from './data_gear.js';
import { getNpc } from './state.js';
import { discLevel, D } from './disciplines.js';
import { traitsOf } from './hero_traits.js';
import { sideOf, isFeud } from './relations.js';
import { beastTemper, isPredator } from './beast_mood.js';
import { faunaOf } from './fauna.js';
import { ask, loadJudgeLinks } from './judge_links.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, B = {}, R = {};
// rayon des alliés comptés, leur poids ; seuils : recul, embuscade, envie brûlante, indifférence, laisser passer, tenir face à un héros immobile, pression
export const JUDGE = Object.freeze({ ally: 6, allyK: 0.7, shun: 0.5, ambush: 1.6, hot: 1.2, cold: 0.2, pass: 0.4, hold: 0.75, holdWant: 0.55, press: 1.25 });
export const READ = Object.freeze([[1.6, 'faible'], [0.9, 'à ta mesure'], [0.55, 'dangereux'], [0, 'redoutable']]);
const SPECIES = [10, 14, 30, 4], ARMED = [1, 1, 0, 0, 0, 0, 1, 0]; // loup, sanglier, ours, cerf ; classes qui se battent : garde, éclaireur, chasseur
const NERVE = { bold: 0.35, hot: 0.25, proud: 0.2, stoic: 0.1, grim: 0.1, loyal: 0.05, curious: -0.05, dreamy: -0.1, wary: -0.15, gentle: -0.2 };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const fighter = (n, e) => !!(n.bitFlags & FL.HOSTILE) || !!ARMED[((e && e.cls) ?? n.primaryDisc) & 7];

// Ce que vaut i au combat, sans ses blessures : espèce et rang (bête) ; allure (arme, armure, carrure) + savoir-faire (humain).
// seen = part du savoir-faire perçue par un observateur (0 = l'allure seule, 1 = tout).
function worth(s, i, n, seen) {
  const e = s.ext[i] || {};
  if (n.bitFlags & FL.BEAST) return ((faunaOf(e) ? faunaOf(e).wit.worth : e.kind ? 6 : SPECIES[n.beastVar & 3]) + (n.level | 0) * 1.5) * (e.boss ? 2 : e.lgd ? 1.7 : 1) * ((n.stage | 0) ? 1 : 0.35);
  const g = e.gear || {}, w = WEAPON_MATRIX[g.weapon] || WEAPON_MATRIX.fists, a = ARMOR_MATRIX[g.armor], age = n.ageLife & 7;
  const look = 4 + w.dmg / 3 + (a ? a.dt * 0.6 + a.dr * 10 : 0) + ((n.bodyFitness | 0) - 100) / 20, force = ask('forceOf', s, i);
  const v = Math.max(1, look) + (Math.max(discLevel(s, i, D.MELEE), discLevel(s, i, D.TIR)) / 4 + (n.level | 0)) * (0.4 + 0.6 * seen) + (force ? (force - 40) / 10 : 0);
  return v * (age < 3 ? 0.4 : age >= 4 ? 0.7 : 1);
}
const limbs = (n) => (n.injuryFlags & 15 ? 0.75 : 1);

// Force réelle de i (ses blessures comprises).
export function mightOf(s, i) {
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) return 0;
  return Math.max(0.5, worth(s, i, n, 1) * limbs(n) * (0.35 + 0.65 * Math.min(1, n.hp / Math.max(1, n.maxHp))));
}

// Ce que t a l'air de valoir aux yeux de quelqu'un qui l'observe depuis w (0..1) : les blessures ne comptent que si elles se voient.
export function seemOf(s, t, w = 0) {
  const n = getNpc(s, t, N); if (!(n.bitFlags & FL.ALIVE)) return 0;
  const F = ask('seenOn', s, t); let hp = 1;
  if (F) { let k = 0; for (const x of F) k += (x.w | 0) * (x.lvl | 0); hp = Math.max(0.35, 1 - k / 60); } // sang, plaies, boiterie (wound_seen.js)
  else if (n.injuryFlags & 32 || n.hp < n.maxHp * 0.5) hp = Math.max(0.35, n.hp / Math.max(1, n.maxHp)); // il saigne, il est pâle
  return Math.max(0.5, worth(s, t, n, Math.max(0, Math.min(1, w))) * limbs(n) * hp);
}

// Les siens autour de (x, y) qui se battraient avec i (meute, bande, garde, recrues), contre ex (exclu). Pondérés par JUDGE.allyK.
export function bandOf(s, i, ex = -1) {
  const n = getNpc(s, i, B), e = s.ext[i] || {}, side = sideOf(s, i, n), x = n.gridX, y = n.gridY, beast = n.bitFlags & FL.BEAST; let v = 0;
  for (let j = 0; j < s.npcCount; j++) {
    if (j === i || j === ex) continue;
    const q = getNpc(s, j, R), f = q.bitFlags;
    if (!(f & FL.ALIVE) || f & (FL.ASLEEP | FL.FLEE) || Math.abs(q.gridX - x) > JUDGE.ally || Math.abs(q.gridY - y) > JUDGE.ally || (q.ageLife & 7) < 3) continue;
    const g = s.ext[j];
    if (beast ? !(f & FL.BEAST) || g === undefined || g.grp !== e.grp || e.grp === undefined : f & FL.BEAST ? !(side === 0 && g && g.tamed) : sideOf(s, j, q) !== side || (side === 1 && !fighter(q, g))) continue;
    v += mightOf(s, j) * JUDGE.allyK;
  }
  return v;
}

// Cran de i : espèce et humeur (bête), métier et tempérament, moral (humain).
export function nerveOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {};
  if (n.bitFlags & FL.BEAST) return (beastTemper(s, i, n) === 2 ? 1 : 0.7) + (e.boss || e.lgd ? 0.5 : 0);
  const v = (n.bitFlags & FL.HOSTILE ? 1 : fighter(n, e) ? 1.15 : 0.6) + (NERVE[traitsOf(s, i).temper.k] || 0) + ((n.moral | 0) - 128) / 320;
  return Math.max(0.2, v);
}

// Ce que i gagnerait à s'en prendre à t : faim et odeur du sang (bête), bourse et proie seule (brigand), devoir (garde, chasseur), rancune.
export function wantOf(s, i, t) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, q = getNpc(s, t, O);
  if ((e.prov | 0) > s.tick || (t === s.playerIdx && isFeud(s, i))) return 1.5; // il vient d'être frappé, ou il en veut au héros
  if (n.bitFlags & FL.BEAST) {
    if (!isPredator(n, e) && (n.beastVar & 3) !== 1) return 0;
    return (n.hunger | 0) / 200 + (beastTemper(s, i, n) === 2 ? 0.3 : 0) + 0.25 * (ask('bloodScent', s, t) | 0) + (q.bitFlags & FL.BEAST && !(q.stage | 0) ? 0.3 : 0) + (wantOf.scent ? wantOf.scent(s, t) : 0); // elle flaire la peur (mettle.js)
  }
  if (n.bitFlags & FL.HOSTILE) { // un brigand vit de la route : la bourse, le tintement, la proie seule
    let v = 0.45 + Math.min(0.5, (q.copper | 0) / 100) + (t === s.playerIdx && s.wt && s.wt.jingle ? 0.2 : 0) + ((n.copper | 0) < 10 ? 0.15 : 0);
    const c = ask('causeOf', s, i); if (c && /rob|racket|raid|theft/.test(c.doing || '')) v += 0.2; // une bande qui rançonne (causes.js)
    if (wantOf.look) v += wantOf.look(s, i, t); // ce qu'il voit : la belle mise qu'il envie, la proie qui tremble (impress_links.js)
    return v;
  }
  return fighter(n, e) && (q.bitFlags & FL.HOSTILE || isPredator(q, s.ext[t])) ? 1 : 0; // garde ou chasseur : son devoir
}

// Le verdict de i sur t. o = { w: analyse 0..1 (défaut 1), hidden: il peut approcher sans être vu }. Objet de retour réutilisé.
const OUT = { k: 'cold', odds: 1, grit: 1, want: 0, nerve: 1, mine: 1, his: 1 };
export function judge(s, i, t, o = {}) {
  loadJudgeLinks();
  const mine = mightOf(s, i) + bandOf(s, i, t), his = seemOf(s, t, o.w ?? 1) + bandOf(s, t, i);
  const odds = mine / Math.max(0.5, his), nerve = nerveOf(s, i), grit = odds * nerve * (judge.mettle ? judge.mettle(s, i, t) : 1), want = wantOf(s, i, t), J = JUDGE; // la peur fait voir l'autre plus fort, la fierté tient bon (mettle.js)
  OUT.mine = mine; OUT.his = his; OUT.odds = odds; OUT.nerve = nerve; OUT.grit = grit; OUT.want = want;
  OUT.k = want >= J.hot && grit >= J.shun ? 'attack' : grit < J.shun ? 'shun' : want < J.cold ? 'cold' : want < J.pass ? 'pass' : grit >= J.ambush ? (o.hidden ? 'ambush' : 'attack') : 'stand';
  const e = s.ext[i]; if (e && e.lgd && /^(pass|cold|shun)$/.test(OUT.k) && beastTemper(s, i, getNpc(s, i, N)) === 2) OUT.k = 'stand'; // une bête légendaire dérangée ne détourne pas les yeux : elle tient sa place
  return OUT;
}
// Bataille d'ego : le héros reste planté là (hold) ou avance sur lui (press). Retourne true si i charge, false s'il cède.
judge.hold = (r) => r.want >= JUDGE.holdWant && r.grit >= JUDGE.hold;
judge.press = (r) => r.grit / JUDGE.press >= 1 || r.want >= JUDGE.hot;

// Ce que le héros (ou tout être a) lit de t : rapport de forces et un mot pour le dire.
export function readOf(s, a, t, w = 0.5) {
  const odds = (mightOf(s, a) + bandOf(s, a, t)) / Math.max(0.5, seemOf(s, t, w) + bandOf(s, t, a));
  return { odds, word: READ.find((r) => odds >= r[0])[1] };
}
export const distOf = (s, a, b) => cheb(getNpc(s, a, N), getNpc(s, b, O));
