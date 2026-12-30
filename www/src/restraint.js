// www/src/restraint.js — Le plus fort n'a pas toujours envie de se battre (pur, 0 DOM/Three/aléa). Au combat, chacun choisit sa manière
// contre celui qu'il affronte, d'après judge.js (rapport de forces, envie) et son tempérament : sérieux ; épargner (il esquive, lève sa
// garde et raisonne : « Range ça, tu vas te faire mal ») ; se moquer (il nargue, pousse, fait trébucher, sans chercher à tuer) ; se
// jouer (tours du Cercle s'il les connaît : éblouir, faire sauter l'arme, geler les pieds, faire danser des flammes) ; intimider (bête
// repue plus forte : grondement, fausse charge). En face, chacun a un cran (cb.nv, 1 au départ) que les mots, les moqueries et les tours
// usent : à zéro il cède (il baisse les armes et sort du combat ; le héros, lui, tremble et perd des PA). Le plus fort s'échauffe à chaque
// coup reçu (cb.rs[i].ang) : « Assez joué ! » et il devient sérieux ; au bout de quelques tours sans être inquiété, il tourne le dos.
// Même règle pour tous : le héros a « Parler » au combat (combat_talk.js). État transitoire dans s.combat (rs, nv) ; rien n'est sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { traitsOf } from './hero_traits.js';
import { discLevel, D } from './disciplines.js';
import { judge, nerveOf, mightOf, seemOf } from './judge.js';
import { isPredator } from './beast_mood.js';
import { tameKind } from './fauna.js';
import { inParty, sideOf, isFeud, foes, REL, SIDE } from './relations.js';
import { opinionOf, TONE } from './npc_bonds.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
// trop faible pour lui (rapport de forces, les siens compris), pour une bête ; alone : et lui-même plus fort, sans compter sa bande ; portée de voix ; usure du cran ; colère par part de PV perdue, par tour ;
// tours de retenue avant de tourner le dos ; seuil de PV qui rend sérieux ; Cercle pour les tours ; cran rendu au héros après un frisson
export const RESTRAIN = Object.freeze({ weak: 2.2, beast: 2.5, voice: 4, wear: Object.freeze({ reason: 0.3, mock: 0.25, trick: 0.35, bluff: 0.4 }),
  alone: 1.4, hurt: 3, wane: 0.12, turns: 4, serious: 0.6, magic: 25, shaken: 2, regain: 0.5 });
const SPARE = { gentle: 1, pious: 1, loyal: 1, wary: 1, thrifty: 1, stoic: 1, hardy: 1, curious: 1, dreamy: 1 };
const MOCK = { proud: 1, hot: 1, jovial: 1, greedy: 1, bold: 1, sly: 1 };
const TOY = { sly: 1, curious: 1, dreamy: 1, proud: 1, jovial: 1 };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// La manière de i contre t : 'serious' | 'spare' | 'mock' | 'toy' | 'bluff'. Le héros et les siens décident eux-mêmes (serious).
export function stanceOf(s, i, t) {
  if (i === s.playerIdx || inParty(s, i) || t < 0 || foes.enemy(s, i, t)) return 'serious';
  const n = getNpc(s, i, N), e = s.ext[i] || {}, r = judge(s, i, t);
  if (n.bitFlags & FL.BEAST) return !tameKind(e) && !e.boss && !e.lgd && r.odds >= RESTRAIN.beast && (n.hunger | 0) <= 200 && (isPredator(n, e) || (n.beastVar & 3) === 1) ? 'bluff' : 'serious'; // repue : elle gronde et charge pour rire ; affamée, elle mange
  if (r.odds < RESTRAIN.weak || mightOf(s, i) / Math.max(0.5, seemOf(s, t, 1)) < RESTRAIN.alone || (t === s.playerIdx && isFeud(s, i) && opinionOf(s, i) <= TONE.fear)) return 'serious'; // à sa mesure, ou une vieille haine
  const tk = traitsOf(s, i).temper.k, warm = t === s.playerIdx && opinionOf(s, i) >= TONE.warm, duty = sideOf(s, i, n) === SIDE.TOWN;
  if (warm || (duty && !MOCK[tk])) return 'spare'; // un ami, ou un garde qui fait son devoir : on raisonne
  if (TOY[tk] && discLevel(s, i, D.CERCLE) >= RESTRAIN.magic) return 'toy';
  return MOCK[tk] ? 'mock' : SPARE[tk] ? 'spare' : 'serious'; // grim, pious... : le sinistre ne joue pas
}

