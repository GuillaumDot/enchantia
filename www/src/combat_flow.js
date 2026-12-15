// www/src/combat_flow.js — Rythme lisible du combat (BG3 / Gothic) : un acteur à la fois, intention annoncée, actions espacées,
// déplacement case par case (1 PA / case), fin de tour auto à 0 PA, hit-stop gradué. Lecture/écriture via l'API de combat.js uniquement.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { previewAction, execAction, endTurn, resolveDoorAction } from './combat.js';
import { blockChance } from './combat_guard.js';
import { drawCombatUi, combatLog, combatBanner, showAim } from './ui_combat.js';
import { faceToward } from './loco.js';
import { fightPlan, approach } from './fight_ai.js';
import { foes } from './relations.js';

const C = MATH_CAPS, FL = C.FLAGS, A = {}, B = {}, D = {};
export const PACE = { start: 0.6, telegraph: 0.9, attack: 0.75, move: 0.3, step: 0.26, empty: 0.7, guard: 14 };
const alive = (s, i) => i >= 0 && (getNpc(s, i, D).bitFlags & FL.ALIVE) !== 0;
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

function flow(app) { return app.cflow || (app.cflow = { cur: -1, round: 0, t: 0, phase: '', target: -1, queue: null, n: 0, aim: -1 }); }

