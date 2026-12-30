// www/src/unease.js — Ce que les gens pensent de ce qu'ils voient (pur, 0 DOM/Three/aléa). Une lame tirée hors de propos, un cercle
// tracé d'avance, une torche allumée là où elle n'a rien à faire : chaque habitant éveillé qui le voit réagit selon qui il est.
// Le garde somme de rengainer, puis tire à son tour et, si l'on s'obstine, l'acte est rapporté (repute.commit : désordre, sacrilège
// au temple). Le prêtre gronde chez lui et supplie ailleurs ; l'enfant se cache ; le lettré fixe le cercle ; le marchand recule.
// Les autres suivent leur tempérament (hero_traits.js) et le rapport de forces (judge.js) : le téméraire armé tire aussi ou se moque,
// le méfiant s'éloigne, le doux s'enfuit à l'abri, le pieux prie, le curieux regarde, l'ami demande ce qui se passe, l'ennemi juré
// dégaine. La même règle vaut quand c'est un habitant qui brandit (lame tirée par choix, brigand sur le point de frapper).
// Une fois par minute de jeu, hors combat, autour du héros. Événement 'unease' { by, idx, k, why, lvl } lu par carry_fx.js (répliques,
// gestes, regards). État transitoire s.uns = { cd: { 'témoin|auteur|quoi': tick }, warn: { 'auteur|quoi': [sommations, tick, rapporté] }, log: [[tick, témoin, auteur, réaction, quoi]] }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { witnesses, commit } from './repute.js';
import { addOpinion, opinionOf } from './npc_bonds.js';
import { traitsOf } from './hero_traits.js';
import { judge } from './judge.js';
import { npcRole } from './npc_look.js';
import { litOf } from './light.js';
import { wieldWhy, setWield, bladeOf, WIELD } from './wield.js';
import { riteReady } from './rite_ready.js';
import { placeOf, BLADE, RITE_LVL, oddTorch, isSacred } from './odd_place.js';
import { REACT } from './npc_react.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, P = {}, PL = {};
export const UNEASE = Object.freeze({ near: 24, cool: 300, warnT: 50, law: 100, warn: 2, brave: 1.25, coward: 0.5, friend: 30, foe: -50 }); // ticks : 30 min avant de réagir de nouveau, 5 min entre deux sommations, 10 min avant le rapport
// Réactions : eye regarde fixement, warn somme de cesser, scold gronde, plead supplie, back recule, flee fuit à l'abri, hide se cache,
// draw tire son arme, mock se moque, ask demande ce qui se passe, pray prie. Effet sur le moral et l'opinion (envers le héros).
export const UN_FX = Object.freeze({ eye: [0, 0], warn: [0, -1], scold: [0, -3], plead: [-2, -1], back: [-4, -2], flee: [-10, -4], hide: [-8, -2], draw: [-2, -5], mock: [0, -1], ask: [0, 0], pray: [2, -1] });
const BRAVE = /^(bold|hot|proud)$/, SHARP = /^(wary|sly)$/, CALM = /^(stoic|grim|hardy)$/, SOFT = /^(gentle|dreamy|pious)$/;
const U = (s) => s.uns || (s.uns = { cd: {}, warn: {}, log: [] });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const isLaw = (n, e, role) => role === 'guard' || role === 'king' || role === 'soldier' || ((e.cls ?? n.primaryDisc) & 7) === 0;

