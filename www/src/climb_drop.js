// www/src/climb_drop.js — La chute vue (rendu). Le corps lâché tombe en chute libre depuis la hauteur où on le voyait (g = 9,81 : plus de
// glissade lente vers le sol), contre la paroi d'où il part, les bras qui battent si le vide dépasse 0,6 m ; au contact, poussière et
// bruit, puis la réception que dicte climb_land.landOf (amortie, main au sol, roulade, lourde, à terre). Tombé à terre et blessé, il se
// relève blessé (u.upK, anim_graph.transition) ; il revient ensuite à sa case en marchant. Qui lâche exprès le bas d'une paroi (why 'jump')
// se suspend d'abord 0,4 s bras tendus (clips_climb2 climb_drop), le corps descendu de la longueur des bras, puis tombe.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { playAction } from './anim3d.js';
import { spawnParticles } from './vfx3d.js';
import { playAt } from './audio.js';
import { LAND, landOf, dropAt } from './climb_land.js';
import { climbLevel, breathNow } from './climb.js';
import { loadOf } from './body.js';
import { stepLocomotion } from './loco.js';

const CM = MATH_CAPS.CELL_M, FL = MATH_CAPS.FLAGS, N = {}, D = new Map(), STAY = 6; // s : le corps garde sa place près de la paroi après la réception
const HANG = { t: 0.4, arm: 0.6, min: 0.3, let: 18 }; // lâcher le bas d'une paroi : 0,4 s suspendu, le corps descend de la longueur des bras

// Le corps m (être e.idx) lâche prise : événement climb_fall { h, dmg, why } du cœur. app.ctx pour la poussière.
export function dropBody(app, s, m, e) {
  const u = m.userData, mv = stepLocomotion.mv(m), n = getNpc(s, e.idx, N), x = s.ext[e.idx], bone = (x && x.bone) | 0, inj = n.injuryFlags | 0;
  const b = breathNow(s, e.idx), alive = !!(n.bitFlags & FL.ALIVE), y = Math.max(0, mv.lift || 0, u.lift || 0);
  const kind = alive ? landOf(e.h, { lvl: climbLevel(s, e.idx, n), load: loadOf(n).ratio, legs: !!((inj | bone) & 12), wind: b.max > 0 ? b.st / b.max : 1, bone: e.dmg > 0 && !!(bone & 15) }) : '';
  u.off = [m.position.x - n.gridX * CM, m.position.z - n.gridY * CM]; // au pied de la paroi, pas au centre de sa case
  const hang = alive && e.why === 'jump' && y > HANG.min && !!u.rig && u.rig.has('climb_drop'); // on se suspend bras tendus avant de lâcher
  D.set(m, { y: hang ? Math.max(0, y - HANG.arm) : y, y0: y, hang: hang ? HANG.t : 0, t: 0, h: e.h, kind, dmg: e.dmg | 0, cx: n.gridX, cy: n.gridY, i: e.idx, on: 0, ctx: app.ctx });
  u.lift = mv.lift = y; u.faceLock = true; if (hang) u.rig.play(m, 'climb_drop'); else air(m, D.get(m)); // face à la paroi jusqu'à la fin (loco ne le retourne pas)
}
const air = (m, d) => { const u = m.userData; if (d.kind && d.y > LAND.air && u.rig && u.rig.has('fall_air')) u.rig.play(m, 'fall_air'); }; // les bras battent si le vide dépasse 0,6 m

function land(m, d) {
  const u = m.userData; d.on = 1; d.t = 0;
  if (d.h >= 1 && d.ctx && d.ctx.vfx) { spawnParticles(d.ctx.vfx, 'dust', m.position.x, m.position.y + 0.2, m.position.z, 10, 0.9, 1.2, { size: 0.6 }); playAt('syn_thud', m.position.x, m.position.y, m.position.z, Math.min(1, 0.35 + d.h / 6)); }
  if (!d.kind || !u.rig) return;
  if (d.kind === 'down') { u.upK = d.dmg > 0 ? 'hurt' : ''; u.koV = 0; playAction(m, 'fall'); }
  else { playAction(m, 'idle'); u.rig.play(m, d.kind); } // la tenue de chute (bras qui battent) cède la place à la station debout, la réception se joue dessus
}

// Chaque image (climb_fx.stepClimbFx) : la chute, la réception, puis la place rendue.
export function stepDrop(s, dt) {
  for (const [m, d] of D) {
    const u = m.userData; d.t += dt;
    if (m.parent === null) { D.delete(m); continue; }
    if (d.hang > 0) { const G = u.grip; if (G) { const q = Math.min(1, dt * HANG.let); G.w[0] -= G.w[0] * q; G.w[1] -= G.w[1] * q; } // les mains quittent vite les prises basses pour le rebord (sinon tirées vers la hanche)
      d.hang = Math.max(0, d.hang - dt); const k = 1 - d.hang / HANG.t, y = d.y0 + (d.y - d.y0) * k * k * (3 - 2 * k); u.lift = y; if (u.mv) u.mv.lift = y; if (!d.hang) { d.t = 0; air(m, d); } continue; } // bras qui se tendent, puis on lâche
    if (!d.on) { const y = dropAt(d.y, d.t); u.lift = y; if (u.mv) u.mv.lift = y; if (y <= 0) land(m, d); continue; }
    const n = getNpc(s, d.i, N);
    if (d.t > STAY || n.gridX !== d.cx || n.gridY !== d.cy) { u.off = null; u.faceLock = false; if (u.upK === 'hurt') u.upK = ''; D.delete(m); }
  }
  return D.size;
}
stepDrop.D = D;