// Cible IA : ennemi le plus proche, bonus aux agresseurs récents (même règle que runAiTurn).
export function pickAiTarget(s, idx) {
  const cb = s.combat; if (!cb) return -1;
  const me = getNpc(s, idx, A); let best = -1, bd = 1e9;
  for (let i = 0; i < cb.n; i++) {
    const o = cb.slots[i];
    if (o === idx || !alive(s, o)) continue;
    const n = getNpc(s, o, B);
    if (!foes(s, idx, o)) continue;
    const d = cheb(n, me) - (s.memory.get(o) > s.tick ? 2 : 0);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// Une seule action IA (attaque, porte, ou un pas) : 'attack' | 'door' | 'move' | 'done'.
export function aiStep(s, idx, best) {
  if (!alive(s, idx) || !alive(s, best)) return 'done';
  const me = getNpc(s, idx, A), part = me.level > 8 && s.rng() < 0.3 ? 2 + ((s.rng() * 4) | 0) : 0;
  const r = execAction(s, idx, { kind: 'attack', targetIdx: best, part });
  const dt = s.combat ? s.combat.detour || (s.combat.detour = {}) : {}; // qui contourne un obstacle garde son chemin (sinon aller-retour sans fin au pied du mur)
  if (dt[idx] !== best + 1) dt[idx] = 0; // autre cible : le détour ne vaut plus
  if (r.ok) { dt[idx] = 0; return 'attack'; }
  if (r.reason !== 'range') return 'done';
  const t = getNpc(s, best, B), nx = me.gridX + Math.sign(t.gridX - me.gridX), ny = me.gridY + Math.sign(t.gridY - me.gridY);
  if (((getCell(s.grid, nx, ny) >> 20) & 1) && resolveDoorAction(s, idx, nx, ny, 'bash').ok) return 'door';
  if (dt[idx] ? approach(s, idx, best) || stepToward(s, idx, nx, ny) : stepToward(s, idx, nx, ny)) return 'move';
  return !dt[idx] && approach(s, idx, best) ? (dt[idx] = best + 1, 'move') : 'done'; // pas direct impossible : contourne (fight_ai.js)
}

function stepToward(s, idx, nx, ny) { // pas direct, sinon contournement sur un axe
  const me = getNpc(s, idx, A), x0 = me.gridX, y0 = me.gridY;
  for (const [x, y] of [[nx, ny], [nx, y0], [x0, ny]]) {
    if (x === x0 && y === y0) continue;
    if (execAction(s, idx, { kind: 'move', x, y }).ok) return true;
  }
  return false;
}

export function myTurn(app) { const s = app.state, cb = s && s.combat; return !cb || cb.slots[cb.turn] === s.playerIdx; }

// Tap au sol en combat : déplacement case par case animé.
export function combatMoveTo(app, x, y) { const F = flow(app); if (!myTurn(app)) return false; F.queue = { x, y }; F.t = 0; return true; }

// Tap 1 : aperçu (cible, chances, dégâts, coût) avant confirmation.
export function combatAim(app, target, cx, cy) {
  const s = app.state, F = flow(app), p = getNpc(s, s.playerIdx, A), cb = s.combat;
  const ap = cb ? cb.ap[cb.turn] : C.AP_TURN; F.aim = target;
  if (target >= 0 && target !== s.playerIdx) {
    const pv = previewAction(s, s.playerIdx, { kind: 'attack', targetIdx: target, part: 0 }), t = getNpc(s, target, B);
    return showAim(app, { kind: 'attack', idx: target, hp: t.hp, maxHp: t.maxHp, pv, blk: blockChance(s, s.playerIdx, target), dist: cheb(p, t), ap, mine: myTurn(app), fight: !!cb });
  }
  return showAim(app, cb ? { kind: 'move', cells: Math.max(Math.abs(cx - p.gridX), Math.abs(cy - p.gridY)), ap, mine: myTurn(app), fight: true } : null);
}

function playerPhase(app, F, cb) {
  const s = app.state, ap = cb.ap[cb.turn], q = F.queue;
  if (q) {
    const p = getNpc(s, s.playerIdx, A);
    if ((p.gridX === q.x && p.gridY === q.y) || ap < C.AP_FLOOR_STEP || !stepToward(s, s.playerIdx, p.gridX + Math.sign(q.x - p.gridX), p.gridY + Math.sign(q.y - p.gridY))) F.queue = null;
    F.t = PACE.step; return F;
  }
  if (ap >= C.AP_FLOOR_STEP) { F.phase = 'play'; return F; }
  if (F.phase !== 'empty') { F.phase = 'empty'; F.t = PACE.empty; return F; } // laisse voir le dernier coup
  endTurn(s); return F;
}

function aiPhase(app, F, cur) {
  const s = app.state;
  if (F.phase === 'start') {
    F.plan = fightPlan(s, cur); F.target = F.plan ? F.plan.target : pickAiTarget(s, cur); F.n = 0; // recrue : son ordre ; fuyard : la fuite (fight_ai.js)
    if (F.plan && (F.plan.flee || F.plan.run)) { if (F.plan.flee) s.events.push({ t: 'squad_flee', idx: cur, tick: s.tick }); F.phase = 'act'; F.t = PACE.move; return F; }
    if (F.target < 0) { endTurn(s); return F; }
    const me = getNpc(s, cur, A), t = getNpc(s, F.target, B), pv = previewAction(s, cur, { kind: 'attack', targetIdx: F.target, part: 0 });
    s.events.push({ t: 'intent_ai', a: cur, d: F.target, kind: pv.reason === 'range' ? 'approach' : 'attack', hit: pv.hit, dist: cheb(me, t), tick: s.tick });
    F.phase = 'act'; F.t = PACE.telegraph; return F;
  }
  const r = ++F.n > PACE.guard ? 'done' : F.plan ? fightPlan.step(s, cur, F.plan) : aiStep(s, cur, F.target);
  if (r === 'done') { fightPlan.idle(s, cur, F.n > 1, F.target); endTurn(s); return F; } // ne peut ni frapper ni approcher : il finira par renoncer
  F.t = r === 'move' ? (F.plan && F.plan.run ? PACE.step : PACE.move) : PACE.attack; return F;
}

// Appelé à chaque frame (main.frame) : pilote les tours IA au rythme humain + dessine l'UI de combat.
export function stepCombatFlow(app, dt) {
  const s = app.state, cb = s && s.combat, F = flow(app);
  if (!cb) { if (F.cur !== -1) Object.assign(F, { cur: -1, queue: null, phase: '', target: -1, aim: -1 }); drawCombatUi(app, dt, F); return F; }
  const cur = cb.slots[cb.turn];
  if (cur !== F.cur || cb.round !== F.round) {
    Object.assign(F, { cur, round: cb.round, phase: 'start', t: PACE.start, target: -1, queue: null });
    s.events.push({ t: 'turn', idx: cur, round: cb.round, player: cur === s.playerIdx, ap: cb.ap[cb.turn], tick: s.tick });
  }
  drawCombatUi(app, dt, F);
  if ((F.t -= dt) > 0) return F;
  if (!alive(s, cur)) { endTurn(s); return F; }
  return cur === s.playerIdx ? playerPhase(app, F, cb) : aiPhase(app, F, cur);
}

const HS = { hit: 0.07, crit: 0.13, kill: 0.17 }; // hit-stop gradué (s)

// Appelé avec chaque lot d'événements (main.onEvents) : journal, bannières, orientation des combattants, hit-stop.
export function feedCombatEvents(app, ev) {
  const s = app.state, meshes = app.ctx && app.ctx.entityMeshes; let stop = 0;
  for (const e of ev) {
    if (e.t === 'hit' || e.t === 'miss') {
      const a = meshes && meshes.get(e.a + 1), m = meshes && meshes.get(e.d + 1);
      if (a && m) { a.rotation.y = Math.atan2(m.position.x - a.position.x, m.position.z - a.position.z); faceToward(a, m.position.x, m.position.z); if (e.t === 'hit') { m.rotation.y = Math.atan2(a.position.x - m.position.x, a.position.z - m.position.z); faceToward(m, a.position.x, a.position.z); } } // mv.yaw sinon loco.js les retourne
      if (e.t === 'hit') stop = Math.max(stop, e.crit ? HS.crit : HS.hit);
    } else if (e.t === 'death') stop = Math.max(stop, HS.kill);
    if (e.t === 'turn' || e.t === 'combat_start' || e.t === 'combat_end') combatBanner(app, e);
    combatLog(app, e);
  }
  if (stop) for (const e of ev) if (e.t === 'hitstop') e.ms = Math.max(e.ms, stop * 1000); // main applique ensuite le hit-stop
  return stop;
}
