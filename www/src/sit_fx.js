// www/src/sit_fx.js — Tenir le corps qui s'assied, se couche et se relève (sit_down.js dit le chemin et la pose, ici on les donne au corps) :
// u.spot et son cap tant qu'il vient, u.seat dès qu'il recule sur l'assise et jusqu'à ce qu'il soit relevé (loco.js ne marche plus, puis
// repart de là où il est). Les bancs, caisses, charrettes et lits où l'on s'est mis (gfx_use.js) et les sièges et lits de la pièce ouverte
// (gfx_interior.js : sitHold.ask) passent par ici. Au combat, à la mort, hors de vue : lâché aussitôt, comme avant.
// État du corps : u.sitS (sit_down.js, plus act : l'activité, held : le siège posé dans u.seat), u.sitD (découvert déjà assis : posé sans passage).
import { MATH_CAPS } from './data_world.js';
import { SIT, sitStep, sitClip } from './sit_down.js';
import { groundSmooth } from './loco.js';
import { bodyRadius } from './body_col.js';
import { playAction } from './anim3d.js';
import { flowPlay } from './anim_flow.js';
import { BUMP, clearSpot } from './bumps.js';
import { poseOf } from './anim_graph.js';
import { HIPS_K, ageScale } from './rig_child.js';

const FL = MATH_CAPS.FLAGS, CM = MATH_CAPS.CELL_M, B = { x: 0, y: 0, z: 0, yaw: 0, spd: 0, gy: 0 }, CHAIR = 'chair', CL = [0, 0], BLINK = 30; // BLINK : images sans être dessiné où il garde son geste (budget d'affichage)
const flow = (u) => (u.rig && u.rig.flow) || null;

function drop(G, m) { // rendu à sa marche
  const u = m.userData, S = u.sitS; if (!S) return; if (u.spot === S.sp) u.spot = null; u.lift = 0; u.sitS = null; G.sit.delete(m);
  if (u.faction === 0) u.act = null; else if (u.act === 'idle') u.act = null;
}
function play(m, name) { playAction(m, name); m.userData.actOn = name; m.userData.it = 0; }

// À sa taille : l'assise demandée est celle d'un adulte (hanche à SIT.hip de la racine) ; l'enfant, l'adolescent, le petit et le grand ont la
// hanche plus bas ou plus haut, on monte la racine d'autant (l'enfant s'enfonçait de 0,2 m dans son banc : ses pieds pendent).
function fit(u, R) {
  if (!R) return R; const L = u.look, up = SIT.hip * (1 - ((L && L.height) || 1) * (u.age === 1 ? HIPS_K : L ? ageScale(L) : 1));
  if (!R.lie) R.y += up; else if (R.hi) R.my += up; return R;
}

// m veut l'assise key ; ask(R, x, z, rad) remplit la demande (sitAsk). act : son activité ; slot : sa tranche. Rend 1 si le corps est tenu.
export function sitHold(ctx, s, G, m, i, key, ask, act, slot, dt) {
  const u = m.userData, H = G.sit || (G.sit = new Set()), off = !m.visible; let S = u.sitS; u.sitF = G.sitN; // off : pas dessiné ; on le pose tout de suite, il ne sera pas vu une image debout sur sa case
  if (off && S) { if (S.key === key && S.ph === 'on') return sitHold.hid(G, m, key); if (S.key !== key || !blink(G, S)) { drop(G, m); S = null; } }
  const fl = s.dv.getUint32(i * 64 + 32, true); if (!(fl & FL.ALIVE) || fl & (FL.COMBAT | FL.DEAD | FL.FLEE)) { if (S) drop(G, m); return 0; }
  if (u.seat && !(S && u.seat === S.P)) return 0; // un autre le porte (roulier, cavalier)
  const want = !S || S.key === key, p = m.position, mv = u.mv;
  if (S && want) fit(u, ask(S.R, p.x, p.z, S.R.rad)); // l'objet poussé emmène son assis
  if (!S) {
    const R = fit(u, ask({}, p.x, p.z, Math.min(0.5, bodyRadius.fromMesh(m)))); if (!R) return 0;
    S = u.sitS = { ph: 'go', t: 0, R, key }; H.add(m);
    if (off || (u.sitD && G.sitN - u.sitD < 3) || !mv || !G.sitOn || Math.hypot(R.fx - p.x, R.fz - p.z) > SIT.far) { sitStep.on(S, ground(ctx, R, p.y)); S.late = 1; } // il y était déjà
  }
  S.i = i; if (want) { S.act = act; S.slot = slot; }
  return step(ctx, s, G, m, S, want, dt);
}
// Pas dessiné (hors champ, budget d'affichage) : assis, ou pour quelques images, il garde sa place (rendu à sa case, son éloignement changeait et il clignotait) ; sinon,
// quand on le verra il sera déjà assis.
sitHold.hid = (G, m, key) => {
  const u = m.userData, S = u.sitS; u.sitD = G.sitN; u.sitF = G.sitN;
  if (S && S.key === key && (S.ph === 'on' || blink(G, S)) && (!u.seat || u.seat === S.P)) { if (S.ph === 'go') return 0; u.seat = S.P; G.drv.add(m); G.held.add(m); return 1; }
  if (S) drop(G, m); return 0;
};
// Où il se retrouve debout : hors des boîtes dures (une caisse contre le banc), sinon la marche l'en éjecterait d'un coup en le reprenant.
function standAt(ctx, m, S) {
  const A = S.A, B = ctx.hmap && ctx.hmap.bumps, r = Math.min(BUMP.reg, bodyRadius.fromMesh(m) + 0.02); if (!B) return;
  clearSpot.hard(B, A.x, A.z, 2 * A.x - S.R.x, 2 * A.z - S.R.z, r, CL); if (Math.hypot(CL[0] - A.x, CL[1] - A.z) < 0.9) { A.x = CL[0]; A.z = CL[1]; }
}
const blink = (G, S) => G.sitN - (S.vis | 0) < BLINK, ground = (ctx, R, y) => (ctx.hmap ? groundSmooth(ctx.hmap, R.fx, R.fz) : y);

