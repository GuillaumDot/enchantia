// www/src/fight_end.js — Quand le combat tourne court (rendu ; évènements du cœur disarm, yield, rout) :
//  - désarmé : la main frappée tremble et se secoue (0,4 s), les yeux tombent sur l'arme au sol 0,3 s puis reviennent sur l'adversaire ;
//    le moral bas (moral < 90) recule d'un pas (back_off) ;
//  - reddition (yield) : la main qui tenait l'arme s'ouvre (0,4 s), les mains se lèvent (surrender) ; à genoux (beg_mercy) si le vainqueur
//    est à moins de 1,6 m ou s'approche ; l'enfant ou le blessé (moins de 30 % de vie) pleure (weep) ; le fier (moral > 170) reste debout,
//    menton levé, les yeux dans les siens ; sinon le regard baisse et remonte vers l'autre par à-coups (0,6 s toutes les 1,5 à 2,5 s) ;
//  - fuite (rout) : il rompt d'un pas en garde (step_back), puis, tant qu'il court, se retourne pour regarder ceux qui le suivent
//    (0,5 s toutes les 1,4 à 2,4 s) pendant 8 s.
// fightLate.own(e) : la reddition e est jouée ici (anim_live ne joue pas son geste de parole).
import './fight_ring.js'; // ses crochets d'abord : on s'y enchaîne
import { getNpc, hash2D } from './state.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addUndo } from './rig_add.js';
import { holdLook } from './body_focus.js';
import { faceToward } from './loco.js';
import { fightLate } from './fight_fx.js';
import { foesNear } from './fight_ring.js';

export const FEND = Object.freeze({ shake: [0.12, 0.4], shakeA: 0.35, hz: 9, open: 0.45, ground: 0.3, foe: 1.4, scared: 90, proud: 170, offT: 0.9, near: 1.6, yieldT: 9,
  peek: [1.5, 2.5], peekT: 0.6, chin: -0.15, hurt: 0.3, routT: 8, back: [1.4, 2.4], backT: 0.5, run: 1.2, leave: 0.9 });
const N = {}, OWN = new WeakSet(), ON = new Set(), NEAR = [], G = { M: null, s: null, t: 0 }, NAMES = ['Hand_L', 'Hand_R', 'Head'];
const human = (m) => !!(m && m.parent !== null && m.userData.rig && m.userData.rig.flow && !m.userData.beast);
const span = (u, k, a, b) => a + ((hash2D(u.entityId | 0, k | 0, 0xE7D) >>> 0) % 1000) / 1000 * (b - a);
const handOf = (u) => (u.bear && u.bear.hand === 'l' ? 'Hand_L' : 'Hand_R'); // la main de l'arme
const ahead = (m, d) => [m.position.x + Math.sin(m.rotation.y) * d, m.position.z + Math.cos(m.rotation.y) * d];
fightLate.own = (e) => OWN.has(e);

function disarm(s, i, m) {
  const u = m.userData, o = foesNear(s, G.M, i, m, 4, NEAR)[0], p = ahead(m, 0.9), n = getNpc(s, i, N);
  u.dsS = { t: 0, o, h: handOf(u), off: (n.moral | 0) < FEND.scared ? 1 : 0, st: 0 }; ON.add(m);
  holdLook(m, { x: p[0], z: p[1], h: 0, sec: FEND.ground, pri: 2 }); // les yeux sur l'arme qui tombe
}
function yieldTo(s, e, m) {
  const i = e.idx, u = m.userData, R = u.rig, n = getNpc(s, i, N), o = e.to >= 0 ? G.M.get(e.to + 1) : foesNear(s, G.M, i, m, 6, NEAR)[0];
  const kid = (n.ageLife & 7) < 2, hurt = n.maxHp > 0 && n.hp < n.maxHp * FEND.hurt, proud = !kid && !hurt && (n.moral | 0) > FEND.proud;
  const d = o ? Math.hypot(o.position.x - m.position.x, o.position.z - m.position.z) : 9;
  const g = kid || hurt ? 'weep' : d < FEND.near && !proud ? 'beg_mercy' : 'surrender'; if (!R.has(g)) return false;
  if (o) faceToward(m, o.position.x, o.position.z);
  R.play(m, g, undefined, { for: FEND.yieldT }); OWN.add(e);
  u.ylS = { t: 0, o, g, proud, h: handOf(u), pk: proud ? 0 : 0.5, k: 0 }; ON.add(m);
  if (o) holdLook(m, { m: o, sec: proud ? FEND.yieldT : FEND.peekT, pri: 2 });
  return true;
}
function rout(s, i, m) {
  const u = m.userData, R = u.rig, o = foesNear(s, G.M, i, m, 8, NEAR)[0];
  if ((u.spd || 0) < 0.5 && R.has('step_back')) { if (o) faceToward(m, o.position.x, o.position.z); R.play(m, 'step_back'); } // il rompt d'un pas, encore face à lui
  u.rtS = { t: 0, o, lk: FEND.backT + 1, k: 0 }; ON.add(m);
}

