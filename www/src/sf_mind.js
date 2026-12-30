// www/src/sf_mind.js — Le Souffle, 4 : ce que décide chacun avant que tout parte (pur, 0 DOM/Three ; s.rng seulement). Un combattant ne tire
// pas son geste au sort : il a un style (STYLES : son tempérament, son métier, son arme, son espèce), il devine le geste d'en face
// d'après ce que l'autre vient de faire (sf_mods.habit) autant que son adresse le permet, et son élan le rend hardi ou prudent.
// Le rusé feint, le loup teste, le sanglier fonce, l'ivrogne étonne, le garde se couvre. Les plans d'avant restent (fight_ai.js) : ordres des
// recrues, fuite, retenue, soins. Rend { k, t (cible), as (le coup que mime une feinte), via: '' | 'plan' | 'ai', plan }.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { previewAction } from './combat.js';
import { fightPlan } from './fight_ai.js';
import { armPick } from './sf_swap.js'; import { begs, BEG } from './sf_parley.js';
import { shoveInto, staggered } from './combat_env.js';
import { armOf } from './combat_body.js';
import { foes, sideOf, stillFighting, SIDE } from './relations.js';
import { traitsOf } from './hero_traits.js';
import { rankOf } from './knack.js';
import { faunaOf } from './fauna.js';
import { famOf } from './fight_style.js';
import { MOVES, STYLES, PACT, DEF, worthOf } from './sf_moves.js';
import { elanOf, habit, ELAN } from './sf_mods.js';
import { clarity } from './sf_read.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, O = {};
export const MIND = Object.freeze({ care: 0.4, near: 7, bold: 0.12, hot: 0.22, keen: 2.4, prior: 0.55, into: { fire: 9, drop: 8, water: 4, wall: 2.6, body: 1.6 } });
const BY_TEMPER = { hot: 'brute', bold: 'wild', sly: 'sly', greedy: 'sly', curious: 'sly', wary: 'wary', thrifty: 'wary', dreamy: 'wary', gentle: 'wary', proud: 'duel', jovial: 'duel', loyal: 'drill', stoic: 'drill', pious: 'drill', hardy: 'brute', grim: 'duel' };
const BY_KIND = { fox: 'lynx', lynx: 'lynx', basilisk: 'lynx', vampire: 'sly', ghoul: 'ghoul', rat: 'wolf', aurochs: 'boar', elk: 'boar', troll: 'bear', golem: 'bear', chamois: 'stag', roe: 'stag', tarpan: 'stag' };
const WILDS = ['wolf', 'boar', 'bear', 'stag'];
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// Style de i (clé de STYLES). Un métier d'armes discipline, le vin défait tout, le novice n'a pas encore de style.
export function styleOf(s, i) {
  const n = getNpc(s, i, A), e = s.ext[i] || {};
  if (n.bitFlags & FL.BEAST) { const f = faunaOf(e); return (f && BY_KIND[e.kind]) || (e.boss ? 'bear' : WILDS[n.beastVar & 3]); }
  if ((n.intox | 0) > 90) return 'drunk'; if (armOf(s, i, n).ammo) return 'shooter';
  const t = BY_TEMPER[traitsOf(s, i).temper.k] || 'duel'; if (e.boss || (e.lead === i)) return t === 'wary' ? 'duel' : t;
  if (sideOf(s, i, n) === SIDE.TOWN && n.level >= 5) return t === 'sly' || t === 'duel' ? t : 'drill'; // la garde et ses exercices
  return rankOf(s, i) < 1 && n.level < 5 ? 'novice' : t;
}
styleOf.fr = (s, i) => STYLES[styleOf(s, i)].fr;

