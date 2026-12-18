// www/src/blood_seen.js — Ceux qui voient quelqu'un saigner, et ce qu'ils en font selon ce qu'ils savent (pur, 0 DOM/Three/aléa).
// Toutes les 2 minutes, près du héros : chaque être qui saigne (le sang coule, sang frais qui est le sien, plaie ouverte), habitant,
// héros ou bête de quelqu'un, est vu par les habitants à portée (repute.witnesses : murs, nuit). Chacun cherche qui a fait ça :
// il l'a vu, c'est un proche, on le lui a dit (blood_who.knowOf) ; sinon il questionne le blessé s'il est tout près (qui nomme
// l'auteur, ou se tait : un brigand ne se confie pas, on ne dénonce pas les siens, on se tait devant celui qui est encore là si
// l'on a peur) ; sinon il devine : celui d'à côté couvert du sang d'un autre. Puis il réagit selon ce savoir et le jugement du
// coup (à bon droit ou non) : le proche accourt et panse, ou se dresse contre le héros s'il en a le cran ; le prêtre et qui a un
// bandage soignent ; le garde accuse le héros, court sus au brigand ou à la bête, tance la brute du bourg ; le passant approuve
// (« il l'a cherché »), a peur, s'abrite, ou plaint. Le blessé soigné attend sur place. Événement 'blood_seen' { by, idx, a, how,
// k, j, line, ans, then } pour le rendu (blood_fx.js). Transitoire : s.bsn (à qui on a déjà réagi), s.react (npc_react.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { looksOf } from './wound_seen.js';
import { bandageWound } from './wounds.js';
import { witnesses, soc, placeAt } from './repute.js';
import { tell, holds, kinOf } from './memo.js';
import { mettleOf, METTLE } from './mettle.js';
import { affOf } from './mind_will.js';
import { REL } from './relations.js';
import { REACT, isFighter } from './npc_react.js';
import { occupied } from './npc_path.js';
import { addOpinion } from './npc_bonds.js';
import { knowOf, justOf } from './blood_who.js';
import { bloodLine, bloodAnswer } from './blood_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, V = {}, Q = {}, P = {}, E0 = Object.freeze({}), NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M;
// every : minutes entre deux regards ; see : cases où l'on voit le sang ; ask : on questionne de tout près ; again : minutes avant de
// réagir encore au même blessé ; wave : réactions par passage ; guess : cases où l'on cherche le sang d'un autre ; fear, kin : moral
// perdu ; close : affinité d'un ami ; tendT, stay : ticks pour venir soigner, puis rester auprès ; hp : PV rendus en arrêtant le sang ; op : opinion du héros
export const BSEEN = Object.freeze({ every: 2, see: 6, ask: 2, again: 60, wave: 3, guess: 6, fear: 8, kin: 10, close: 40, tendT: 900, stay: 150, hp: 8, op: 6, hunt: 16 });
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const cls = (n, e) => ((e.cls ?? n.primaryDisc) & 7);
const outlaw = (n) => !!(n.bitFlags & FL.HOSTILE) || n.faction >= 2;
const awake = (n) => (n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.COMBAT)) === FL.ALIVE;
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, Q).bitFlags & FL.ALIVE);
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const mem = (s) => s.bsn || (s.bsn = { w: new Map() });

// v saigne-t-il de façon qu'on le voie ? (le sang coule ; sang frais qui est le sien ; plaie ouverte et fraîche)
export function bleedsOf(s, v, n = getNpc(s, v, V)) {
  const L = looksOf(s, v, n, {}); return L.bleed || (!L.other && (L.fresh >= 2 || (L.wound && L.fresh >= 1)));
}

// Ce que représente l'auteur a : 'hero', 'guard', 'folk', 'outlaw', 'beast', ou '' (inconnu).
export function catOf(s, a) {
  if (a <= -10) return 'beast'; if (!(a >= 0) || a >= s.npcCount) return '';
  if (a === s.playerIdx) return 'hero';
  const n = getNpc(s, a, Q), e = s.ext[a] || E0;
  return n.bitFlags & FL.BEAST ? 'beast' : outlaw(n) ? 'outlaw' : cls(n, e) === 0 && n.faction === 1 ? 'guard' : 'folk';
}

