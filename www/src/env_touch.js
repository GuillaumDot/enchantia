// www/src/env_touch.js — Le corps au contact du décor et des autres, à la manière des jeux de Rockstar (Euphoria : GTA IV, Red Dead)
// et de The Last of Us. Rien n'est un clip figé : la main va chercher le vrai point du décor (anim_touch.reachFor) :
//  - bousculé, frappé fort, glissant, il se rattrape : la main part vers le mur, le poteau ou l'épaule du voisin du côté où il
//    tombe, et le corps glisse jusqu'à l'appui (braceFor, appelé par anim_sim.js sur les coups, poussées, glissades, maladresses) ;
//  - qui ouvre une porte la pousse de la main (doorTouch) ;
//  - un habitant qui attend sans rien faire va s'adosser au mur, y mettre l'épaule, ou s'accouder à la barrière (Red Dead) ;
//  - près d'un cheval ou d'une vache au repos, il lui flatte l'encolure ;
//  - deux passants qui se croisent de trop près se frôlent : les épaules s'effacent (GTA).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js'; import { faceToward } from './loco.js';
import { reachFor, joltBody } from './anim_touch.js'; import { holdLook } from './body_focus.js';
import { touchPoint, leanOf, leanSpot } from './env_probe.js';
import { waitPose } from './wait_anim.js'; import { waitOf } from './npc_wait.js'; // attendre : s'asseoir, au feu ou par terre

const FL = MATH_CAPS.FLAGS, CM = MATH_CAPS.CELL_M, N = {}, TALL = /^(horse|cow|ox|stag)$/, CALM = /^(idle|idle_breath)?$/, MINE = /^(sit_|lean_|pet_|warm_|tend_)/, SOL = new WeakMap(), MT = { i: 0, mesh: null, d2: 0 };
export const ENV = { brace: 1, lean: 1, beast: 1, brush: 1, wait: 1, still: 3 }; // réglages (still : secondes d'attente avant de s'appuyer)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const rel = (m, x, z) => wrap(Math.atan2(x - m.position.x, z - m.position.z) - m.rotation.y); // + : à gauche du corps
const hand = (m, x, z) => (rel(m, x, z) > 0 ? 'L' : 'R');

function solidOf(s) { // décor seul, sans l'eau (on ne s'appuie pas sur une rivière)
  let f = SOL.get(s); if (f) return f;
  f = (x, y) => !!(s.blocked && s.blocked(x, y)) && !(s.cellAt && (s.cellAt(x, y) & 15) === 4); SOL.set(s, f); return f;
}
const atHome = (s, m, x, z) => { const n = getNpc(s, m.userData.entityId - 1, N); return Math.hypot(x - n.gridX * CM, z - n.gridY * CM) < 1.6; }; // un appui ne retient jamais le corps loin de sa case
function slide(s, m, p, gap) { // le corps va jusqu'à l'appui (loco.js : pas tenu tant que la case simulée ne change pas)
  const x = p.x + p.nx * gap, z = p.z + p.nz * gap; if (Math.hypot(x - m.position.x, z - m.position.z) > 0.08 && atHome(s, m, x, z)) m.userData.spot = { x, z };
}

// Rattrapage : m est poussé vers (dx, dz) (unitaire) avec la force k (0,5 léger … 2 projeté). Rend vrai s'il a trouvé un appui.
export function braceFor(app, m, dx, dz, k = 1) {
  const u = m && m.userData; if (!ENV.brace || !u || !u.rig || !u.rig.flow || u.beast) return false;
  const s = app.state, p = touchPoint(solidOf(s), m.position.x, m.position.z, CM, 1.2 + k * 0.25, dx, dz);
  if (p) {
    reachFor(m, p.x + p.nx * 0.04, m.position.y + 1.2 - Math.min(0.3, k * 0.12), p.z + p.nz * 0.04, { hand: hand(m, p.x, p.z), in: 0.16, hold: 0.35 + k * 0.15, out: 0.5 });
    if (!s.combat) slide(s, m, p, 0.52); return true;
  }
  const L = app.ctx.npcLife; if (!L) return false;
  for (const it of L.near) { // personne contre qui l'on tombe : on s'agrippe à son épaule, il encaisse un peu
    const o = it.mesh; if (o === m || o.userData.beast || !o.visible) continue;
    const ox = o.position.x - m.position.x, oz = o.position.z - m.position.z, d = Math.hypot(ox, oz);
    if (d < 0.25 || d > 1.35 || (ox * dx + oz * dz) / d < 0.5) continue;
    reachFor(m, o.position.x - (ox / d) * 0.2, o.position.y + 1.32 * (o.scale.y || 1), o.position.z - (oz / d) * 0.2, { hand: hand(m, o.position.x, o.position.z), in: 0.18, hold: 0.45, out: 0.5 });
    joltBody(o, rel(o, m.position.x, m.position.z), 0.35); return true;
  }
  return false;
}