// Cible : le plus proche, qui vient de le frapper d'abord ; un homme achève un blessé, une bête non (règles de combat_flow.pickAiTarget).
export function targetOf(s, i) {
  const cb = s.combat, me = getNpc(s, i, A), beast = me.bitFlags & FL.BEAST; let best = -1, bd = 1e9;
  for (let k = 0; k < cb.n; k++) {
    const o = cb.slots[k]; if (o === i) continue; const n = getNpc(s, o, B);
    if (!(n.bitFlags & FL.ALIVE) || !foes(s, i, o) || stillFighting.spared(cb, i, o)) continue;
    const r = n.hp / Math.max(1, n.maxHp), d = cheb(n, me) - (cb.hitBy && cb.hitBy[i] === o ? 2 : 0) - (s.memory.get(o) > s.tick ? 1 : 0) - (!beast && r <= 0.35 ? 1.5 : 0) - Math.max(0, -elanOf(s, o)) * 0.2;
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// Ce que i croit que t va faire : ses habitudes, pondérées par l'adresse à lire ; sinon la moyenne des gens.
const P0 = Object.freeze({ quick: 2, strike: 3, heavy: 1.5, guard: 1.5, dodge: 1.2, feint: 0.8 });
export function guess(s, i, t, wit, out = {}) {
  const H = habit(s, t), k0 = Object.keys(P0); let n = 0; for (const k of k0) { out[k] = P0[k] * MIND.prior; n += out[k]; }
  H.forEach((k, j) => { if (out[k] !== undefined) { const w = wit * (0.8 + j * 0.35); out[k] += w; n += w; } }); // le plus récent pèse plus
  if (H.length > 1 && H[H.length - 1] === H[H.length - 2]) { const k = H[H.length - 1]; if (out[k] !== undefined) { out[k] += wit * 3; n += wit * 3; } } // il se répète : on l'attend
  if (elanOf(s, t) >= ELAN.fin) { out.strike += wit * 2; n += wit * 2; } if (guess.more) n += guess.more(s, i, t, wit, out); // un ancien adversaire (sf_world.js)
  for (const k of k0) out[k] /= n; return out;
}

// Un des gestes du duel, contre t au contact (ou à deux pas).
const G = {};
export function pickMove(s, i, t) {
  const st = STYLES[styleOf(s, i)], me = getNpc(s, i, A), low = me.hp / Math.max(1, me.maxHp), el = elanOf(s, i), beast = !!(me.bitFlags & FL.BEAST), H = habit(s, i);
  const wit = Math.min(1, st.wit * (0.6 + clarity(s, i, t) / 90) + (beast ? 0 : rankOf(s, i) * 0.06)), g = guess(s, i, t, wit * 1.6, G), W = []; let sum = 0;
  if (el >= ELAN.fin && s.rng() < 0.85) return { k: 'final' };
  PACT.forEach((k, j) => {
    let w = st.w[j]; if (!w) { W.push(0); return; }
    if (wit > 0) { let u = 0; for (const d in g) u += g[d] * worthOf(k, d); w *= Math.exp(u * wit * MIND.keen); } // il joue ce qui bat ce qu'il attend
    if (DEF[k]) w *= 1 + Math.max(0, -el) * MIND.hot + (low < 0.45 && !beast ? 0.8 : 0) - Math.max(0, el) * MIND.bold; else if (k === 'heavy' || k === 'strike') w *= 1 + Math.max(0, el) * MIND.bold;
    if (H.length && H[H.length - 1] === k) w *= 0.35 + st.steady * 0.75; // le réglé se répète, le rusé jamais deux fois de suite
    if (k === 'guard' && H.length > 1 && H[H.length - 1] === k && H[H.length - 2] === k) w *= 0.15; // jamais recroquevillé sans fin
    if (staggered(s, t) && DEF[k]) w *= 0.15; if (k === 'heavy' && staggered(s, t)) w *= 2.2; // l'autre chancelle : c'est maintenant
    if (k === 'shove') { const r = staggered(s, t) ? null : shoveInto(s, me, getNpc(s, t, B), t); w *= r && MIND.into[r.into] || (beast ? 0.6 : 0.35); }
    W.push(Math.max(0, w)); sum += Math.max(0, w);
  });
  let r = s.rng() * sum, k = 'strike'; for (let j = 0; j < W.length; j++) { r -= W[j]; if (r <= 0 && W[j]) { k = PACT[j]; break; } }
  return k === 'feint' ? { k, as: s.rng() < 0.6 ? 'strike' : 'heavy' } : { k };
}

// L'intention de i pour ce souffle.
const J = (k, t, x) => Object.assign({ k, t, via: '' }, x);
export function intend(s, i) {
  const cb = s.combat, plan = fightPlan(s, i), me = getNpc(s, i, A), e = s.ext[i] || {}, inv = e.inv || {}, beast = !!(me.bitFlags & FL.BEAST);
  if (!beast && me.hp <= me.maxHp * BEG.low) { const q = targetOf(s, i); if (q >= 0 && cheb(getNpc(s, i, A), getNpc(s, q, B)) <= 2 && begs(s, i, q)) return J('talk', q, { act: { kind: 'yield', targetIdx: q } }); } // trop près pour fuir : il demande grâce
  if (plan && (plan.run || plan.flee)) return J('flee', -1, { via: 'plan', plan });
  if (plan && plan.stance) { // le plus fort raisonne, nargue ou se joue : une seule voix à la fois, un souffle sur deux ; sinon il attend, garde haute, ou pique pour rire
    const R = (cb.rs && cb.rs[i]) || { turns: 0 }, said = Object.values((cb.br && cb.br.A) || {}).some((a) => a.k === 'talk' && a.t === plan.target);
    if (beast || (!said && !(R.turns & 1))) return J('talk', plan.target, { via: 'plan', plan });
    return J(plan.stance !== 'spare' && (R.turns + i) & 1 && cheb(me, getNpc(s, plan.target, B)) <= 2 ? 'quick' : 'guard', plan.target);
  }
  if (plan && (plan.tie || plan.go || plan.heal !== undefined)) return J('care', plan.heal ?? s.playerIdx, { via: 'plan', plan });
  const t = plan ? plan.target : targetOf(s, i);
  if (!beast && !plan) { // une plaie d'abord : le sang, puis la blessure grave si on le laisse respirer
    if ((me.injuryFlags & 32 && (inv.tourniquet | 0) + (inv.bandage | 0) > 0)) return J('care', i, { via: 'ai' });
    if (me.hp < me.maxHp * MIND.care && (inv.bandage | 0) > 0 && (t < 0 || cheb(getNpc(s, i, A), getNpc(s, t, B)) > 2)) return J('care', i, { via: 'ai' });
  }
  if (cb.down && !beast) for (const d in cb.down) if (!foes(s, i, +d) && cheb(getNpc(s, i, A), getNpc(s, +d, O)) <= 3 && (inv.bandage | 0) > 0) return J('care', +d, { via: 'ai' }); // un des siens est à terre
  if (t < 0) return plan ? J('move', -1, { via: 'plan', plan }) : J('wait', -1);
  const sort = !beast && intend.cast ? intend.cast(s, i, t, cheb(getNpc(s, i, A), getNpc(s, t, B))) : null; if (sort) return sort; // un mage incante (spell_cast.js)
  const arm = beast ? '' : armPick(s, i, t, cheb(getNpc(s, i, A), getNpc(s, t, B))); if (arm) return J('swap', t, { set: arm });
  const pv = previewAction(s, i, { kind: 'attack', targetIdx: t, part: 0 }), far = pv.reason === 'range' || pv.reason === 'sight', d = cheb(getNpc(s, i, A), getNpc(s, t, B));
  if (armOf(s, i).ammo) return !far && d <= 1 && s.rng() < 0.45 ? J('dodge', t) : J(far ? 'move' : 'shoot', t, { via: plan ? 'plan' : 'ai', plan });
  if (plan && (plan.hold || plan.leash) && far) return J('move', t, { via: 'plan', plan }); // il tient sa place (ordre du héros)
  if (far && d > MIND.near) return J('move', t, { via: plan ? 'plan' : 'ai', plan });
  const p = pickMove(s, i, t); if (d > 2 && (DEF[p.k] || p.k === 'feint')) p.k = d > 4 || s.rng() < 0.6 ? 'strike' : p.k; // on ne pare pas à cinq pas
  return J(p.k, t, p);
}
export const famWord = (k) => MOVES[k].fam; export const armFam = (s, i) => famOf(armOf(s, i).base);
