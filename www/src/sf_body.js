// www/src/sf_body.js — Le Souffle, 10 : les corps qui le jouent (rendu). Pendant la lecture, chacun arme vraiment son geste et le retient :
// l'épaule en arrière, l'arc bandé, la bête ramassée ; c'est ce qu'il faut lire. Au départ, le geste retenu se détend pour porter pile à
// l'instant que le cœur a fixé (br.A[i].at) : aucun coup ne repart de zéro, les deux camps bougent ensemble.
//   feedBodies(app, ev)        avant les coups du lot (anim_sim) : souffle ouvert, esquive, fers croisés, fin
//   stepBodies(app, dt)        par image : retenir, lâcher, parer ou esquiver juste avant le contact
//   fightLate.held(e, a)       fight_fx.strike : le coup de cet événement est déjà en route -> { n, t } (clip, temps qui reste), sinon null
//   fightLate.going(e)         fx_router : ne pas relancer le geste ; fightLate.busy(i) : son propre coup part, un sursaut suffit ; fightLate.pre(i)
// L'élan se voit : ample à partir de +3, court et tremblant à partir de -3 (variantes @a et @r des clips). Une ruse regarde ailleurs.
import { getNpc, hash2D } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { MOVES, ATT } from './sf_moves.js';
import { elanOf } from './sf_mods.js';
import { armOf } from './combat_body.js';
import { guardOf } from './combat_guard.js';
import { famOf, strikeOf, defendOf, LEAD } from './fight_style.js';
import { flowPlay } from './anim_flow.js';
import { libInfo } from './anim_lib.js';
import { warpT } from './fight_read.js';
import { fightLate } from './fight_fx.js';
import { holdLook } from './body_focus.js';
import { faceToward } from './loco.js';
import { SPECIES } from './beast_gait.js';
import { contactOf, reachZ, BSTRIKE } from './mob_pose.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {}, B = new Map(), HELD = new WeakSet();
export const SFB = Object.freeze({ near: 18, hold: { quick: 0.72, strike: 0.82, heavy: 0.96, final: 0.96, shoot: 0.95, shove: 0.7 }, sway: 0.012, fast: 1.9, grow: 3 }); // m de la caméra ; part de l'anticipation tenue ; accélération au plus ; élan qui change l'ampleur
const S = { t: 0, br: null, n: -1, cb: null };
const QUICK = { blade: 'slash_rise', dagger: 'stab', heavy: 'pommel_strike', pole: 'thrust', staff: 'staff_butt', fists: 'jab' };
const HEAVY = { blade: 'overhead', dagger: 'lunge_thrust', heavy: 'chop_down', pole: 'sweep_heavy', staff: 'overhead', fists: 'hook_r' };
const FINAL = { blade: 'spin_slash', dagger: 'lunge_thrust', heavy: 'overhead', pole: 'lunge_thrust', staff: 'staff_swing', fists: 'hook_r' };
const CALM = { talk: 'open_hand', cast: 'invoke', care: 'hold_wound' }; // ce qui se tient sans être un coup
const meshOf = (app, i) => (i >= 0 ? app.ctx.entityMeshes.get(i + 1) : null), live = (m) => !!(m && m.parent !== null && m.visible !== false);
const human = (m) => !!(m.userData.rig && m.userData.rig.flow && !m.userData.beast);

function clipOf(s, i, k, R) { // le clip du geste k avec l'arme qu'il tient, à la mesure de son élan
  const w = armOf(s, i, getNpc(s, i, N)), f = famOf(w.base), sh = !!guardOf(s, i).shield, h = hash2D(i, s.combat.round * 5) >>> 0, e = elanOf(s, i);
  let n = k === 'shoot' || f === 'ranged' ? 'attack_bow' : k === 'quick' ? QUICK[f] : k === 'heavy' ? HEAVY[f] : k === 'final' ? FINAL[f] : k === 'shove' ? (sh ? 'shield_bash' : 'push') : strikeOf(w.base, 0, h);
  if (!n || !R.has(n)) n = strikeOf(w.base, 0, h); const v = n + (e >= SFB.grow || k === 'final' ? '@a' : e <= -SFB.grow ? '@r' : ''); return v !== n && R.has(v) ? v : n;
}
const hitT = (n) => { const I = libInfo(n), v = I && I.ev && I.ev.find((x) => /^(hit|shove)$/.test(x[1])); return v ? v[0] : I ? I.d * 0.4 : 0.36; };
const left = (x) => Math.max(0, (warpT(x.hit, x.e.W) - warpT(Math.min(x.e.t, x.hit), x.e.W)) / Math.max(0.05, x.r)); // du geste retenu jusqu'au contact (s)

