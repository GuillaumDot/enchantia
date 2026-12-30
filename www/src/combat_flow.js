// www/src/combat_flow.js — Rythme lisible du combat (BG3 / Gothic) : un acteur à la fois, intention annoncée, actions espacées,
// déplacement case par case (1 PA / case, 2 en montée ou dans la neige), fin de tour auto à 0 PA, hit-stop gradué. Personne ne frappe
// avant que son personnage soit réellement arrivé sur sa case (settled). Décisions des PNJ : combat_ai.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { previewAction, execAction, endTurn } from './combat.js';
import { aiAct, walkToward, rescue, overwatch } from './combat_ai.js';
import { drawTactics } from './ui_tactics.js';
import { blockChance } from './combat_guard.js';
import { drawCombatUi, combatLog, combatBanner, showAim } from './ui_combat.js';
import { faceToward } from './loco.js'; import { feedTale } from './fight_tale.js'; import { fightEnd } from './ui_fight_end.js';
import { fightLate } from './fight_fx.js';
import { fightPlan } from './fight_ai.js'; import { isMate, orderOf } from './squad.js';
import { foes, inParty, stillFighting } from './relations.js';
import { armOf } from './combat_body.js'; import { famOf } from './fight_style.js';
import { moveRisk } from './combat_react.js';
import { planMove, planStrike } from './ap_plan.js'; import { stepBreath } from './sf_flow.js'; import { feedBreathUi } from './sf_ui.js'; // Le Souffle : tout le monde joue ensemble (réglage « Combat au souffle »)

const C = MATH_CAPS, FL = C.FLAGS, A = {}, B = {}, D = {};
export const PACE = { start: 0.6, telegraph: 0.9, attack: 0.75, move: 0.3, step: 0.26, empty: 0.7, guard: 14, mate: 0.55, next: 0.35, loose: 0.8 }; // loose : la flèche part avant qu'on bande l'arc pour la suivante ; mate : part du temps que prend le tour d'un compagnon ; next : il change de cible
const alive = (s, i) => i >= 0 && (getNpc(s, i, D).bitFlags & FL.ALIVE) !== 0;
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

function flow(app) { return app.cflow || (app.cflow = { cur: -1, round: 0, t: 0, phase: '', target: -1, queue: null, n: 0, aim: -1, goal: null }); }

