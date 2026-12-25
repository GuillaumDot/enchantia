// www/src/mate_care.js — Les compagnons prennent soin d'eux et de toi (pur, 0 DOM/Three/aléa), comme chez Final Fantasy XV et
// Dragon's Dogma : chacun gère son corps sans qu'on le lui dise, avec ce qu'il porte et les gestes du héros (inventory.useItem,
// combat.execAction 'heal', interact_env.useEnv). Une fois par minute de jeu, hors combat, chacun fait au plus une chose, dans l'ordre :
//  1. te soigner si tu saignes ou si tu es mal en point et qu'il a de quoi (bandage, préparation qui soigne) : il vient à toi
//     dès que tu t'arrêtes (tout de suite si tu es au plus mal) ;
//  2. se soigner lui-même ; 3. soigner un autre compagnon ;
//  4. boire (sa boisson, sinon l'eau à quelques pas quand on s'arrête) ;
//  5. manger : à sa faim, et aux heures des repas quand on s'arrête (on mange ensemble) ; sac vide, il cueille un buisson voisin
//     s'il a la serpe ou le couteau, pêche s'il a la canne, sinon il te demande un morceau (body.mess puise au besoin dans ton sac).
// Rien n'est tiré au hasard ; état transitoire transientOf(s).mate (mate_go.js), jamais sauvé.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js'; import { roomAt } from './interiors.js';
import { useItem, RAW_FOOD } from './inventory.js';
import { execAction } from './combat.js';
import { bandageWound } from './wounds.js';
import { koNow } from './afflict.js';
import { prepOf } from './alchemy.js';
import { COOKING_MATRIX, ALCHEMY_MATRIX } from './data_gear.js';
import { mates, stepSquad } from './squad.js';
import { mateState, sendOn, nearKind, goOf } from './mate_go.js';
import { useEnv } from './interact_env.js';
import { lineOf } from './mate_lines.js'; import { handOver } from './mate_gear.js'; import { stepHeal, askHeal, openCut, dress, kitFor } from './mate_heal.js'; import { orderSay } from './mate_order_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, T = {};
export const CARE = Object.freeze({ hurt: 0.6, low: 0.35, reach: 6, gap: 6, eat: 120, meal: 60, starve: 170, risk: 190, thirst: 110, ask: 180, again: 180, dry: 120, tries: 3 }); // part de PV ; cases ; minutes ; paliers ; minutes ; buissons tentés
const MEALS = [7, 12, 19];
const cheb = (a, b) => (roomAt.apart(a.gridX, a.gridY, b.gridX, b.gridY) ? 99 : Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY))); // un plancher entre eux : loin
const nowOf = (s) => (s.day | 0) * 1440 + (s.minute | 0);
const say = (s, i, k, o) => { const text = lineOf(s, i, k, o); if (text) s.events.push({ t: 'mate_say', idx: i, k, text, tick: s.tick }); };

// A-t-il besoin de soins ? Il saigne, ou il lui reste moins de CARE.hurt de ses PV.
export const needsCare = (n) => (n.bitFlags & FL.ALIVE) !== 0 && (n.hp < n.maxHp * CARE.hurt || (n.injuryFlags & 32) !== 0);

// Ce que i porte pour soigner : 'bandage', une préparation qui soigne ou referme, un onguent ; '' s'il n'a rien.
export function kitOf(s, i) {
  const v = (s.ext[i] && s.ext[i].inv) || {}; if ((v.bandage | 0) > 0) return 'bandage';
  for (const k in v) if ((v[k] | 0) > 0 && kitOf.heals(k)) return k;
  return '';
}
kitOf.heals = (k) => { // cet objet soigne-t-il ?
  if (k === 'bandage' || k === 'sulfur_balm') return true;
  if (k.startsWith('prep_')) { const x = prepOf(k); return !!x && (x.plant.fx === 'heal' || x.plant.fx === 'clot'); }
  const a = k.startsWith('potion_') && ALCHEMY_MATRIX[k.slice(7)]; return !!a && (a.effect === 'antiseptic' || a.effect === 'clot');
};

kitOf.clots = (k) => (k.startsWith('prep_') ? ((prepOf(k) || {}).plant || {}).fx === 'clot' : k.startsWith('potion_') && (ALCHEMY_MATRIX[k.slice(7)] || {}).effect === 'clot'); // elle arrête le sang sans rendre de forces : inutile à qui ne saigne pas

// a soigne d avec key : sur lui-même, le geste du héros (useItem) ; sur un autre, à une case : le bandage (combat 'heal' + la plaie
// couverte), ou il lui fait boire la préparation. Rend vrai si le soin est fait.
export function tend(s, a, d, key = kitOf(s, a)) {
  if (!key) return false;
  if (a === d) { const r = useItem(s, a, key); if (r.ok) s.events.push({ t: 'mate_care', idx: a, d, key, tick: s.tick }); return !!r.ok; }
  const A = getNpc(s, a, N), B = getNpc(s, d, P); if (cheb(A, B) > 1 || !(B.bitFlags & FL.ALIVE)) return false;
  if (key === 'bandage') { if (!execAction(s, a, { kind: 'heal', targetIdx: d }).ok) return false; bandageWound(s, d); }
  else {
    const va = s.ext[a].inv, vd = (s.ext[d] || (s.ext[d] = { inv: {} })).inv || (s.ext[d].inv = {}); if (!((va[key] | 0) > 0)) return false;
    va[key]--; if (!va[key]) delete va[key]; vd[key] = (vd[key] | 0) + 1;
    if (!useItem(s, d, key).ok) return false;
    s.events.push({ t: 'care', a, d, k: 'potion', tick: s.tick });
  }
  s.events.push({ t: 'mate_care', idx: a, d, key, tick: s.tick });
  return true;
}