// v dira-t-il à w qui l'a blessé (souvenir m) ?
export function willTell(s, v, w, m) {
  const vn = getNpc(s, v, V), a = m[2];
  if (outlaw(vn) !== outlaw(getNpc(s, w, Q))) return false; // un brigand ne se confie pas aux gens du bourg, ni l'inverse
  if (!(a >= 0) || a >= s.npcCount || a === w) return true;
  if (kinOf(s, v).includes(a)) return false; // on ne dénonce pas les siens
  const an = getNpc(s, a, Q); return !(an.bitFlags & FL.ALIVE && cheb(an, vn) <= BSEEN.see && mettleOf(s, v).fear >= METTLE.fear); // il est encore là, et l'on a peur
}

function ask(s, w, v, K) { // w questionne v, tout près : 'told' (il sait désormais), 'hush', ou '' (pas de question)
  if (K.how || !K.m || v === s.playerIdx || cheb(getNpc(s, w, N), getNpc(s, v, V)) > BSEEN.ask) return '';
  const vn = getNpc(s, v, V); if (!awake(vn) || (vn.ageLife & 7) < 2 || holds(s, v, K.m) !== 'b') return '';
  if (!willTell(s, v, w, K.m)) return 'hush';
  tell(s, v, w, K.m); K.a = K.m[2]; K.how = 'see'; return 'told';
}
function guess(s, w, v, K, marked) { // celui d'à côté, couvert du sang d'un autre
  const vn = getNpc(s, v, V); let b = -1, bd = BSEEN.guess + 1;
  for (const i of marked) { if (i === v || i === w || !alive(s, i)) continue; const d = cheb(getNpc(s, i, Q), vn); if (d < bd) { bd = d; b = i; } }
  if (b >= 0) { K.a = b; K.how = 'guess'; K.j = justOf(s, b, v); }
}

// La réaction de w au sang de v, d'après ce qu'il sait (K). '' : rien à faire.
export function decide(s, w, v, K) {
  const n = getNpc(s, w, N), e = s.ext[w] || E0, guard = cls(n, e) === 0 && n.faction === 1, vn = getNpc(s, v, V), cat = catOf(s, K.a), j = K.j;
  if (K.how === 'a') return ''; // c'est lui qui a frappé
  if (outlaw(vn)) { K.out = 1; return 'just'; } // un brigand qui saigne : bien fait
  if (v === s.playerIdx) { // le héros saigne : seulement si l'on sait d'où (sinon wound_seen.stepNotice)
    if (!K.how || K.how === 'none' || K.how === 'guess') return '';
    if (j > 0) return 'h_deserved';
    return guard && cat !== 'beast' ? 'h_hunt' : 'h_pity';
  }
  if (K.kin || affOf(s, w, v) >= BSEEN.close) return cat === 'hero' && j < 0 && isFighter(n, e) && mettleOf(s, w).grit >= METTLE.fear ? 'avenge' : 'kin';
  if (cls(n, e) === 3 || (e.inv && e.inv.bandage > 0)) return 'tend';
  if (K.a >= 0 && K.how && K.how !== 'none' && kinOf(s, K.a).includes(w)) return 'excuse'; // c'est un des siens qui a frappé : il le couvre
  if (K.how === 'none') return 'pity';
  if (!K.how) return cheb(n, vn) <= BSEEN.ask ? 'ask' : 'worry';
  if (K.how === 'guess') return cat === 'hero' ? (guard ? 'accuse' : 'fear_hero') : 'guess';
  if (cat === 'beast') return guard ? 'hunt_far' : 'beast';
  if (j > 0) return 'just';
  if (cat === 'hero') return guard ? 'accuse' : 'fear_hero';
  if (cat === 'outlaw') return guard || isFighter(n, e) ? (alive(s, K.a) && cheb(getNpc(s, K.a, Q), n) <= BSEEN.hunt ? 'hunt' : 'hunt_far') : 'fear_outlaw';
  return guard ? 'brawl' : 'gossip';
}