// Ce que montre l'être i là où il est : [{ why: blade|rite|torch, lvl 1..3, line }] (vide si rien ne choque).
export function showsOf(s, i, P0 = null) {
  const n = getNpc(s, i, O), out = [];
  if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST) return out;
  const Pl = P0 || placeOf(s, n.gridX, n.gridY, P), w = wieldWhy(s, i);
  const lw = showsOf.law || ((a, b, c, l) => l); // la loi du bourg rend une lame ou un cercle plus ou moins grave (law_watch.lawShows)
  if (w === 'own' || w === 'threat') { const l = w === 'threat' ? Math.max(2, BLADE[Pl.k] | 0) : lw(s, 'blade', Pl, BLADE[Pl.k] | 0); if (l) out.push({ why: 'blade', lvl: l, line: w === 'threat' ? 'blade_threat' : 'blade_' + Pl.k }); }
  if (riteReady(s, i) || (s.wt && s.wt.spl && s.wt.spl[i] > s.tick)) { const l = lw(s, 'rite', Pl, RITE_LVL[Pl.k] | 0); if (l) out.push({ why: 'rite', lvl: l, line: isSacred(Pl.k) ? 'rite_holy' : 'rite' }); }
  if (((s.ext[i] || {}).mrq || 0) >= 3 && Pl.k !== 'wild' && Pl.k !== 'lair' && Pl.k !== 'road') out.push({ why: 'rite', lvl: 1, line: 'mark' }); // les veines noires de la Nuit (mage_order.js)
  if (litOf(s, i)) { const t = oddTorch(s, n.gridX, n.gridY, Pl); if (t) out.push({ why: 'torch', lvl: t.lvl, line: t.why }); }
  return out;
}

// Comment le témoin w réagit à ce que montre i (sh = une entrée de showsOf). Rend une clé de UN_FX.
export function reactionOf(s, w, i, sh, Pl = null) {
  const n = getNpc(s, w, N), e = s.ext[w] || {}, role = npcRole(n, e), T = traitsOf(s, w).temper.k, hero = i === s.playerIdx;
  const op = hero ? opinionOf(s, w) : 0, armed = !!bladeOf(s, w), k = Pl ? Pl.k : '';
  if ((n.ageLife & 7) < 3) return sh.lvl >= 2 || sh.why === 'rite' ? 'hide' : 'eye';
  if (sh.line === 'torch_hay') return 'warn'; // une flamme près du foin : tout le monde crie
  if (isLaw(n, e, role)) return sh.why === 'torch' ? (sh.lvl >= 2 ? 'warn' : 'eye') : sh.lvl >= 2 || sh.line === 'blade_threat' ? 'warn' : 'eye';
  if (role === 'priest') return isSacred(k) ? 'scold' : sh.why === 'rite' ? 'pray' : sh.why === 'blade' ? 'plead' : 'eye';
  if (hero && op <= UNEASE.foe && armed && sh.why !== 'torch') return 'draw';
  if (hero && op >= UNEASE.friend && sh.why !== 'torch') return 'ask';
  if (sh.why === 'torch') return T === 'pious' && isSacred(k) ? 'scold' : /^(jovial|curious|hot|bold|proud)$/.test(T) ? 'mock' : 'eye';
  if (role === 'scholar' && sh.why === 'rite') return 'eye';
  const J = sh.lvl >= 2 ? judge(s, w, i) : null, grit = J ? J.grit : 1;
  if (J && grit < UNEASE.coward) return 'flee';
  if (role === 'merchant') return 'back';
  if (sh.why === 'rite') return T === 'pious' ? 'pray' : SOFT.test(T) || SHARP.test(T) ? (sh.lvl >= 3 ? 'flee' : 'back') : T === 'curious' || CALM.test(T) ? 'eye' : 'back';
  if (BRAVE.test(T)) return armed && grit >= UNEASE.brave && sh.lvl >= 2 ? 'draw' : sh.lvl <= 1 ? 'mock' : 'eye';
  if (SHARP.test(T) || SOFT.test(T)) return sh.lvl >= 2 ? 'flee' : 'back';
  if (CALM.test(T)) return sh.lvl >= 3 ? 'back' : 'eye';
  return sh.lvl >= 3 ? 'back' : 'eye'; // curieux, jovial, loyal, gourmand, économe : on regarde d'abord
}