// Le héros panse tout le monde après un combat : soi, ceux qui sont à côté ; les autres viennent à lui. { done, coming, left } (left : plus de quoi).
tend.all = (s) => {
  const p = s.playerIdx, me = getNpc(s, p, {}), out = { done: 0, coming: 0, left: 0 }, stock = () => { const v = s.ext[p].inv; let n = 0; for (const k in v) if (kitOf.heals(k)) n += v[k] | 0; return n - out.coming; }; // ceux qui viennent ont déjà leur part
  for (const d of [p].concat(mates(s))) {
    const n = getNpc(s, d, {}); if (!needsCare(n)) continue;
    if (d !== p && cheb(me, n) > 1) { if (stock() > 0 && sendOn(s, d, 'tend', me.gridX, me.gridY, { d: p, act: (st, a) => ({ ok: tend(st, p, a) }) })) out.coming++; else out.left++; } else if (stock() > 0 && tend(s, p, d)) out.done++; else out.left++;
  }
  return out;
};

// Ce que i mangerait de son sac : le plat cuit le plus léger qui suffit, sinon une cueillette sans risque (le cru douteux seulement
// s'il meurt de faim). '' si rien. drink : une boisson (bière, vin… seulement si la soif presse : ça monte à la tête).
export function foodOf(s, i, drink = false) {
  const v = (s.ext[i] && s.ext[i].inv) || {}, n = getNpc(s, i, T); let best = '', bk = 1e9;
  for (const k in v) {
    if (!((v[k] | 0) > 0)) continue;
    const c = COOKING_MATRIX[k], r = !c && RAW_FOOD[k];
    if (drink) { if (c && c.drink && n.thirst >= CARE.starve) return k; if (r && r[1] > r[0] && !r[2]) return k; continue; }
    if (c && !c.drink && (c.kcal | 0) < bk) { best = k; bk = c.kcal | 0; }
    else if (r && r[0] >= r[1] && (!r[2] || n.hunger >= CARE.risk) && k !== 'rot' && bk >= 1e8) { best = k; bk = 1e8; }
  }
  return best;
}

function patientOf(s, i, list) { // qui soigner d'abord : le héros, puis lui-même, puis un autre ; -1 si personne
  const p = getNpc(s, s.playerIdx, P);
  if (s.playerIdx >= 0 && needsCare(p) && !(p.bitFlags & FL.COMBAT) && cheb(getNpc(s, i, N), p) <= CARE.reach) return s.playerIdx; // hors de portée : il s'occupe d'abord de ceux qu'il peut soigner
  if (needsCare(getNpc(s, i, N)) || (openCut(s, i) && ((s.ext[i].inv || {}).bandage | 0) > 0)) return i; // une plaie qui ne saigne plus : seul un bandage la couvre
  for (const j of list) if (j !== i && needsCare(getNpc(s, j, T))) return j;
  return -1;
}

function bare(s, M, i, halted, now) { // il saigne, sans bandage : deux poignées d'herbes ou un garrot ; à la halte, il va en cueillir ; sinon il le dit
  if (!(getNpc(s, i, N).injuryFlags & 32)) return false; const q = kitFor(s, i, i), B = M.bare || (M.bare = {});
  if (q) return q.from === i && !!dress(s, i, i); // le sac du héros : il le lui demande (mate_ask, « heal »)
  if (now - (B[i] ?? -1e9) < CARE.again) return false; B[i] = now;
  if (halted) { const r = askHeal(s, i); s.events.push({ t: 'mate_say', idx: i, k: 'heal', text: r.text, tick: s.tick }); } else s.events.push({ t: 'mate_say', idx: i, k: 'heal', text: orderSay(s, i, 'heal_none'), tick: s.tick });
  return true;
}
function care(s, M, i, list, halted, now) {
  const kit = kitOf(s, i); if (!kit) return bare(s, M, i, halted, now);
  const d = patientOf(s, i, list); if (d < 0) return false; const v = s.ext[i].inv, key = kitOf.clots(kit) && !(getNpc(s, d, T).injuryFlags & 32) ? Object.keys(v).find((k) => (v[k] | 0) > 0 && kitOf.heals(k) && !kitOf.clots(k)) : kit; if (!key) return false; // l'achillée arrête le sang : on ne la boit pas pour rien
  if (now - (M.cared[d] ?? -1e9) < CARE.gap) return false; for (const j in M.go) if (+j !== i && M.go[j].k === 'tend' && M.go[j].d === d) return false; // pansé à l'instant, ou un autre y va : pas trois paires de mains sur la même plaie
  if (d === i) { if (tend(s, i, i, key)) { say(s, i, 'heal_self'); return true; } return false; }
  const me = getNpc(s, i, N), t = getNpc(s, d, P), far = cheb(me, t), worst = t.hp < t.maxHp * CARE.low;
  if (far > CARE.reach || (!halted && !worst && far > 1)) return false; // tu marches : il attend que tu t'arrêtes, sauf si tu es au plus mal
  const k = d === s.playerIdx ? (key === 'bandage' ? 'heal_hero' : 'potion_hero') : 'heal_mate';
  if (far <= 1) { if (tend(s, i, d, key)) { M.cared[d] = now; say(s, i, k); return true; } return false; }
  return sendOn(s, i, 'tend', t.gridX, t.gridY, { d, line: lineOf(s, i, k), act: (st, a, g) => { const ok = tend(st, a, g.d); if (ok) mateState(st).cared[g.d] = nowOf(st); return { ok }; } });
}