// Cible IA : le plus proche ; puis celui qui vient de le frapper (cb.hitBy, posé par combat.js), le déjà frappé, et, chez les gens, le plus entamé :
// un brigand achève un blessé, une bête non. Jamais qui a renoncé ou gît assommé : il y a encore du monde debout.
export function pickAiTarget(s, idx) {
  const cb = s.combat; if (!cb) return -1;
  const me = getNpc(s, idx, A), beast = me.bitFlags & FL.BEAST; let best = -1, bd = 1e9;
  for (let i = 0; i < cb.n; i++) {
    const o = cb.slots[i];
    if (o === idx || !alive(s, o)) continue;
    const n = getNpc(s, o, B);
    if (!foes(s, idx, o) || stillFighting.spared(cb, idx, o)) continue;
    const r = n.hp / Math.max(1, n.maxHp), d = cheb(n, me) - (cb.hitBy && cb.hitBy[idx] === o ? 2 : 0) - (s.memory.get(o) > s.tick ? 1 : 0) - (!beast && r <= 0.35 ? 1.5 : 0);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// Une seule action IA : 'attack' | 'shove' | 'guard' | 'throw' | 'care' | 'door' | 'move' | 'done' (combat_ai.js).
export function aiStep(s, idx, best) { return aiAct(s, idx, best); }

const inReach = (s, idx, t) => { const r = previewAction(s, idx, { kind: 'attack', targetIdx: t, part: 0 }).reason; return !r || r === 'ap'; };
// Le personnage affiché a-t-il rejoint sa case ? (sans rendu : toujours vrai)
function settled(app, idx) {
  const m = app.ctx && app.ctx.entityMeshes && app.ctx.entityMeshes.get(idx + 1); if (!m || m.userData.clgS) return true; // accroché au cou de la wyrm (cling_fx.js) : pas sur sa case
  const n = getNpc(app.state, idx, D); return Math.hypot(m.position.x - n.gridX * 2, m.position.z - n.gridY * 2) < 0.7;
}

export function myTurn(app) { const s = app.state, cb = s && s.combat; return !cb || (cb.sfm ? stepBreath.open(s) : cb.slots[cb.turn] === s.playerIdx); }

// La case visée (F.goal, posée par combatAim) et son aperçu s'effacent : geste lancé, ou « Annuler ». Rend cette case (ap_plan.planMove), ou null.
export function dropAim(app) {
  const F = flow(app), was = F.goal || null, h = app.hud; F.goal = null; if (app.tac) app.tac.t = 0;
  if (h && h.pending) { h.pending = null; if (h.reticle) h.reticle.style.display = 'none'; }
  return was;
}
// Tap au sol en combat : déplacement case par case animé.
export function combatMoveTo(app, x, y) { const F = flow(app), s = app.state; if (!myTurn(app)) return false; dropAim(app); F.queue = { x, y, to: -1, path: planMove(s, s.playerIdx, x, y, s.combat.ap[s.combat.turn]).path }; F.todo = null; F.t = 0; return true; }
// Venir au contact (ou à portée de tir) de la cible par le trajet annoncé, puis jouer then s'il est donné ; pour un coup d'arme, seulement si les PA y
// suffisent (« Aller frapper ») : sinon on ne fait que s'approcher, comme le bouton le disait (ap_plan.planStrike).
export function combatApproach(app, target, then = null) { const F = flow(app), s = app.state, me = s.playerIdx, t = getNpc(s, target, B), x = t.gridX, y = t.gridY; if (!myTurn(app)) return false; dropAim(app);
  const ap = s.combat.ap[s.combat.turn], hit = !then || (then.kind === 'attack' && !then.limb), w = hit ? planStrike(s, me, target, ap) : planMove(s, me, x, y, ap, 1); F.queue = { x, y, to: target, near: hit ? 0 : 1, then: hit && w.k === 'near' ? null : then, path: w.path }; F.todo = null; F.t = 0; return true; }
// Action du joueur : jouée dès que son personnage est arrivé sur sa case (jamais un coup porté de loin à l'écran).
export function combatDo(app, act) { const F = flow(app); if (!myTurn(app)) return false; dropAim(app); F.todo = act; F.wait = 0; return true; }

// Tap 1 : aperçu (cible, chances, dégâts, coût) avant confirmation.
export function combatAim(app, target, cx, cy) {
  const s = app.state, F = flow(app), p = getNpc(s, s.playerIdx, A), cb = s.combat;
  const ap = cb ? cb.ap[Math.max(0, cb.slots.indexOf(s.playerIdx))] : C.AP_TURN; F.aim = target; F.goal = null; if (app.tac) app.tac.t = 0; // cases et touches suivent aussitôt
  if (cb && target >= 0 && target !== s.playerIdx && !foes(s, s.playerIdx, target)) { const t = getNpc(s, target, B); F.aim = -1; return showAim(app, { kind: 'mate', idx: target, hp: t.hp, maxHp: t.maxHp, bleed: !!(t.injuryFlags & 32), order: isMate(s, target) ? orderOf(s, target) : '', inn: cb.slots.subarray(0, cb.n).includes(target) }); } // un allié : son état, jamais ses chances d'être frappé
  if (target >= 0 && target !== s.playerIdx) {
    const pv = previewAction(s, s.playerIdx, { kind: 'attack', targetIdx: target, part: 0 }), t = getNpc(s, target, B);
    return showAim(app, { kind: 'attack', idx: target, hp: t.hp, maxHp: t.maxHp, pv, plan: cb && /range|sight/.test(pv.reason) ? planStrike(s, s.playerIdx, target, ap) : null, blk: blockChance(s, s.playerIdx, target), dist: cheb(p, t), ap, mine: myTurn(app), fight: !!cb, melee: !armOf(s, s.playerIdx, p).ammo });
  }
  if (!cb) return showAim(app, null);
  const g = planMove(s, s.playerIdx, cx, cy, ap); if (myTurn(app) && g.n) F.goal = g; // coût réel (montée, neige, boiterie) ; le gros bouton devient « Avancer »
  return showAim(app, { kind: 'move', cells: g.n, cost: g.ap, all: g.all, done: g.done, left: g.left, strike: app.tac && app.tac.plan ? app.tac.plan.strike : 0, risk: moveRisk(s, s.playerIdx, g.path), ap, mine: myTurn(app), fight: true });
}

function playerPhase(app, F, cb) {
  const s = app.state, ap = cb.ap[cb.turn], q = F.queue, me = s.playerIdx;
  if (q) {
    const p = getNpc(s, me, A), there = q.to >= 0 && !(q.near && alive(s, q.to)) ? !alive(s, q.to) || inReach(s, me, q.to) : Math.max(Math.abs(p.gridX - q.x), Math.abs(p.gridY - q.y)) <= (q.near | 0); // near : s'arrêter à côté (allié à relever, ennemi à pousser : la lance porte à deux cases, pas la main)
    const c = !there && q.path ? q.path.shift() : null, go = !there && ap >= C.AP_FLOOR_STEP && (c ? execAction(s, me, { kind: 'move', x: c[0], y: c[1] }).ok || walkToward(s, me, q.x, q.y) : !q.path && walkToward(s, me, q.x, q.y)); // le trajet annoncé, case par case ; au bout, on s'arrête
    if (!go) { F.queue = null; if (there && q.then && (q.to < 0 || alive(s, q.to))) { F.todo = q.then; F.wait = 0; } }
    F.t = PACE.step; return F;
  }
  if (F.todo) { // le coup part quand le héros est en place
    if (!settled(app, me) && (F.wait = (F.wait | 0) + 1) < 40) { F.t = 0.05; return F; }
    const a = F.todo; F.todo = null; const r = execAction(s, me, a), tt = app.hud && app.hud.toast; F.t = 0.12;
    if (!r.ok && tt) { tt.textContent = r.reason === 'ap' ? 'Pas assez de PA' : 'Geste impossible'; tt.classList.add('on'); setTimeout(() => tt.classList.remove('on'), 1800); } // jamais d'échec muet
    return F;
  }
  if (ap >= C.AP_FLOOR_STEP) { F.phase = 'play'; return F; }
  if (F.phase !== 'empty') { F.phase = 'empty'; F.t = PACE.empty; return F; } // laisse voir le dernier coup
  endTurn(s); return F;
}

// Annonce de la cible (bulle d'intention, caméra) : k = 'parley' | 'approach' | 'attack'.
function announce(s, F, cur) {
  const me = getNpc(s, cur, A), t = getNpc(s, F.target, B), pv = previewAction(s, cur, { kind: 'attack', targetIdx: F.target, part: 0 });
  s.events.push({ t: 'intent_ai', a: cur, d: F.target, kind: F.plan && F.plan.stance ? 'parley' : pv.reason === 'range' || pv.reason === 'sight' ? 'approach' : 'attack', hit: pv.hit, dist: cheb(me, t), tick: s.tick });
}
function aiPhase(app, F, cur) {
  const s = app.state, mine = inParty(s, cur), T = (x) => (mine ? x * PACE.mate : x); // on connaît ses compagnons : leur tour va plus vite que celui d'en face
  if (F.phase === 'start') {
    F.plan = fightPlan(s, cur); F.target = F.plan ? F.plan.target : pickAiTarget(s, cur); F.n = 0; // recrue : son ordre ; fuyard : la fuite (fight_ai.js)
    if (F.plan && (F.plan.flee || F.plan.run)) { if (F.plan.flee) s.events.push({ t: 'squad_flee', idx: cur, tick: s.tick }); F.phase = 'act'; F.t = PACE.move; return F; }
    if (F.target < 0) { if (!(F.plan && F.plan.mate)) { endTurn(s); return F; } F.phase = 'act'; F.t = T(PACE.move); return F; } // personne à frapper : une recrue panse, revient ou se couvre (mate_fight.js)
    announce(s, F, cur); F.phase = 'act'; F.t = T(PACE.telegraph); return F;
  }
  if (F.target >= 0 && !alive(s, F.target) && !(F.plan && (F.plan.flee || F.plan.run || F.plan.stance)) && F.n < PACE.guard) { // sa cible est tombée, il lui reste des PA : au suivant
    F.plan = F.plan && fightPlan(s, cur); F.target = F.plan ? F.plan.target : pickAiTarget(s, cur);
    if (F.target >= 0 && s.combat.ap[s.combat.turn] >= C.AP_FLOOR_ACTION) { announce(s, F, cur); F.t = T(PACE.next); return F; }
  }
  if (F.target >= 0 && alive(s, F.target) && inReach(s, cur, F.target) && !settled(app, cur) && (F.wait = (F.wait | 0) + 1) < 40) { F.t = 0.05; return F; } // au contact à l'écran avant de frapper
  F.wait = 0; const pl = F.plan, free = pl && F.target >= 0 && !pl.flee && !pl.run && !pl.hold && !pl.leash && pl.heal === undefined && !pl.stance && !pl.pas && !pl.tie && !pl.go; // recrue sans consigne de place : même cerveau que les autres
  const r = ++F.n > PACE.guard ? 'done' : pl && !free ? ((!pl.flee && !pl.run && rescue(s, cur)) || fightPlan.step(s, cur, pl)) : aiStep(s, cur, F.target); // une recrue relève d'abord celui qui est à terre
  if (r === 'done') { if (!(pl && (pl.flee || pl.run))) overwatch(s, cur, F.target); fightPlan.idle(s, cur, F.n > 1, F.target); endTurn(s); return F; } // ne peut ni frapper ni approcher : il finira par renoncer
  F.t = r === 'move' ? (pl && pl.run ? PACE.step : PACE.move) : Math.max(T(PACE.attack), famOf(armOf(s, cur).base) === 'ranged' ? PACE.loose : 0); return F;
}

// Appelé à chaque frame (main.frame) : pilote les tours IA au rythme humain + dessine l'UI de combat.
export function stepCombatFlow(app, dt) {
  const s = app.state, cb = s && s.combat, F = flow(app);
  if (!cb) { if (F.cur !== -1) Object.assign(F, { cur: -1, queue: null, todo: null, phase: '', target: -1, aim: -1, goal: null }); if (app.sfw) stepBreath.off(app); drawCombatUi(app, dt, F); drawTactics(app, dt, F); return F; }
  if (cb.sfm === undefined) cb.sfm = s.settings && s.settings.souffle ? 1 : 0; // choisi à l'entrée du combat, gardé jusqu'à sa fin
  if (cb.sfm) { stepBreath(app, dt, F, settled, dropAim); drawCombatUi(app, dt, F); drawTactics(app, dt, F); return F; }
  const cur = cb.slots[cb.turn];
  if (cur !== F.cur || cb.round !== F.round) {
    Object.assign(F, { cur, round: cb.round, phase: 'start', t: PACE.start, target: -1, queue: null, todo: null, wait: 0 }); if (F.goal) dropAim(app);
    s.events.push({ t: 'turn', idx: cur, round: cb.round, player: cur === s.playerIdx, ap: cb.ap[cb.turn], tick: s.tick });
  }
  drawCombatUi(app, dt, F); drawTactics(app, dt, F);
  if ((F.t -= dt) > 0) return F;
  if (!alive(s, cur)) { endTurn(s); return F; }
  return cur === s.playerIdx ? playerPhase(app, F, cb) : aiPhase(app, F, cur);
}

const HS = { hit: 0.07, crit: 0.13, kill: 0.17 }; // hit-stop gradué (s)

// Appelé avec chaque lot d'événements (main.onEvents) : journal, bannières, orientation des combattants, hit-stop.
export function feedCombatEvents(app, ev) {
  const s = app.state, meshes = app.ctx && app.ctx.entityMeshes, end = feedTale(app.tale || (app.tale = {}), s, ev); let stop = 0, late = 0; feedBreathUi(app, ev); // le récit du combat : son bilan à la fin (ui_fight_end.js)
  for (const e of ev) {
    if (e.t === 'hit' || e.t === 'miss') {
      const a = meshes && meshes.get(e.a + 1), m = meshes && meshes.get(e.d + 1);
      if (a && m) { a.rotation.y = Math.atan2(m.position.x - a.position.x, m.position.z - a.position.z); faceToward(a, m.position.x, m.position.z); } // mv.yaw sinon loco.js le retourne ; la cible garde son regard (flanc et dos comptent)
      const k = e.crit || e.fin ? HS.crit : HS.hit; // au contact : les deux corps se figent (fight_fx.js) ; le monde entier seulement sur un coup critique ou final
      if (e.t === 'hit') { if (fightLate(app, e, () => { if (k === HS.crit) app.hitstop = Math.max(app.hitstop || 0, k); })) late = 1; else stop = Math.max(stop, k); }
    } else if (((e.t === 'death' && !e.late) || e.t === 'down' || e.t === 'behead') && !fightLate.at(e.idx, () => { app.hitstop = Math.max(app.hitstop || 0, HS.kill); })) stop = Math.max(stop, HS.kill);
    if (e.t === 'combat_start') fightEnd.close(app);
    if (e.t === 'turn' || e.t === 'combat_start' || (e.t === 'nomercy' && e.d === s.playerIdx && s.combat) || (e.t === 'combat_end' && !fightEnd(app, end))) combatBanner(app, e, end);
    combatLog(app, e);
  }
  if (stop || late) for (const e of ev) if (e.t === 'hitstop') e.ms = stop ? Math.max(e.ms, stop * 1000) : 0; // main applique ensuite le hit-stop ; contact attendu : rien ne gèle au départ du coup
  return stop;
}
