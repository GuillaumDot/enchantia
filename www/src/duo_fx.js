// www/src/duo_fx.js — Les gestes à deux joués sur les corps (rendu ; duo.js dit qui et quoi). Une scène a ses phases : chacun fait son pas
// jusqu'à 1 m de l'autre (duo_near.pin), ils se regardent et se font face, et seulement alors les deux gestes partent, calés : les deux
// mains arrivent au même point au même instant. L'objet est dans la main qui donne, passe dans celle qui prend, disparaît dans son sac ;
// un signe de tête, chacun reprend sa route. La simulation n'attend pas : si sa case avance, le corps finit son geste puis la rattrape.
// Trois scènes à la fois au plus, celles du héros d'abord. Tout se coupe net : combat, menace, corps caché, assis, chargé, parti trop loin.
//  - feedDuo(app, ev) : les événements du cœur (anim_sim.feedSimAnim) ; rend ceux dont les corps s'occupent ici ;
//  - stepDuo(ctx, s, dt) : chaque image, après la routine des habitants et les autres gestes (anim_sim.stepSimAnim).
// État sur le corps : u.duo (la scène), u.duoP (sa place). stepDuo.log : les derniers contacts mesurés (paume à paume, m).
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { reachFor } from './anim_touch.js';
import { npcActivity } from './npc_routine.js';
import { handItem } from './hand_give.js'; import { activeWork } from './work_act.js';
import { DUO, duoOf, duoList, duoStep } from './duo.js';
import { stepNear } from './duo_near.js';
import { across, KEEP } from './stall_keep.js'; // de part et d'autre d'un étal

const CM = MATH_CAPS.CELL_M, FL = MATH_CAPS.FLAGS, N = {}, L = [], NONE = new Set(), READS = new Set(duoOf.reads), vA = new THREE.Vector3(), vB = new THREE.Vector3(), P2 = [0, 0];
const { pin, back, face, play, here, toward, low, held, rigOf } = stepNear, sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const FEAR = /^(fear|engage|alert)$/;

// Ce qui empêche ce corps d'être à deux ('' : rien).
function bar(s, S, k) {
  const m = S.m[k], i = k ? S.b : S.a, u = m.userData, n = getNpc(s, i, N), P = i === s.playerIdx;
  if (!rigOf(m) || u.hide) return 'hid'; if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.ASLEEP | FL.COMBAT)) return 'flag';
  if (held(u)) return 'held'; if (FEAR.test(u.mood || '') || (s.th && s.th[i] && s.th[i].st)) return 'fear';
  if (!S.hero && u.tkT > 0) return 'talk'; // le héros lui parle
  if (P && activeWork(s, i)) return 'work'; // il coupe, il mine : un cadeau glissé au passage ne le détourne pas
  if (P) return S.cell && S.cell !== n.gridX * 8192 + n.gridY ? 'gone' : '';
  return Math.hypot(n.gridX * CM - m.position.x, n.gridY * CM - m.position.z) > DUO.lag ? 'gone' : '';
}

// Où le corps va se tenir de lui-même : sa place du moment, ou sa case s'il marche encore.
function stand(m, n, o) { const u = m.userData, sp = u.spot, cx = n.gridX * CM, cz = n.gridY * CM; if (sp && (sp.tx === undefined || (sp.tx === cx && sp.tz === cz))) { o[0] = sp.x; o[1] = sp.z; return o; } here(m, o); if (u.spd > 0.2 || Math.hypot(o[0] - cx, o[1] - cz) > 1.9) { o[0] = cx; o[1] = cz; } return o; }