function drink(s, M, i, halted) {
  const n = getNpc(s, i, N); if (n.thirst < CARE.thirst) return false;
  const k = foodOf(s, i, true); if (k) return !!useItem(s, i, k).ok;
  if (!halted && n.thirst < CARE.starve) return false;
  const w = nearKind(s, n.gridX, n.gridY, 'water'); return !!w && sendOn(s, i, 'drink', w[0], w[1], { line: lineOf(s, i, 'drink') });
}

function eat(s, M, i, halted, now) {
  const n = getNpc(s, i, N), hour = ((s.minute / 60) | 0) % 24, meal = halted && MEALS.includes(hour) && n.hunger > CARE.meal && M.last[i] !== (s.day | 0) * 24 + hour;
  if (n.hunger < CARE.eat && !meal) return false;
  const k = foodOf(s, i);
  if (k && useItem(s, i, k).ok) { M.last[i] = (s.day | 0) * 24 + hour; if (meal && !M.meal) { M.meal = now; say(s, i, 'meal'); } else if (!meal && n.hunger > CARE.starve) say(s, i, 'eat'); return true; }
  if (!halted || n.hunger < CARE.eat) return false;
  const dry = (st, j, r) => { const S = mateState(st), ok = r && r.ok && r.loot && Object.keys(r.loot).some((q) => (RAW_FOOD[q] && q !== 'rot') || (COOKING_MATRIX[q] && !COOKING_MATRIX[q].drink)); S.miss[j] = ok ? 0 : (S.miss[j] || 0) + 1; if (S.miss[j] >= CARE.tries) { S.dry[j] = nowOf(st); S.miss[j] = 0; } }; // 3 buissons sans rien de mangeable : pas avant 2 h
  if (now - (M.dry[i] ?? -1e9) >= CARE.dry) {
    if (useEnv.toolFor(s, i, 'gather') !== null) { const b = nearKind(s, n.gridX, n.gridY, 'bush'); if (b && sendOn(s, i, 'gather', b[0], b[1], { line: lineOf(s, i, 'gather'), then: dry })) return true; }
    if (useEnv.toolFor(s, i, 'fish') !== null) { const w = nearKind(s, n.gridX, n.gridY, 'water'); if (w && sendOn(s, i, 'fish', w[0], w[1], { line: lineOf(s, i, 'fish'), life: 30, then: dry })) return true; }
  }
  if (n.hunger >= CARE.ask && now - (M.said[i] || -1e9) >= CARE.again) { M.said[i] = now; say(s, i, 'ask_food'); return true; }
  return false;
}

// Une minute de jeu (sim_core.simTick, clk) : chaque compagnon s'occupe de lui, et de toi. Rend le nombre de choses faites.
export function stepMateCare(s, clk) {
  if (!clk || s.combat || s.playerIdx < 0) return 0;
  handOver.settle(s); const M = mateState(s), now = nowOf(s), w = s.wt && s.wt.wait, halted = !!(w && w.m >= 2), list = mates(s), talk = stepSquad.heard(s); let k = 0;
  if (M.meal && now - M.meal > 60) M.meal = 0;
  k += stepHeal(s); // le soin que le héros a demandé va jusqu'au bout (mate_heal.js)
  for (const i of list) {
    const n = getNpc(s, i, N), e = s.ext[i];
    if (n.bitFlags & FL.ASLEEP && n.injuryFlags & 32 && !(n.bitFlags & FL.BEAST) && dress(s, i, i)) { k++; continue; } // il saigne en dormant : la douleur le tire du sommeil, il se panse et se rendort
    if (i === talk || n.bitFlags & (FL.ASLEEP | FL.BEAST | FL.COMBAT) || koNow(s, i) || goOf(s, i) || askHeal.of(s, i) || e.order === 'ride' || (M.next[i] | 0) > now) continue;
    if (care(s, M, i, list, halted, now) || drink(s, M, i, halted) || eat(s, M, i, halted, now)) { M.next[i] = now + CARE.gap; k++; }
  }
  return k;
}