function goTend(s, R, w, v, vn) { // aller s'agenouiller près du blessé (npc_routine : comme une veillée)
  for (let t = 0; t < 8; t++) {
    const [dx, dy] = D8[(t + w) % 8], x = vn.gridX + dx, y = vn.gridY + dy;
    if ((s.blocked && s.blocked(x, y)) || occupied(s, x, y, w)) continue;
    R[w] = { act: 'tend', x, y, cx: vn.gridX, cy: vn.gridY, v, t: s.tick + BSEEN.tendT }; return true;
  }
  return false;
}
function suspect(s, w) { // le garde le soupçonne : on voudra le fouiller (justice.js), comme pour du sang d'un autre un jour de crime
  const n = getNpc(s, w, N), at = placeAt(n.gridX, n.gridY), tn = at >= 0 ? at : ((s.ext[w] || E0).town ?? -1); if (tn < 0) return;
  const S = soc(s), L = S.law[tn] || (S.law[tn] = [0, 0, s.day, 0]); L[0] = Math.max(L[0], 1); L[2] = s.day; L[4] = 1;
}
function apply(s, w, v, K, k, R) {
  const n = getNpc(s, w, N), a = K.a, an = alive(s, a) ? getNpc(s, a, P) : null;
  const shelter = () => { R[w] = { act: 'shelter', t: s.tick + REACT.shelterT }; setNpc(s, w, { moral: Math.max(0, n.moral - BSEEN.fear) }); };
  if (k === 'kin' || k === 'tend') { goTend(s, R, w, v, getNpc(s, v, V)); if (k === 'kin') setNpc(s, w, { moral: Math.max(0, n.moral - BSEEN.kin) }); }
  else if (k === 'avenge') { ext(s, w).feud = s.day + REL.feudDays; s.events.push({ t: 'feud', idx: v, n: 1, tick: s.tick }); } // threat.js le mène au héros
  else if (k === 'accuse') { suspect(s, w); addOpinion(s, w, -BSEEN.op); }
  else if (k === 'fear_hero') { shelter(); addOpinion(s, w, -BSEEN.op); }
  else if (k === 'fear_outlaw') { shelter(); if (an && cheb(an, n) <= BSEEN.hunt) s.events.push({ t: 'alarm', idx: w, by: a, kind: 'bandit', tick: s.tick }); }
  else if (k === 'beast') setNpc(s, w, { moral: Math.max(0, n.moral - (BSEEN.fear >> 1)) });
  else if ((k === 'hunt' || k === 'h_hunt') && an && outlaw(an) && cheb(an, n) <= BSEEN.hunt && isFighter(n, s.ext[w])) R[w] = { act: 'engage', tg: a, t: s.tick + REACT.engageT }; // npc_react.fight
  else if ((k === 'brawl' || k === 'h_hunt') && an && catOf(s, a) !== 'outlaw' && a !== s.playerIdx) { R[a] = { act: 'shelter', t: s.tick + REACT.shelterT }; setNpc(s, a, { moral: Math.max(0, an.moral - BSEEN.kin) }); } // tancé, il file chez lui
  else if (k === 'just' && a === s.playerIdx) addOpinion(s, w, 2);
  else if (k === 'h_pity') addOpinion(s, w, 1);
}

// w voit le sang de v : il cherche qui, puis réagit. marked : ceux d'alentour couverts du sang d'un autre. Rend l'événement, ou null.
export function seeBlood(s, w, v, marked = [], R = s.react || (s.react = {})) {
  const K = knowOf(s, w, v); K.kin = kinOf(s, v).includes(w);
  const r = ask(s, w, v, K);
  if (!K.how || K.how === 'none') guess(s, w, v, K, marked); // personne ne sait : celui d'à côté couvert de sang a l'air coupable
  const k = decide(s, w, v, K); if (!k) return null;
  apply(s, w, v, K, k, R);
  const q = r ? bloodLine(s, w, v, K, 'ask') : '', then = bloodLine(s, w, v, K, k);
  const ev = { t: 'blood_seen', by: w, idx: v, a: K.a, how: K.how, k, j: K.j, line: q || then, ans: bloodAnswer(s, v, w, K, r), then: q && k !== 'ask' ? then : '', tick: s.tick };
  s.events.push(ev);
  return ev;
}