// Cran restant de i (0..1) et usure : f = rapport de forces de celui qui parle / cran de i. Retourne le cran restant.
export const nerveLeft = (s, i) => { const cb = s.combat; return cb && cb.nv && cb.nv[i] !== undefined ? cb.nv[i] : 1; };
export function wear(s, i, k, odds) {
  const cb = s.combat; if (!cb) return 1; const nv = cb.nv || (cb.nv = {});
  const f = Math.max(0.5, Math.min(2, odds / 2)) / Math.max(0.4, nerveOf(s, i));
  return (nv[i] = Math.max(0, nerveLeft(s, i) - RESTRAIN.wear[k] * f));
}

// i cède devant to : il baisse les armes et sort du combat (le héros cède avec les siens). Retourne la liste de ceux qui cèdent.
export function yieldTo(s, i, to, no = false) { // no : to lui refuse la grâce (surrender.js), il sort de la mêlée quand même et s'éloigne
  const cb = s.combat; if (!cb) return [];
  const who = i === s.playerIdx ? Array.from(cb.slots.subarray(0, cb.n)).filter((j) => inParty(s, j)) : [i], out = cb.out || (cb.out = new Set());
  for (const j of who) {
    out.add(j); if (j === s.playerIdx) continue;
    const e = s.ext[j] || (s.ext[j] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
    e.calm = e.rest = s.tick + REL.routT; // il ne revient pas à la charge
  }
  for (let k = 0; k < cb.n; k++) { const e = s.ext[cb.slots[k]]; if (e && e.order === 'attack' && who.includes(e.tgt)) { e.order = 'follow'; e.tgt = -1; } } // l'ordre d'abattre un homme qui se rend tombe
  s.events.push({ t: 'yield', idx: i, to, no: no ? 1 : 0, tick: s.tick });
  return who;
}

// Début du tour de i (fight_ai) : sa manière contre t, réévaluée ; colère qui monte (coups reçus, temps) ; « Assez joué ! » ou il s'en va.
// Retourne { k, t, turns } ou null (sérieux : l'IA ordinaire).
export function restraintOf(s, i, t) {
  const cb = s.combat; if (!cb || t < 0) return null;
  const rs = cb.rs || (cb.rs = {}), n = getNpc(s, i, N); let R = rs[i];
  if (!R) R = rs[i] = { k: stanceOf(s, i, t), t, hp: n.hp, ang: 0, turns: 0 };
  else { R.ang += Math.max(0, R.hp - n.hp) / Math.max(1, n.maxHp) * RESTRAIN.hurt + (R.turns >= 2 ? RESTRAIN.wane : 0); R.hp = n.hp; R.turns++; }
  if (R.k === 'serious') return null;
  if (R.ang >= 1 || n.hp < n.maxHp * RESTRAIN.serious) { R.k = 'serious'; s.events.push({ t: 'enrage', idx: i, d: t, tick: s.tick }); return null; }
  if (R.turns >= RESTRAIN.turns && R.ang < 0.5) { s.events.push({ t: 'spurn', idx: i, d: t, tick: s.tick }); yieldTo.leave(s, i); return { k: 'leave', t, turns: R.turns }; }
  R.t = t; return R;
}
// Il tourne le dos (pas de reddition : il s'en va, le combat continue sans lui).
yieldTo.leave = (s, i) => { const cb = s.combat, e = s.ext[i] || (s.ext[i] = {}); (cb.out || (cb.out = new Set())).add(i); e.calm = s.tick + REL.routT; };

// Le héros (ou tout être) a-t-il le cran brisé ? Il tremble : PA perdus au prochain tour (combat_body.stun via l'appelant), cran rendu à moitié.
export function shaken(s, i) {
  const cb = s.combat; if (!cb || nerveLeft(s, i) > 0) return false; cb.nv[i] = RESTRAIN.regain; const sh = cb.shk || (cb.shk = {});
  if (sh[i] >= cb.round - 1) return false; sh[i] = cb.round; return true; // un frisson au plus tous les deux tours : il se reprend
}
// Distance de voix : les mots portent à RESTRAIN.voice cases.
export const inVoice = (s, a, b) => cheb(getNpc(s, a, N), getNpc(s, b, O)) <= RESTRAIN.voice;