function step(ctx, s, G, m, S, want, dt) {
  const u = m.userData, p = m.position, mv = u.mv || (u.mv = { vx: 0, vz: 0, yaw: m.rotation.y, lean: 0, bank: 0 }), R = S.R;
  B.x = p.x; B.y = p.y; B.z = p.z; B.yaw = m.rotation.y; B.spd = u.spd || 0; B.gy = S.A && !ctx.hmap ? S.gy : ground(ctx, S.ph === 'out' && S.A ? { fx: S.A.x, fz: S.A.z } : R, p.y); if (S.ph === 'go') S.gy = p.y;
  const ph = sitStep(S, want, B, dt); if (m.visible) S.vis = G.sitN;
  if (!ph) { drop(G, m); return 0; }
  if (ph === 'go') { // il vient à pied, s'arrête, se retourne
    u.act = 'idle'; u.faceT = S.face ? S.yaw : undefined; if (S.face) mv.yaw = S.yaw; if (S.sp) { S.sp.tx = undefined; u.spot = S.sp; } return 0;
  }
  if (u.spot === S.sp) u.spot = null;
  u.seat = S.P; u.faceT = undefined; G.drv.add(m); G.held.add(m); u.lift = R.lie && R.hi ? 0.5 : 0; // u.lift : couché en hauteur (anim_graph : sleep_bed, sur le dos)
  if (ph === 'out') {
    if (S.ev) { standAt(ctx, m, S); const far = Math.hypot((s.dv.getInt16(S.i * 64 + 4, true)) * CM - S.A.x, (s.dv.getInt16(S.i * 64 + 6, true)) * CM - S.A.z) > 1.2; S.rate = far ? 1.25 : 1; play(m, far ? 'walk' : 'idle'); } // il a où aller : il se lève plus vite
    u.act = 'idle'; return 1;
  }
  const was = u.act, c = R.lie ? 'sleep_curled' : poseOf(was) === CHAIR ? was : sitClip(S.act, S.slot);
  if (S.ev || S.late) { S.clip = c; play(m, c); if (S.late) { S.late = 0; const F = flow(u); if (F) flowPlay.settle(F); } }
  if (was !== 'talk' || R.lie || ph !== 'on') S.tk = 0; else if ((S.tk -= dt) <= 0) { S.tk = 4.5; u.act = c; if (flow(u)) u.rig.play(m, 'talk'); } // il parle assis : les mains seulement
  u.act = ph === 'in' ? S.clip : c; return 1;
}

// Fin de l'image : la pièce ouverte (sitHold.ask, posé par gfx_interior), puis ceux dont plus personne ne demande l'assise se relèvent.
sitHold.ask = new Map(); // u -> { i, key, ask, act }
sitHold.end = (ctx, s, G, dt) => {
  let n = 0; const H = G.sit || (G.sit = new Set());
  for (const [u, q] of sitHold.ask) { const m = ctx.entityMeshes.get(u.entityId); if (m && m.userData === u && u.sitF !== G.sitN) n += sitHold(ctx, s, G, m, q.i, q.key, q.ask, q.act, Math.floor(s.minute / 20) + q.i, dt); }
  sitHold.ask.clear();
  for (const m of H) { const u = m.userData, S = u.sitS; if (u.sitF === G.sitN || !S) { if (!S) H.delete(m); continue; } const fl = s.dv.getUint32(S.i * 64 + 32, true); if ((!m.visible && !blink(G, S)) || !(fl & FL.ALIVE) || fl & (FL.COMBAT | FL.DEAD | FL.FLEE) || (u.seat && u.seat !== S.P)) { drop(G, m); continue; } n += step(ctx, s, G, m, S, false, dt); }
  G.sitN = (G.sitN | 0) + 1; G.sitOn = true; return n;
};