// Une porte s'ouvre en (x, y) (case) : la personne la plus proche la pousse de la main.
export function doorTouch(app, x, y) {
  const s = app.state, wx = x * CM, wz = y * CM; let best = null, bd = 2.7;
  const pm = app.ctx.entityMeshes.get(s.playerIdx + 1), cand = (app.ctx.npcLife ? app.ctx.npcLife.near.map((it) => it.mesh) : []).concat(pm ? [pm] : []);
  for (const m of cand) { if (!m || !m.userData.rig || m.userData.beast) continue; const d = Math.hypot(m.position.x - wx, m.position.z - wz); if (d < bd) { bd = d; best = m; } }
  if (!best) return false;
  const k = Math.min(0.55, bd * 0.4) / (bd || 1), tx = wx + (best.position.x - wx) * k, tz = wz + (best.position.z - wz) * k;
  reachFor(best, tx, best.position.y + 1.05, tz, { hand: hand(best, tx, tz), in: 0.22, hold: 0.25, out: 0.4 }); return true;
}

function idleLong(u, R, f, dt, mate) { // il attend sans rien faire depuis un moment (celui qui attend le héros quitte sa pose de métier) ; mate 'rest' : il dort au camp
  const st = R.flow.stance, free = !st || (mate && !MINE.test(st.D.name));
  const ok = !(f & ((mate === 'rest' ? 0 : FL.ASLEEP) | FL.COMBAT | FL.HOSTILE)) && f & FL.ALIVE && (mate || !u.act || CALM.test(u.act)) && !(u.spd > (mate ? 0.5 : 0.05)) && free && R.busy === 0 && (mate || !u.mood) && !(u.talkT > 0) && !u.reach;
  u.stT = ok ? (u.stT || 0) + dt : 0; if (u.spd > 0.3) u.wn = 0; return ok; // wn : attentes enchaînées sur place (la 2e fois il s'assoit)
}

function lean(s, m, u, R, it, now) { // s'adosser, mettre l'épaule au mur, s'accouder à la barrière
  const p = touchPoint(solidOf(s), m.position.x, m.position.z, CM, 1.7), clip = leanOf(p, m.rotation.y);
  if (!clip || !R.has(clip)) return false;
  const h = hash2D(it.i, Math.floor(now), s.seed | 0) >>> 0, at = leanSpot(p, clip); if (!atHome(s, m, at.x, at.z)) return false;
  u.spot = { x: at.x, z: at.z }; u.lnP = { clip, t: 2.5, for: 12 + (h % 18) }; return true;
}

function beast(s, m, u, L, now) { // près d'une grande bête au repos : on va lui flatter l'encolure
  for (const it of L.near) {
    const b = it.mesh, bu = b.userData; if (!bu.beast || !TALL.test(bu.kind || '') || bu.spd > 0.1) continue;
    const n = getNpc(s, it.i, N); if (n.bitFlags & (FL.HOSTILE | FL.COMBAT) || !(n.bitFlags & FL.ALIVE)) continue;
    const dx = m.position.x - b.position.x, dz = m.position.z - b.position.z, d = Math.hypot(dx, dz); if (d > 2.6 || d < 0.3) continue;
    u.spot = { x: b.position.x + (dx / d) * 0.85, z: b.position.z + (dz / d) * 0.85 }; u.lnP = { clip: 'pet_high', t: 2.5, beast: b }; return true;
  }
  return false;
}

function arrive(m, u, R, dt) { // arrivé à sa place : la posture d'appui (tenue comptée), ou la main sur la bête
  const q = u.lnP, sp = u.spot; if (!q) return;
  if (!q.fd && (q.t -= dt) > 0 && ((sp && Math.hypot(sp.x - m.position.x, sp.z - m.position.z) > 0.1) || u.spd > 0.3)) return; // il y va, ou finit de freiner
  if (!q.fd) { q.fd = 1; if (q.fx !== undefined) faceToward(m, q.fx, q.fz); if (q.beast) faceToward(m, q.beast.position.x, q.beast.position.z); } // en place : il se tourne d'abord
  if (!faceToward.ready(m, q, dt)) return;
  u.lnP = null; if (u.spd > 0.3) return;
  if (q.fx !== undefined && m.userData.mv) { holdLook(m, { x: q.fx, z: q.fz, h: 0.3, sec: 5, pri: 0 }); } // tourné vers le feu, les yeux dessus
  if (q.beast) { const b = q.beast, fx = m.position.x - b.position.x, fz = m.position.z - b.position.z, l = Math.hypot(fx, fz) || 1;
    holdLook(m, { m: b, sec: 3, pri: 1 }); if (R.play(m, 'pet_high')) reachFor(m, b.position.x + (fx / l) * 0.3, b.position.y + 1.2 * (b.scale.y || 1), b.position.z + (fz / l) * 0.3, { in: 0.45, hold: 1.2, out: 0.5 }); return; }
  R.play(m, q.clip, undefined, { for: q.for });
}