const why = (k) => { stepDuo.why[k] = (stepDuo.why[k] | 0) + 1; };
function open(app, sc) {
  const s = app.state, M = app.ctx.entityMeshes, P = s.playerIdx, A = M.get(sc.a + 1), B = M.get(sc.b + 1); if (!A || !B) return false; // l'autre n'est pas là : pas de poignée de main dans le vide
  const cur = L.find((x) => x.k === sc.k); if (cur) { cur.next = sc; return true; } // les mêmes, encore : à la suite
  const S = duoStep.open(sc); S.m = [A, B]; S.hero = sc.a === P || sc.b === P; S.cell = 0; const no = bar(s, S, 0) || bar(s, S, 1) || (A.userData.duo || B.userData.duo ? 'busy' : ''); if (no) { why('open:' + no); return false; }
  if (L.length >= DUO.max) { const k = S.hero ? L.findIndex((x) => !x.hero) : -1; if (k < 0) return false; close(s, L[k], true); }
  const a = getNpc(s, sc.a, {}), b = getNpc(s, sc.b, {}), pa = stand(A, a, [0, 0]), pb = stand(B, b, [0, 0]), d = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
  if (S.hero) { const h = sc.a === P ? a : b; S.cell = h.gridX * 8192 + h.gridY; }
  S.low = [low(A.userData), low(B.userData)]; S.pin = [pa, pb]; S.hd = ['R', 'R']; S.pm = [new THREE.Vector3(), new THREE.Vector3()]; S.pf = [0, 0]; S.fr = 0; S.item = null;
  const X = S.low[0] || S.low[1] || !S.beats.some((q) => q.k !== 'say') ? null : across(s, sc.a, sc.b); if (X) { S.over = 1; S.touch = S.hero ? DUO.overHero : DUO.over; S.gap = 2 * KEEP.lean; S.pin = across.pins(X); } else  if (d > (S.hero ? DUO.come : DUO.far) + 0.05) { if (d > 6.5) return false; S.ph = 'sign'; } // trop loin : un signe de tête
  else {
    const fix = (i, n, u, k) => i === P || S.low[k], busy = (i) => { const q = npcActivity(s, i); return !!(q && q.arrived && q.act === 'work' && !(q.with >= 0)); };
    const fa = fix(sc.a, a, A.userData, 0), fb = fix(sc.b, b, B.userData, 1), wa = !fa && busy(sc.a), wb = !fb && busy(sc.b);
    const mv = fa || fb ? (fa ? 0 : 1) | (fb ? 0 : 2) : wa === wb ? 3 : wa ? 2 : 1, gap = S.gap = S.low[0] || S.low[1] ? DUO.low : S.gap; // qui est à l'ouvrage reste à sa place, l'autre vient
    const Q = d >= 0.85 && d <= gap + 0.15 ? [pa[0], pa[1], pb[0], pb[1]] : duoStep.place(pa[0], pa[1], pb[0], pb[1], gap, mv, S.hero ? DUO.come - 1 : 2.3); // pour le héros, il fait tout le chemin
    if (Q) { S.pin = [mv & 1 ? toward(s, pa[0], pa[1], Q[0], Q[1]) : pa, mv & 2 ? toward(s, pb[0], pb[1], Q[2], Q[3]) : pb]; }
  }
  A.userData.duo = B.userData.duo = S; L.push(S); return true;
}

function tool(u, off) { // l'outil de métier passe à la ceinture le temps du geste, puis revient en main
  for (const K of u.rig.lods || []) { if (!K || !K.root) continue; const t = K.duoTm === undefined ? (K.duoTm = K.root.getObjectByName('ToolMount') || null) : K.duoTm; if (!t) continue;
    if (off) { if (t.visible && t.children.length) { t.visible = false; K.duoOff = 1; } } else if (K.duoOff) { t.visible = true; K.duoOff = 0; } }
}
function handOf(u) { // la main libre : 'R', 'L' (la droite tient une arme, une torche), '' (les deux prises)
  const G = u.gripS, K = u.rig.lods[u.rig.cur], full = (e, side) => !!(e && e.obj && e.obj.parent && K && K.sock && (e.obj.parent === K.sock['Socket_Hand' + side])); if (!G || !K) return 'R';
  return !full(G.R, 'R') ? 'R' : !full(G.L, 'L') ? 'L' : '';
}

function close(s, S, cut) {
  const k = L.indexOf(S); if (k >= 0) L.splice(k, 1); handItem.free(S.item); S.item = null;
  for (let j = 0; j < 2; j++) {
    const m = S.m[j], u = m.userData, r = u.reach, i = j ? S.b : S.a; if (u.duo !== S) continue; u.duo = null; tool(u, false);
    if (r && r === S['r' + j]) r.t = Math.max(r.t, r.a + r.h); if (cut && u.pint && u.pint.duo === S) u.pint.t = Math.max(u.pint.t, u.pint.h + 0.12); // la main retombe
    if (i !== s.playerIdx) back(m, getNpc(s, i, N));
  }
}

