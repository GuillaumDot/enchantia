// www/src/heed_fx.js — L'attention et la bouche des PNJ vus de près (rendu, retouche après fight_end ; règles et chiffres dans heed.js) :
//  - regard qui balaie : quatre fois par seconde, les êtres à plus de 2 m/s près du héros ; chaque PNJ proche sans rien de plus fort à
//    regarder pose un coup d'œil (pri 0) sur le plus proche des deux à moins de 10 m (l'autre s'il vient de regarder celui-là) ;
//  - curiosité : deux fois par seconde, un PNJ debout et désœuvré depuis 2 s, sans crainte (dread < 120), qui voit à 3 à 12 m une bête
//    apprivoisée ou un mort apaisé, fait deux ou trois pas vers elle (u.lng, l'allure par u.spdX ; deux curieux à la fois au plus), se penche 1,5 s en la fixant (pri 1),
//    parfois la main en visière ou au menton, puis revient ; une fois par chose, puis 40 à 80 s d'attente ;
//  - bouche : à la bouchée (évènement « bite » du clip), 3 à 5 mastications puis la déglutition ; à la gorgée (« sip »), la déglutition.
import './fight_end.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addUndo } from './rig_add.js';
import { holdLook } from './body_focus.js';
import { getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { HEED, heedGap, scanPick, peekPhase, chewAt, chewN } from './heed.js';

const FL = MATH_CAPS.FLAGS, N = {}, PH = {}, CH = {}, MV = new Float32Array(64), MM = [], TH = [], PK = [], PICK = [0, 0], NAMES = ['Spine', 'Head'];
const S = { t: 0, g: 0, gp: 0 }, GEST = ['shade_eyes', 'chin_stroke'], BUSY = FL.COMBAT | FL.FLEE | FL.ASLEEP;

// Chaque image (anim_sim.stepSimAnim) : balayage, curiosité, et les pas de ceux qui s'approchent.
export function stepHeed(ctx, s, dt) {
  S.t += dt; const L = ctx && ctx.npcLife; if (!L || !L.near || !ctx.entityMeshes) return;
  if ((S.g -= dt) <= 0) { S.g = HEED.scan.every; scan(ctx, L); }
  if ((S.gp -= dt) <= 0) { S.gp = 0.5; if (s && !s.combat) peekFind(ctx, s, L); }
  peekStep(dt);
}

function scan(ctx, L) {
  const c = ctx.cam, fx = c ? c.focusX : 0, fz = c ? c.focusZ : 0; let n = 0; MM.length = 0;
  for (const [, m] of ctx.seen || ctx.entityMeshes) {
    const u = m.userData; if (n >= 32 || !m.visible || u.hide || !((u.spd || 0) > HEED.scan.spd)) continue;
    if (Math.abs(m.position.x - fx) > 30 || Math.abs(m.position.z - fz) > 30) continue;
    MV[n * 2] = m.position.x; MV[n * 2 + 1] = m.position.z; MM.push(m); n++;
  }
  if (!n) return;
  for (const it of L.near) {
    const m = it.mesh, u = m.userData; if (u.beast || !u.look || u.lodNear === false || u.tkT > 0 || u.cpS || (u.hsT || 0) > S.t) continue;
    const k = scanPick(m.position.x, m.position.z, MV, n, PICK); if (!k) continue;
    const o = MM[PICK[0]] === u.hsM && k > 1 ? MM[PICK[1]] : MM[PICK[0]];
    if (holdLook(m, { m: o, sec: HEED.scan.hold, pri: 0 })) { u.hsM = o; u.hsK = (u.hsK | 0) + 1; u.hsT = S.t + heedGap(u.entityId | 0, u.hsK, HEED.scan.gap[0], HEED.scan.gap[1]); }
  }
}

function odd(s, m) { // une chose inhabituelle et sans menace : bête apprivoisée, mort apaisé
  const u = m.userData; if (!m.visible || u.hide) return false;
  if (u.beast) return u.faction === 0 && !(u.rig && u.rig.dead > 0.5);
  return !!u.ghost && u.keepVisible && !(getNpc(s, (u.entityId | 0) - 1, N).bitFlags & FL.ALIVE);
}

function peekFind(ctx, s, L) {
  TH.length = 0; const c = ctx.cam, fx = c ? c.focusX : 0, fz = c ? c.focusZ : 0; // bête apprivoisée = camp du héros : hors de L.near
  for (const [, m] of ctx.seen || ctx.entityMeshes) if (TH.length < 8 && Math.abs(m.position.x - fx) < 30 && Math.abs(m.position.z - fz) < 30 && odd(s, m)) TH.push(m);
  if (!TH.length) return; let started = 0; const P = HEED.peek;
  for (const it of L.near) {
    const m = it.mesh, u = m.userData, R = u.rig, F = R && R.flow;
    if (started >= P.per || u.beast || !F || !u.look || u.cpS || (u.cpT || 0) > S.t || u.tkT > 0 || u.lgo || (u.lng && (u.lng[0] || u.lng[1])) || (u.spd || 0) > 0.2) continue;
    if ((F.act && !F.act.out) || !(u.ivS && u.ivS.idle > P.idle)) continue;
    const n = getNpc(s, it.i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & BUSY || (n.dread | 0) >= P.dread) continue;
    for (const o of TH) {
      const dx = o.position.x - m.position.x, dz = o.position.z - m.position.z, d = Math.hypot(dx, dz);
      if (o === u.cpO || d < P.near || d > P.far || PK.reduce((a, q) => a + (q.userData.cpS && q.userData.cpS.o === o ? 1 : 0), 0) >= P.per) continue; // deux curieux à la fois par chose
      const st = Math.min(P.step, d - P.keep), k = (u.cpK = (u.cpK | 0) + 1), g = heedGap(u.entityId | 0, k * 3, 0, 1);
      u.cpS = { o, t: 0, x: (dx / d) * st, z: (dz / d) * st, f: 0, g: g < 0.5 ? GEST[g < 0.25 ? 0 : 1] : '', gd: 0 }; u.cpO = o; u.cpL = u.cpL || [0, 0]; u.lng = u.cpL;
      u.cpT = S.t + heedGap(u.entityId | 0, k, P.gap[0], P.gap[1]); holdLook(m, { m: o, sec: P.go + P.lean + P.back, pri: 1, face: true });
      PK.push(m); started++; break;
    }
  }
}

function peekStep(dt) {
  for (let k = PK.length - 1; k >= 0; k--) {
    const m = PK[k], u = m.userData, P = u.cpS; if (!P || !m.parent) { if (P) end(u); PK.splice(k, 1); continue; }
    P.t += dt; peekPhase(P.t, PH); const own = u.lng === u.cpL, mv = u.mv, walk = mv && Math.hypot(mv.vx, mv.vz) > 0.6;
    if (own) { u.cpL[0] = P.x * PH.f; u.cpL[1] = P.z * PH.f; u.spdX = dt > 0 ? (Math.abs(PH.f - P.f) * Math.hypot(P.x, P.z)) / dt : 0; } P.f = PH.f;
    u.cpW = PH.lean;
    if (P.g && !P.gd && P.t > HEED.peek.go + 0.2) { P.gd = 1; if (u.rig.has(P.g)) u.rig.play(m, P.g, undefined, { for: 1.1 }); }
    if (PH.done || !own || walk || u.tkT > 0) { end(u); PK.splice(k, 1); }
  }
}
function end(u) { if (u.lng === u.cpL) u.lng = null; if (u.cpL) u.cpL[0] = u.cpL[1] = 0; u.cpS = null; u.cpW = 0; u.spdX = 0; }

// Bouche : l'évènement du clip ouvre la mastication (ou la gorgée).
function mouthEv(name, e, m) {
  if ((name !== 'bite' && name !== 'sip') || !m || !m.userData.rig || m.userData.beast) return;
  const u = m.userData, k = (u.mthK = (u.mthK | 0) + 1), M = u.mthS || (u.mthS = { t: 0, n: 0, sip: false, on: false });
  M.t = 0; M.n = chewN(u.entityId | 0, k); M.sip = name === 'sip'; M.on = true;
}

function post(R, L, u, dt, mesh) {
  const M = u.mthS, lean = u.cpW || 0; if (!(M && M.on) && !(lean > 1e-3)) return; // jeu en pause (dt = 0) : la pose reste
  const T = addAxes(addOf(L, 'hdT', NAMES), mesh);
  if (M && M.on) { M.t += dt || 0; chewAt(M.t, M.n, M.sip, CH); addTurn(T, 'Head', T.ax, CH.nod + CH.sw); if (CH.done) M.on = false; }
  if (lean > 1e-3) { addTurn(T, 'Spine', T.ax, HEED.peek.spine * lean); addTurn(T, 'Head', T.ax, HEED.peek.head * lean); }
}
stepHeed.post = post; stepHeed.ev = mouthEv; // pour la suite de tests

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost, ev0 = ANIM_HOOKS.clipEvent;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.hdT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); if (R.flow && !u.beast) post(R, L, u, dt, mesh); };
ANIM_HOOKS.clipEvent = (name, e, m) => { if (ev0) ev0(name, e, m); mouthEv(name, e, m); };