// Évènements du cœur (anim_sim.feedSimAnim, après fight_fx).
export function feedEnd(app, ev) {
  const s = app.state, M = app.ctx && app.ctx.entityMeshes; if (!M) return; G.M = M; G.s = s;
  for (const e of ev) {
    if (e.t !== 'disarm' && e.t !== 'yield' && e.t !== 'rout') continue;
    const i = e.idx, m = i >= 0 ? M.get(i + 1) : null; if (!human(m) || i === s.playerIdx && e.t === 'rout') continue;
    if (e.t === 'disarm') disarm(s, i, m); else if (e.t === 'yield') yieldTo(s, e, m); else rout(s, i, m);
  }
}

// Chaque image (anim_sim.stepSimAnim) : les regards et les relances (hors retouches d'os).
export function stepEnd(ctx, s, dt) {
  G.t += dt; G.M = ctx.entityMeshes; G.s = s;
  for (const m of ON) {
    const u = m.userData; if (m.parent === null) { u.dsS = u.ylS = u.rtS = null; ON.delete(m); continue; }
    const D = u.dsS, Y = u.ylS, P = u.rtS;
    if (D) { D.t += dt; if (D.st === 0 && D.t > FEND.ground) { D.st = 1; if (D.o) holdLook(m, { m: D.o, sec: FEND.foe, pri: 2 }); } // puis sur l'adversaire
      if (D.st === 1 && D.off && D.t > FEND.offT) { D.st = 2; if (u.rig.has('back_off')) u.rig.play(m, 'back_off'); }
      if (D.t > 1.2) u.dsS = null; }
    if (Y) { Y.t += dt; const o = Y.o;
      if (Y.t > FEND.yieldT || (u.spd || 0) > FEND.leave || !s.combat && Y.t > 3) u.ylS = null;
      else if (o && o.parent !== null) {
        if (Y.g === 'surrender' && !Y.proud && Math.hypot(o.position.x - m.position.x, o.position.z - m.position.z) < FEND.near && u.rig.has('beg_mercy')) { Y.g = 'beg_mercy'; u.rig.play(m, 'beg_mercy', undefined, { for: FEND.yieldT - Y.t }); } // il s'approche : à genoux
        if (!Y.proud && (Y.pk -= dt) <= 0) { // le regard baisse, puis remonte vers lui par à-coups
          const up = (Y.k++ & 1) === 0, p = ahead(m, 1.1); if (up) holdLook(m, { m: o, sec: FEND.peekT, pri: 2 }); else holdLook(m, { x: p[0], z: p[1], h: 0, sec: 2, pri: 2 });
          Y.pk = up ? FEND.peekT : span(u, Y.k, FEND.peek[0], FEND.peek[1]) - FEND.peekT; } } }
    if (P) { P.t += dt; if (P.t > FEND.routT) u.rtS = null;
      else if ((u.spd || 0) > FEND.run && P.o && P.o.parent !== null && (P.lk -= dt) <= 0) { holdLook(m, { m: P.o, sec: FEND.backT, pri: 2 }); P.lk = span(u, ++P.k, FEND.back[0], FEND.back[1]); } } // un regard par-dessus l'épaule
    if (!u.dsS && !u.ylS && !u.rtS) ON.delete(m);
  }
}

function post(R, L, u, dt, mesh) { // main qui s'ouvre ou se secoue, menton du fier
  const D = u.dsS, Y = u.ylS; if (!D && !Y) return;
  const T = addAxes(addOf(L, 'feT', NAMES), mesh);
  if (D && D.t > FEND.shake[0] && D.t < FEND.shake[1] + FEND.shake[0]) { const x = (D.t - FEND.shake[0]) / FEND.shake[1]; addTurn(T, D.h, T.az, FEND.shakeA * Math.sin(x * FEND.hz * Math.PI * 2 * FEND.shake[1]) * (1 - x)); }
  if (Y) { if (Y.t < FEND.open) addTurn(T, Y.h, T.az, (Y.h === 'Hand_R' ? 1 : -1) * 0.4 * Math.sin(Math.PI * Y.t / FEND.open)); // la main s'ouvre : l'arme tombe
    if (Y.proud) addTurn(T, 'Head', T.ax, FEND.chin * Math.min(1, Y.t / 0.6)); }
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.feT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); if (R.flow && !u.beast && dt > 0) post(R, L, u, dt, mesh); };