function gest(S, j, c, side, a, hold) { // le corps j fait le geste c, la main `side` au point commun dans a secondes
  const m = S.m[j], u = m.userData, e = play(m, c); if (!e) return; const ph = u.pint && u.pint.t === 0 && u.pint.n === c;
  if (u.lodNear === false) return; if (side === 'L' && !ph) play(m, 'nod'); target(S, j, ph, vA); const r = reachFor(m, vA.x, vA.y, vA.z, { hand: side, in: a, hold, out: 0.4, lean: S.over ? DUO.lean : 0 }); if (ph) u.pint.duo = S; else S['r' + j] = r;
}

// Le point où va la main du corps j : la paume si le corps physique la porte, sinon le poignet (8 cm en retrait).
function target(S, j, palm, o) {
  const A = S.m[0].position, B = S.m[1].position, m = S.m[j], me = m.position, he = S.m[1 - j].position, dx = he.x - me.x, dz = he.z - me.z, d = Math.hypot(dx, dz) || 1, b = S.beats[S.i] || {}, w = S.low[0] || S.low[1];
  const h = w ? 0.86 : S.over ? DUO.hOver : DUO.h, sc = (S.m[0].scale.y + S.m[1].scale.y) / 2; o.set((A.x + B.x) / 2, (A.y + B.y) / 2 + h * sc, (A.z + B.z) / 2);
  if (b.k === 'care') { if (j) return o; o.set(he.x - (dx / d) * 0.2, he.y + (w ? 0.75 : 1.2) * S.m[1].scale.y, he.z - (dz / d) * 0.2); return o; }
  const give = b.k === 'pass' && j === b.from, off = (b.k === 'shake' ? 0.012 : b.item === 'copper' ? 0.05 : 0.075) + (palm ? 0 : 0.08);
  if (b.k === 'shake' && S.t > b.hit) o.y += Math.sin((S.t - b.hit) * 11) * 0.025 * Math.max(0, 1 - (S.t - b.hit) / 0.8); // on se la serre
  else if (b.k === 'pass') o.y += give ? -0.02 : 0.03;
  o.x -= (dx / d) * off; o.z -= (dz / d) * off; return o;
}

function begin(S) { // un temps commence
  const b = S.beats[S.i], g = b.k === 'pass' ? b.from : 0, t = 1 - g, ug = S.m[g].userData, ut = S.m[t].userData; S.late = null; S.r0 = S.r1 = null; S.got = 0; handItem.free(S.item); S.item = null;
  if (b.k === 'say') { play(S.m[0], b.ca); S.late = [b.hit, 1, b.cb]; return; }
  if (!S.low[0]) tool(S.m[0].userData, true); if (!S.low[1]) tool(S.m[1].userData, true);
  S.hd[g] = S.low[g] ? '' : handOf(ug); S.hd[t] = S.low[t] ? '' : handOf(ut);
  if (b.k === 'shake') { if (S.hd[0] !== 'R' || S.hd[1] !== 'R') { play(S.m[0], 'nod'); S.late = [0.3, 1, 'nod']; S.hd[0] = S.hd[1] = ''; return; } for (let j = 0; j < 2; j++) gest(S, j, 'handshake', 'R', b.hit, 0.7); return; } // main prise : un signe de tête
  if (b.item) { S.item = handItem(b.item); S.par = S.m[g].parent; if (S.par) S.par.add(S.item); }
  if (b.k === 'care') { gest(S, 0, S.m[0].userData.rig.has('heal_ally') ? 'heal_ally' : 'use', S.hd[0] || 'R', b.hit, 0.8); if (!S.low[1]) S.late = [0.25, 1, 'hold_wound', { for: 1.2 }]; return; }
  const no = (j) => !S.hd[j] && !S.low[j]; // les deux mains prises (lance et bouclier) : on ne lui tend rien, il ne tend rien
  if (no(g)) { play(S.m[g], 'nod'); S.late = [0.3, t, 'nod']; S.hd[t] = ''; handItem.free(S.item); S.item = null; return; }
  if (S.hd[g]) gest(S, g, 'give', S.hd[g], b.hit, 0.2); if (S.hd[t]) S.late = [0.15, t, 'take']; else if (no(t)) S.late = [0.25, t, 'nod'];
}

