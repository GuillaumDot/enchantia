// www/src/climb_drop.js — La chute vue (rendu). Le corps lâché tombe en chute libre depuis la hauteur où on le voyait (g = 9,81 : plus de
// glissade lente vers le sol), contre la paroi d'où il part, les bras qui battent si le vide dépasse 0,6 m ; au contact, poussière et
// bruit, puis la réception que dicte climb_land.landOf (amortie, main au sol, roulade, lourde, à terre). Tombé à terre et blessé, il se
// relève blessé (u.upK, anim_graph.transition) ; il revient ensuite à sa case en marchant.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { playAction } from './anim3d.js';
import { spawnParticles } from './vfx3d.js';
import { playAt } from './audio.js';
import { LAND, landOf, dropAt } from './climb_land.js';
import { climbLevel, breathNow } from './climb.js';
import { loadOf } from './body.js';

const CM = MATH_CAPS.CELL_M, FL = MATH_CAPS.FLAGS, N = {}, D = new Map(), STAY = 6; // s : le corps garde sa place près de la paroi après la réception

// Le corps m (être e.idx) lâche prise : événement climb_fall { h, dmg, why } du cœur. app.ctx pour la poussière.
export function dropBody(app, s, m, e) {
  const u = m.userData, mv = u.mv || (u.mv = {}), n = getNpc(s, e.idx, N), x = s.ext[e.idx], bone = (x && x.bone) | 0, inj = n.injuryFlags | 0;
  const b = breathNow(s, e.idx), alive = !!(n.bitFlags & FL.ALIVE), y = Math.max(0, mv.lift || 0, u.lift || 0);
  const kind = alive ? landOf(e.h, { lvl: climbLevel(s, e.idx, n), load: loadOf(n).ratio, legs: !!((inj | bone) & 12), wind: b.max > 0 ? b.st / b.max : 1, bone: e.dmg > 0 && !!(bone & 15) }) : '';
  u.off = [m.position.x - n.gridX * CM, m.position.z - n.gridY * CM]; // au pied de la paroi, pas au centre de sa case
  D.set(m, { y, t: 0, h: e.h, kind, dmg: e.dmg | 0, cx: n.gridX, cy: n.gridY, i: e.idx, on: 0, ctx: app.ctx });
  u.lift = mv.lift = y; if (alive && y > LAND.air && u.rig && u.rig.has('fall_air')) u.rig.play(m, 'fall_air');
}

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
    if (!d.on) { const y = dropAt(d.y, d.t); u.lift = y; if (u.mv) u.mv.lift = y; if (y <= 0) land(m, d); continue; }
    const n = getNpc(s, d.i, N);
    if (d.t > STAY || n.gridX !== d.cx || n.gridY !== d.cy) { u.off = null; if (u.upK === 'hurt') u.upK = ''; D.delete(m); }
  }
  return D.size;
}
stepDrop.D = D;