function start(m, x, n) { // lance le clip n ; x garde l'entrée d'anim_flow et sa vitesse
  const u = m.userData; u.strike = n; u.stkM = 0; const e = u.rig.play(m, n); if (!e || e.D === undefined || e.D.name !== n) return false;
  x.e = e; x.c = n; x.r = e.rate; x.hit = hitT(n); u.anim = 'attack'; u.t = 0; return true;
}
function look(app, s, i, a, m) { // les yeux disent la cible ; ceux d'un menteur filent à côté
  const t = meshOf(app, a.t); if (a.k === 'flee' || !t || t === m) { if (a.k === 'flee' && t) holdLook(m, { x: 2 * m.position.x - t.position.x, z: 2 * m.position.z - t.position.z, h: 1.2, sec: 2, pri: 3 }); return; }
  faceToward(m, t.position.x, t.position.z); const dx = t.position.x - m.position.x, dz = t.position.z - m.position.z;
  if (a.k === 'feint') holdLook(m, { x: t.position.x - dz * 0.6, z: t.position.z + dx * 0.6, h: 0.6, sec: 2, pri: 3 }); else holdLook(m, { m: t, h: a.k === 'dodge' ? 0.4 : a.k === 'final' ? 1.5 : 1.25, sec: 2, pri: 3 });
}
function reach(s, i, a) { const p = getNpc(s, i, N), q = getNpc(s, a.t, M); return Math.max(Math.abs(p.gridX - q.gridX), Math.abs(p.gridY - q.gridY)) <= Math.max(1, armOf(s, i, p).range | 0); }

function arm(app, s, i, a, m) { // le corps annonce : il arme, et retient
  const x = { n: S.n, e: null, c: '', r: 1, hit: 0, go: false, used: false, k: a.k, beast: !human(m), t0: S.t, stop: 0 }; B.set(i, x); look(app, s, i, a, m); if (i === s.playerIdx) return;
  const k = a.k === 'feint' ? a.as || 'strike' : a.k, u = m.userData;
  if (x.beast) { x.mood = u.mood; if (ATT[a.k] || a.k === 'talk') { u.mood = 'growl'; if (a.t >= 0 && reach(s, i, a) && u.rig && ATT[k]) { u.rig.play(m, 'attack'); const sp = SPECIES[u.kind], st = sp ? sp.atk : 'bite'; x.st = BSTRIKE[st] ? st : 'bite'; x.stop = BSTRIKE[x.st][0] * (k === 'heavy' ? 0.98 : k === 'quick' ? 0.45 : 0.75); } } return; }
  if (ATT[k] && a.t >= 0 && (k === 'shoot' || reach(s, i, a))) { if (start(m, x, clipOf(s, i, k, u.rig))) x.stop = (x.e.W ? x.e.W[0] : x.hit * 0.8) * (SFB.hold[k] || 0.8); }
  else if (CALM[k] && u.rig.has(CALM[k]) && start(m, x, CALM[k])) { u.strike = ''; x.stop = x.e.D.d * 0.42; x.soft = 1; }
}
function hold(m, x) { // il tient la pose, à peine vivant
  if (x.beast) { const R = m.userData.rig; if (x.stop && R && R.act === 'attack' && R.actT > x.stop) R.actT = x.stop + Math.sin(S.t * 5) * 0.012; return; }
  const e = x.e; if (!e || e.out) return; if (e.t >= x.stop) { e.rate = 0; e.t = x.stop + Math.sin(S.t * 6 + x.t0) * SFB.sway; }
}
function loose(m, x) { const e = x.e; x.e = null; if (e && !e.out && m.userData.rig.flow.act === e) { e.rate = x.r; flowPlay.cut(m.userData.rig.flow, 0.25); } } // il renonce : la garde revient