function keep(s, S) { // le héros a bougé dans sa case : l'autre reprend sa distance
  const h = S.a === s.playerIdx ? 0 : 1, q = S.pin[1 - h]; if (S.over || S.low[1 - h] || S.ph === 'sign') return;
  here(S.m[h], P2); const d = Math.hypot(P2[0] - q[0], P2[1] - q[1]); if (d > S.gap - 0.17 && d < S.gap + 0.25) return;
  const Q = duoStep.place(q[0], q[1], P2[0], P2[1], S.gap, 1, 2.3); if (Q) S.pin[1 - h] = toward(s, q[0], q[1], Q[0], Q[1]);
}
function live(s, S, dt) { // la phase en cours, une image
  if (S.hero) keep(s, S);
  for (let j = 0; j < 2; j++) {
    const m = S.m[j], u = m.userData, i = j ? S.b : S.a, P = i === s.playerIdx;
    if (!P && !S.low[j] && S.ph !== 'sign') pin(m, getNpc(s, i, N), S.pin[j][0], S.pin[j][1]); if (!P && !S.low[j]) u.act = 'idle'; u.fgT = Math.max(u.fgT || 0, 3); u.stT = 0;
    if (S.ph !== 'near' || u.spd < 0.25) face(m, S.m[1 - j], 0.4, 3);
  }
  if (S.fresh) { S.fresh = 0; if (S.ph === 'act') begin(S); else if (S.ph !== 'near') { handItem.free(S.item); S.item = null; const f = S.ph === 'end' && S.fin; for (let j = 0; j < 2; j++) { if (f && f[j] && !S.low[j]) play(S.m[j], f[j]); else S.m[j].userData.nodK = 1; } } }
  if (S.ph !== 'act') return;
  if (S.late && S.t >= S.late[0]) { const q = S.late; S.late = null; if (q[2] === 'take') gest(S, q[1], 'take', S.hd[q[1]], 0.45, 0.2); else if (S.low[q[1]]) S.m[q[1]].userData.nodK = 1; else play(S.m[q[1]], q[2], q[3]); }
  for (let j = 0; j < 2; j++) { const u = S.m[j].userData, q = u.pint; if (q && q.duo === S && q.p) target(S, j, true, q.p); else if (u.reach && u.reach === S['r' + j]) target(S, j, false, u.reach.p); } // le point commun suit les deux corps
}

export function stepDuo(ctx, s, dt) {
  stepNear(ctx, s, dt);
  for (let k = L.length - 1; k >= 0; k--) {
    const S = L[k]; if (!S) continue; let still = true, faced = true, stop = s.combat ? 'combat' : bar(s, S, 0) || bar(s, S, 1); S.fr++;
    for (let j = 0; j < 2 && !stop; j++) {
      const m = S.m[j], u = m.userData, o = S.m[1 - j].position; if (S.m[j].userData.duo !== S) { stop = 'other'; break; } here(m, P2);
      if (u.spd > 0.2 || (u.spot === u.duoP && u.duoP && Math.hypot(P2[0] - S.pin[j][0], P2[1] - S.pin[j][1]) > DUO.arrive)) still = false;
      if (!S.low[j] && Math.abs(wrap(Math.atan2(o.x - m.position.x, o.z - m.position.z) - m.rotation.y)) > DUO.turn) faced = false;
    }
    const d = Math.hypot(S.m[0].position.x - S.m[1].position.x, S.m[0].position.z - S.m[1].position.z), ph = duoStep(S, { stop, still, faced, d }, dt);
    if (ph === 'cut' || ph === 'over') { const nx = ph === 'over' ? S.next : null; if (stop) why(stop); close(s, S, ph === 'cut'); if (nx) open({ state: s, ctx }, nx); continue; }
    live(s, S, dt);
  }
}
stepDuo.log = []; stepDuo.why = {}; stepDuo.list = L; // relevés (tests, planches de mesure)

