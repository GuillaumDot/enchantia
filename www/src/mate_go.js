// www/src/mate_go.js — Les petites courses des compagnons (pur, 0 DOM/Three/aléa) : aller au buisson, à l'eau, à l'arbre ou au chevet
// de quelqu'un, y faire le geste du héros (interact_env.useEnv : cueillir, boire, pêcher, couper ; ou le soin que porte la course),
// ranger l'outil et revenir dans le rang. Une course à la fois, jamais en combat, jamais loin du héros : s'il s'en va, on laisse tomber.
// L'escouade (squad.stepSquad) laisse en paix celui qui est en course (goOf). État transitoire transientOf(s).mate (jamais sauvé).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { stepSquad } from './squad.js';
import { useEnv } from './interact_env.js';
import { stowTool } from './tool_hand.js';
import { transientOf } from './climate.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, D = {};
export const ERRAND = Object.freeze({ far: 9, life: 40, pace: 3, leash: 12 }); // cases ; minutes de jeu ; pas de simu entre deux pas ; cases du héros
const cheb = (n, x, y) => Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y));

// L'état des compagnons, rangé dans la part transitoire partagée (s.wt) sous sa propre clé.
export function mateState(s) { const T = transientOf(s); return T.mate || (T.mate = { go: {}, next: {}, said: {}, eye: {}, last: {}, dry: {}, miss: {}, cared: {} }); }

// Course en cours de i, ou null (lu par squad.stepSquad à chaque pas : ne pas allouer).
export const goOf = (s, i) => { const T = s.wt && s.wt.mate; return (T && T.go[i]) || null; };

// Case de nature k ('bush', 'tree', 'water'…) la plus proche de (x, y) à r cases, en spirale ; want : ce que le buisson doit donner.
export function nearKind(s, x, y, k, r = ERRAND.far, want = '') {
  for (let d = 1; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== d || useEnv.kindAt(s, x + dx, y + dy) !== k) continue;
    if (want && useEnv.gives && !useEnv.gives(s, x + dx, y + dy).includes(want)) continue;
    return [x + dx, y + dy];
  }
  return null;
}

// Envoie i faire k en (x, y). o.d : la course suit un être (soin) ; o.act(s, i, g) : ce qu'il fait en arrivant (sinon useEnv).
// o.line : la réplique au départ ; o.then(s, i, r) : appelé au retour avec ce qu'a rendu le geste ; o.lost(s, i, pourquoi) : elle tombe en route
// o.stay(s, i, g) : il va sur la case même et y reste tant que cela rend vrai (s'exercer : train_hero.js).
// ('far' : le héros s'en va, 'stuck', 'late', 'off') ; o.leash : cases du héros (ERRAND.leash). Rend vrai si la course part.
export function sendOn(s, i, k, x, y, o = {}) {
  const M = mateState(s); if (M.go[i] || s.combat) return false;
  M.go[i] = { k, x, y, d: o.d, act: o.act || null, then: o.then || null, lost: o.lost || null, stay: o.stay || null, leash: o.leash || ERRAND.leash, t: s.tick + (o.life || ERRAND.life) * 10, line: o.line || '' };
  s.events.push({ t: 'mate_go', idx: i, k, x, y, d: o.d === undefined ? -1 : o.d, text: o.line || '', tick: s.tick });
  return true;
}
sendOn.drop = (s, i) => { const M = s.wt && s.wt.mate; if (M && M.go[i]) delete M.go[i]; };

function done(s, i, g) { // arrivé : le geste du héros, puis l'outil rangé
  let r = null;
  if (g.act) r = g.act(s, i, g);
  else { r = useEnv(s, i, { kind: 'env', sub: g.k, x: g.x, y: g.y, menu: [{ k: g.k }] }, g.k); if (r && r.ok) s.events.push({ t: 'npc_act', idx: i, kind: 'env', o: g.k, sub: g.k, x: g.x, y: g.y, tick: s.tick }); }
  stowTool(s, i); if (g.then) g.then(s, i, r);
  s.events.push({ t: 'mate_back', idx: i, k: g.k, ok: !!(r && r.ok), tick: s.tick });
  return r;
}

function lose(s, i, g, why) { delete s.wt.mate.go[i]; if (g.lost) g.lost(s, i, why); }

// Un pas de 100 ms (sim_core.simTick) : chacun avance vers sa course, la fait en arrivant. Rend le nombre de courses finies.
export function stepErrands(s) {
  const M = s.wt && s.wt.mate; if (!M) return 0;
  let k = 0;
  for (const key in M.go) {
    const i = +key, g = M.go[key], n = getNpc(s, i, N), e = s.ext[i];
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.ASLEEP || s.combat || !(e && e.follow) || s.playerIdx < 0) { lose(s, i, g, 'off'); continue; }
    if (i === stepSquad.heard(s)) { g.t++; continue; } // le héros lui parle : il attend la fin
    if (s.tick > g.t) { lose(s, i, g, 'late'); continue; }
    const p = getNpc(s, s.playerIdx, P);
    let tx = g.x, ty = g.y; if (g.d !== undefined) { const d = getNpc(s, g.d, D); tx = d.gridX; ty = d.gridY; } // un soin suit le patient
    if (cheb(p, tx, ty) > g.leash) { lose(s, i, g, 'far'); continue; } // le héros s'en va : on laisse tomber
    if (cheb(n, tx, ty) <= (g.stay ? 0 : 1)) { if (g.stay && g.stay(s, i, g)) { g.t = Math.max(g.t, s.tick + 60); continue; } delete M.go[key]; done(s, i, g); k++; continue; }
    if ((s.tick + i) % ERRAND.pace === 0 && stepSquad.walk && !stepSquad.walk(s, i, tx, ty) && cheb(n, tx, ty) > 2 && s.tick > g.t - 300) lose(s, i, g, 'stuck'); // coincé 10 min : il renonce
  }
  return k;
}