function release(app, s, i, a, m, tl) { // le geste retenu se détend, ou part maintenant, pour porter dans tl secondes
  const x = B.get(i) || {}; if (x.n !== S.n || x.go) return; const o = meshOf(app, a.t), u = m.userData; if (!o) return;
  if (!human(m)) { const sp = SPECIES[u.kind], st = sp ? sp.atk : 'bite', R = u.rig, c = contactOf(st), held = x.stop && R && R.act === 'attack' ? R.actT : 0; if (!R || tl > c - held) return; if (!held) R.play(m, 'attack'); u.mood = x.mood; x.stop = 0; x.go = true; x.at = tl; const hd = R.P && R.P.head && R.rest ? R.rest.get(R.P.head) : null; fightLate.lunge(m, o, 'beast', '', Math.max(0.05, tl), (hd ? (hd.z + (R.info.muz ? R.info.muz[1] : 0.2)) * (m.scale.x || 1) : 0.8) + reachZ(st) - 0.6); return; }
  const c = clipOf(s, i, a.k === 'feint' ? 'quick' : a.k, u.rig), ready = x.e && !x.e.out && !x.soft && a.k !== 'feint'; let need = ready ? left(x) : fightLate.time(u, c); if (tl > need) return;
  if (!ready) { if (x.e && !x.e.out) loose(m, x); if (!start(m, x, c)) return; need = left(x); } x.go = true; x.soft = 0; x.e.rate = x.r * Math.min(SFB.fast, Math.max(1, need / Math.max(0.05, tl))); x.r = x.e.rate;
  faceToward(m, o.position.x, o.position.z); const w = armOf(s, i, getNpc(s, i, N)); fightLate.lunge(m, o, famOf(w.base), x.c, Math.max(0.05, Math.min(need, tl + 0.05)), fightLate.arm(w, x.c)); if (sfHook.go) sfHook.go(app, s, i, a, m, o, tl);
}
export const sfHook = { go: null }; // sf_stage.js : un geste part (poussière, ralenti, caméra)

function answer(app, s, i, a, m) { // il pare ou il esquive juste avant que le coup arrive
  const x = B.get(i); if (!x || !human(m)) return; const br = S.br; let tl = 9, f = -1; for (const id in br.A) { const o = br.A[id]; if (+id !== i && o.t === i && o.st === 'blow' && ATT[o.k] && o.at - br.t < tl) { tl = o.at - br.t; f = +id; } }
  if (f < 0 || x.df === f || tl > 0.34) return; const am = meshOf(app, f); if (!live(am)) return; const base = armOf(s, i, getNpc(s, i, N)).base, y = B.get(f), sh = !!guardOf(s, i).shield;
  const d = a.k === 'guard' ? defendOf((y && y.c) || 'attack_sword', 0, base, sh, true, i + S.n) : ['dodge_l', 'dodge_r', 'dodge_back'][(hash2D(i, S.n * 3) >>> 0) % 3], ld = LEAD[d] || 0.14; if (tl > ld + 0.04) return;
  x.df = f; x.dt = S.t; x.dn = d; fightLate.defend(m, am, d);
}