// Après la pose finale d'un corps : sa paume, l'objet dessus ; à l'instant du contact, il passe dans l'autre main.
function palm(R, K, u, m) {
  const S = u.duo, b = S.beats[S.i], j = m === S.m[1] ? 1 : 0, side = S.hd[j], sk = K.sock && K.sock['Socket_Hand' + (side || 'R')]; if (!b || b.k === 'say') return;
  if (sk && side) { sk.getWorldPosition(S.pm[j]); S.pf[j] = S.fr; }
  const both = S.pf[0] >= S.fr - 1 && S.pf[1] >= S.fr - 1; if (both && S.hd[0] && S.hd[1] && S.t >= b.hit && !S.got) { S.got = 1; S.gapH = S.pm[0].distanceTo(S.pm[1]); if (stepDuo.log.length > 60) stepDuo.log.shift(); stepDuo.log.push({ a: S.a, b: S.b, k: b.k, item: b.item || '', palm: +S.gapH.toFixed(3), d: +Math.hypot(S.m[0].position.x - S.m[1].position.x, S.m[0].position.z - S.m[1].position.z).toFixed(2) }); }
  const o = S.item; if (!o) return; let g = b.k === 'pass' ? b.from : 0; const sat = b.k === 'pass' && !S.hd[g]; if (sat) g = 1 - g; // assis, à genoux : l'objet paraît dans la main venue le prendre
  if (!S.hd[g] || S.pf[g] < S.fr - 1 || (sat && S.t < b.hit)) { o.visible = false; return; }
  let k = 0; if (b.k === 'pass' && !sat && S.t > b.hit) { if (!S.hd[1 - g]) { target(S, g, true, vB); k = sm((S.t - b.hit) / 0.3); if (!S.low[1 - g]) { const he = S.m[1 - g].position; vB.x += (he.x - vB.x) * 0.55; vB.z += (he.z - vB.z) * 0.55; } } // glissé à la ceinture
     else if (S.got && S.gapH < 0.45) { vB.copy(S.pm[1 - g]); k = sm((S.t - b.hit) / 0.16); }
     else if (S.over) { const A = S.pin[g], B = S.pin[1 - g], d = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; vB.set((A[0] + B[0]) / 2 + ((B[0] - A[0]) / d) * 0.2, Math.min(S.m[0].position.y, S.m[1].position.y) + 0.95, (A[1] + B[1]) / 2 + ((B[1] - A[1]) / d) * 0.2); k = sm((S.t - b.hit) / 0.3); } } // trop loin pour se toucher : posé sur le comptoir, devant l'autre
  o.position.copy(S.pm[g]); if (k > 0) o.position.lerp(vB, k); const A = S.m[g].position, B = S.m[1 - g].position;
  o.rotation.y = Math.atan2(B.x - A.x, B.z - A.z); const z = Math.min(sm((sat ? S.t - b.hit : S.t) / 0.22), 1 - sm((S.t - b.len + 0.27) / 0.25)); o.scale.setScalar(Math.max(0.001, z)); o.visible = z > 0.02;
}
const last = ANIM_HOOKS.rigLast;
ANIM_HOOKS.rigLast = (R, K, u, dt, m) => { if (last) last(R, K, u, dt, m); if (u.duo && u.duo.ph === 'act' && u.lodNear !== false) palm(R, K, u, m); };

// Les événements du cœur. En combat, rien : les gestes de soin gardent leur chemin (anim_live.js).
export function feedDuo(app, ev) {
  const s = app.state; if (!s || s.combat || !app.ctx || !app.ctx.entityMeshes) return NONE; let any = false; for (const e of ev) if (READS.has(e.t)) { any = true; break; } if (!any) return NONE;
  const q = duoList(ev, s.playerIdx); for (const sc of q.L) if (!open(app, sc) && (sc.a === s.playerIdx || sc.b === s.playerIdx)) for (const i of [sc.a, sc.b]) { const m = app.ctx.entityMeshes.get(i + 1); if (m) m.userData.nodK = 1; } // les bras pris, assis : un signe de tête
  return q.used;
}