// Applique la réaction k du témoin w : moral, opinion, abri, lame tirée en réponse. Rend k.
export function applyUnease(s, w, i, sh, k) {
  const n = getNpc(s, w, N), fx = UN_FX[k] || UN_FX.eye;
  if (fx[0]) setNpc(s, w, { moral: Math.max(0, Math.min(255, n.moral + fx[0])) });
  if (fx[1] && i === s.playerIdx) addOpinion(s, w, fx[1]);
  if (k === 'flee' || k === 'hide') { const R = s.react || (s.react = {}); if (!R[w] || R[w].act !== 'engage') R[w] = { act: 'shelter', t: s.tick + REACT.shelterT }; }
  if (k === 'draw') setWield(s, w, 1, 'answer', WIELD.answer);
  return k;
}

// Le garde a sommé : à la deuxième sommation il tire ; si l'on s'obstine encore (10 min), l'acte part à la justice (héros seulement).
function law(s, w, i, sh, Pl, wit) {
  const key = i + '|' + sh.why, W = U(s).warn, c = W[key] || (W[key] = [0, s.tick, 0]);
  c[0]++;
  if (c[0] >= UNEASE.warn && bladeOf(s, w)) setWield(s, w, 1, 'answer', WIELD.answer);
  if (i !== s.playerIdx || sh.why === 'torch' || c[2] || s.tick - c[1] < UNEASE.law) return;
  c[2] = 1; const n = getNpc(s, i, O);
  commit(s, sh.why !== 'rite' ? 'disorder' : isSacred(Pl.k) ? 'sacrilege' : showsOf.law ? 'sorcery' : 'disorder', n.gridX, n.gridY, { wit, town: Pl.town }); // la sorcellerie a sa loi (laws.js)
}

// Une fois par minute de jeu (sim_core) : qui montre quoi près du héros, et qui le voit. Rend le nombre de réactions.
export function stepUnease(s, clk) {
  if (!clk || s.combat || s.playerIdx < 0) return 0;
  const S = U(s), p = getNpc(s, s.playerIdx, PL), who = [s.playerIdx];
  for (const k in S.cd) if (S.cd[k] <= s.tick) delete S.cd[k];
  if (S.log.length > 24) S.log.splice(0, S.log.length - 24);
  for (const k in (s.wld && s.wld.d) || {}) who.push(+k);
  for (const k in s.rite || {}) who.push(+k); for (const k in (s.wt && s.wt.spl) || {}) if (s.wt.spl[k] > s.tick) who.push(+k); else delete s.wt.spl[k]; // un sort vient d'être lancé (spell_out.js)
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.lit > s.tick) who.push(i); }
  let total = 0; const done = new Set();
  for (const i of who) {
    if (done.has(i)) continue; done.add(i);
    const n = getNpc(s, i, O); if (cheb(n, p) > UNEASE.near) continue;
    const Pl = placeOf(s, n.gridX, n.gridY, {}), shows = showsOf(s, i, Pl);
    for (const key in S.warn) if (+key.split('|')[0] === i && !shows.some((h) => key === i + '|' + h.why)) delete S.warn[key]; // rengainé : on oublie la sommation
    if (!shows.length) continue;
    const wit = witnesses(s, n.gridX, n.gridY, i);
    for (const sh of shows) {
      let m = 0;
      for (const w of wit) {
        const ck = w + '|' + i + '|' + sh.why; if (S.cd[ck] > s.tick) continue;
        const k0 = reactionOf(s, w, i, sh, Pl); if (k0 !== 'warn' && sh.why === 'blade' && wieldWhy(s, w) === 'answer') continue; // il a déjà répondu, lame au clair
        const k = applyUnease(s, w, i, sh, k0);
        if (k === 'warn' && sh.why !== 'torch') law(s, w, i, sh, Pl, wit);
        S.cd[ck] = s.tick + (k === 'warn' ? UNEASE.warnT : UNEASE.cool); m++;
        s.events.push({ t: 'unease', by: w, idx: i, k, why: sh.line, lvl: sh.lvl, tick: s.tick }); S.log.push([s.tick, w, i, k, sh.line]); // le rendu lit S.log (carry_fx.js)
      }
      total += m;
    }
  }
  return total;
}