function brush(L, A) { // deux passants qui se croisent de trop près : les épaules s'effacent
  const W = L.near;
  for (let a = 0; a < W.length; a++) {
    const m = W[a].mesh, u = m.userData; if (u.beast || !u.rig || !(u.spd > 0.6) || (u.bpAt || 0) > A.t) continue;
    for (let b = a + 1; b < W.length; b++) {
      const o = W[b].mesh, v = o.userData; if (v.beast || !v.rig || (v.bpAt || 0) > A.t) continue;
      const dx = o.position.x - m.position.x, dz = o.position.z - m.position.z, d = Math.hypot(dx, dz); if (d > 0.95 || d < 0.05) continue;
      joltBody(m, rel(m, o.position.x, o.position.z), 0.3); joltBody(o, rel(o, m.position.x, m.position.z), 0.3); u.bpAt = v.bpAt = A.t + 3; break;
    }
  }
}

function one(ctx, s, L, A, it, dt) { // un être à portée : rejoindre sa place d'attente, ou en choisir une
  const m = it.mesh, u = m.userData, R = u.rig; if (u.beast || !R || !R.flow || u.lodNear === false || it.d2 > 625) return;
  if (u.lnP) { arrive(m, u, R, dt); return; }
  const mate = waitOf(s, it.i); // il attend le héros (npc_wait) : il s'assoit tout de suite
  if (mate === 'rest' && R.flow.stance && !R.flow.act && !/sleep|lie/.test(R.flow.stance.D.name) && (u.rsAt || 0) < A.t) { // assis au feu, on l'envoie dormir : il va se coucher tout de suite
    u.rsAt = A.t + 8; waitPose(ctx, s, m, u, it.i, 99, 0); return;
  }
  if (!idleLong(u, R, getNpc(s, it.i, N).bitFlags, dt, mate) || u.stT < (mate ? 1.5 : ENV.still + ((it.i * 7) % 5)) || (u.lnAt || 0) > A.t) return;
  const h = hash2D(it.i, Math.floor(A.t / 30), s.seed | 0) >>> 0, wn = (u.wn = (u.wn | 0) + 1);
  u.lnAt = A.t + (mate ? 4 : 25 + (h % 40)); u.stT = 0;
  if (!mate && ENV.beast && beast(s, m, u, L, A.t)) return;
  if (!(ENV.wait && waitPose(ctx, s, m, u, it.i, (wn & 1) === 0 || mate ? 99 : 0, h)) && ENV.lean) lean(s, m, u, R, it, A.t);
}

// Chaque image (anim_live.stepAnimLive) : L.near = êtres visibles à moins de 30 m du héros. Les recrues (faction du héros) n'y sont
// pas (npc_life les laisse à l'escouade) : elles sont reprises ici, pour s'adosser et s'asseoir comme les autres.
export function stepEnvTouch(ctx, s, dt) {
  const L = ctx.npcLife, A = ctx.animLive; if (!L || !A || s.combat) return;
  const pm = ctx.entityMeshes.get(s.playerIdx + 1); if (pm && pm.userData.lnP && pm.userData.rig) arrive(pm, pm.userData, pm.userData.rig, dt); // le héros qui attend (wait_anim)
  const slot = Math.floor(A.t * 4); if (ENV.brush && slot !== A.envS) { A.envS = slot; brush(L, A); } // quatre fois par seconde
  for (const it of L.near) one(ctx, s, L, A, it, dt);
  if (!pm) return;
  for (let i = 0; i < s.ext.length; i++) { // les recrues et compagnons humains
    const e = s.ext[i]; if (!e || !e.follow || e.tamed || i === s.playerIdx) continue;
    const m = ctx.entityMeshes.get(i + 1); if (!m || !m.visible || m.userData.faction) continue; // faction du héros seulement : les autres sont déjà dans L.near
    const dx = m.position.x - pm.position.x, dz = m.position.z - pm.position.z; MT.i = i; MT.mesh = m; MT.d2 = dx * dx + dz * dz; one(ctx, s, L, A, MT, dt);
  }
}