export function stepBodies(app, dt) {
  S.t += dt; const s = app.state, cb = s && s.combat, br = cb && cb.sfm ? cb.br : null; if (!br || !br.A || !br.ph) { if (B.size) clear(app); S.cb = null; return; }
  if (S.cb !== cb) { clear(app); S.cb = cb; } S.br = br; const f = app.ctx.focus, read = br.ph === 'read'; S.n = br.n;
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k], a = br.A[i], m = meshOf(app, i); if (!a || !live(m) || !m.userData.rig) continue; const x = B.get(i), fl = getNpc(s, i, N).bitFlags; if (!(fl & FL.ALIVE) || fl & FL.ASLEEP) { B.delete(i); continue; }
    if (read) { if (!x || x.n !== br.n || x.k !== a.k) { if (x && x.e) loose(m, x); if (Math.hypot(m.position.x - f.x, m.position.z - f.z) < SFB.near) arm(app, s, i, a, m); } else hold(m, x); continue; }
    if (br.ph !== 'play') { if (x && x.e && !x.go) loose(m, x); if (x && x.beast && x.mood !== undefined && m.userData.mood === 'growl') m.userData.mood = x.mood; continue; }
    if (!x || x.n !== br.n) { if (i !== s.playerIdx && Math.hypot(m.position.x - f.x, m.position.z - f.z) >= SFB.near) continue; B.set(i, { n: br.n, k: a.k, e: null, go: false, beast: !human(m), t0: S.t }); }
    if (ATT[a.k] && a.st === 'blow' && !a.cut) { if (x && x.e && !x.go) hold(m, x); else if (x && x.beast && !x.go) hold(m, x); release(app, s, i, a, m, a.at - br.t); }
    else if (x && !x.go && (a.st === 'done' || a.cut || !ATT[a.k])) { if (x.e && (a.st === 'done' || a.cut)) loose(m, x); if (x.beast && x.stop) { x.stop = 0; m.userData.rig.actT = 9; } }
    else if (x && x.e && !x.go && ATT[a.k] && a.n > 1) loose(m, x); // il marche encore : le bras redescend
    if (a.k === 'guard' || a.k === 'dodge') answer(app, s, i, a, m);
  }
}
function clear(app) { for (const [i, x] of B) { const m = meshOf(app, i); if (!live(m)) continue; if (x.e && !x.go) loose(m, x); if (x.beast) { if (m.userData.mood === 'growl') m.userData.mood = x.mood; if (x.stop && m.userData.rig) m.userData.rig.actT = 9; } } B.clear(); }

// Le coup de l'événement e, parti de a, est-il déjà en route ? Une fois par souffle ; ceux emportés dans le même geste (swp) arrivent avec lui.
fightLate.held = (e, a) => {
  const x = B.get(e.a), br = S.br; if (!x || !x.go || !br || x.n !== br.n) return null; if (e.react === 'swp' && x.used) { HELD.add(e); return { n: x.c, t: 0.05 }; }
  if (x.used || e.react) return null; x.used = true; HELD.add(e); if (x.beast) return { n: '', t: 0 };
  const E = x.e; if (!E || E.out) return { n: x.c, t: 0 }; const t = left(x); if (e.t === 'miss' && flowPlay.warp) { a.userData.stkM = 2; const W = flowPlay.warp(a.userData, x.c, E.D); if (W && E.W) E.W[4] = W[4], E.W.m = 1; } return { n: x.c, t };
};
fightLate.going = (e) => HELD.has(e); fightLate.again = (i) => { const x = B.get(i); if (x) { x.go = x.used = false; x.e = null; x.stop = 0; } }; // les fers se sont croisés : son geste repart au travers
fightLate.busy = (i) => { const x = B.get(i), a = S.br && S.br.ph === 'play' && S.br.A[i]; return !!(x && a && x.go && !x.used && a.st === 'blow' && !a.cut); };
fightLate.pre = (i) => { const x = B.get(i); return x && x.df !== undefined && S.t - x.dt < 0.6 ? x.dn : fightLate.busy(i) ? 'busy' : ''; }; // déjà paré ou esquivé, ou pris dans son propre coup
const foot = fightLate.onFoot; fightLate.onFoot = (m, i, c) => { const x = B.get(i); if (S.br && x && x.n === S.br.n && (S.br.ph === 'read' || x.e || x.go)) return true; return foot ? foot(m, i, c) : false; }; // pas de jeu de jambes sur un geste retenu
export const bodyMove = (i) => { const x = B.get(i); return x ? MOVES[x.k].fr + (x.go ? ' part' : x.e ? ' retenu' : '') : ''; }; // pour les essais