function careFor(s, w, v) { // arrivé auprès du blessé : il appuie sur la plaie (le sang s'arrête), le prêtre ou qui a un bandage panse
  const n = getNpc(s, w, N), e = s.ext[w] || E0, vn = getNpc(s, v, V), band = cls(n, e) === 3 || (e.inv && e.inv.bandage > 0);
  let did = false;
  if (vn.injuryFlags & 32) { setNpc(s, v, { injuryFlags: vn.injuryFlags & ~32, hp: Math.min(vn.maxHp, vn.hp + BSEEN.hp) }); did = true; }
  if (band && bandageWound(s, v) >= 0) { did = true; if (cls(n, e) !== 3) { e.inv.bandage--; if (!e.inv.bandage) delete e.inv.bandage; } }
  if (did) s.events.push({ t: 'care', a: w, d: v, k: 'tend', tick: s.tick });
  return did;
}
function stepTend(s, R) { // une fois par seconde : ceux qui viennent soigner
  let k = 0;
  for (const key in R) {
    const o = R[key]; if (key === '_al' || !o || o.act !== 'tend' || o.v === undefined || s.tick > o.t) continue;
    const i = +key, n = getNpc(s, i, N), vn = getNpc(s, o.v, V); k++;
    if (!(n.bitFlags & FL.ALIVE) || !(vn.bitFlags & FL.ALIVE)) { delete R[i]; continue; }
    if (!o.done && (vn.gridX !== o.cx || vn.gridY !== o.cy) && !goTend(s, R, i, o.v, vn)) { delete R[i]; continue; } // il a bougé : on le suit
    const q = R[i]; if (q.done || cheb(n, vn) > 1) continue;
    q.done = 1; q.t = Math.min(q.t, s.tick + BSEEN.stay); careFor(s, i, q.v);
    if (q.v !== s.playerIdx && (!R[q.v] || R[q.v].act === 'tend')) R[q.v] = { act: 'tend', x: vn.gridX, y: vn.gridY, cx: n.gridX, cy: n.gridY, t: q.t }; // le blessé attend qu'on ait fini
  }
  return k;
}

// Pas de simulation (sim_core.simTick, après stepWounds) : une fois par seconde les soigneurs ; toutes les 2 minutes, hors combat, les regards.
export function stepBlood(s, clk) {
  if (s.playerIdx < 0) return 0;
  const R = s.react || (s.react = {}); let k = 0;
  if (s.tick % 10 === 0) k += stepTend(s, R);
  if (!clk || s.combat || s.minute % BSEEN.every) return k;
  const h = getNpc(s, s.playerIdx, P), B = mem(s); if (B.w.size > 4096) B.w.clear();
  const now = s.day * 1440 + s.minute, hurt = [], marked = [];
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N), e = s.ext[i]; if (!(n.bitFlags & FL.ALIVE) || (!(e && e.mk) && !(n.injuryFlags & 32)) || cheb(n, h) > NEAR) continue;
    if (n.bitFlags & FL.BEAST) continue; // la bête blessée : son maître s'en souvient (blood_who), le bourg ne s'en émeut pas
    const L = looksOf(s, i, n, {}); if (L.other) marked.push(i);
    if (L.bleed || (!L.other && (L.fresh >= 2 || (L.wound && L.fresh >= 1)))) hurt.push(i);
  }
  let w0 = 0;
  for (const v of hurt) {
    const vn = getNpc(s, v, V);
    for (const w of witnesses(s, vn.gridX, vn.gridY, v, 0, v)) { // portée de vue selon la lumière (nuit, lanternes)
      if (cheb(getNpc(s, w, N), vn) > BSEEN.see) continue;
      const key = w * 4096 + v; if (now - (B.w.get(key) ?? -1e9) < BSEEN.again) continue;
      B.w.set(key, now);
      if (!seeBlood(s, w, v, marked, R)) continue;
      if (v === s.playerIdx) { const W = s.wsn || (s.wsn = { w: new Map(), d: {} }); W.w.set(w, now); } // wound_seen.stepNotice : ce témoin a déjà réagi
      if (++w0 >= BSEEN.wave) return k + w0;
    }
  }
  return k + w0;
}
