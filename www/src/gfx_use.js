// www/src/gfx_use.js — Assis, couché sur un objet à l'écran (obj_use.js : ext.on). Le corps est tenu sur l'assise mesurée du modèle
// (shape.js : sock_sit, sock_lie ; foot.js : emprise) : sur un banc ou un tronc, de côté face à là d'où il venait, deux places le long du banc ; sur une
// caisse, un tonneau, au milieu, tourné vers sa case d'origine ; sur une charrette, au bord du plateau, les jambes dans le vide ; couché,
// dans la longueur, sur le dos. L'objet poussé ou en plein glissement (gfx_heft) emmène son assis. Tenue par u.seat (loco.js), comme le
// roulier sur son banc (cart_fx.js) : gfx_world.carts l'appelle avant releaseDrivers, qui rend la marche à ceux qu'on ne tient plus.
import { seatOf } from './obj_use.js';
import { footOf } from './foot.js';
import { shapeOf } from './shape.js';
import { stepHeftGfx } from './gfx_heft.js';
import { boxOf } from './gfx_contact.js';
import { heightAt } from './relief.js';
import { groundSmooth } from './loco.js';

const C = 2, HIP = 0.45; // HIP : des fesses à la racine dans le clip assis (sit_tavern, comme cart_fx) ; couché, la racine est au ras de la couche (hanche mesurée 0,12 m au-dessus)
const meshOf = (ctx, s, i) => (i >= 0 && i < s.npcCount ? ctx.entityMeshes.get(s.dv.getUint32(i * 64, true)) : null);

// Pose monde de l'objet affiché : [x, y, z, cap, sx, sz] (glissement compris), ou la case nue s'il n'est pas monté.
function pose(ctx, s, o) {
  if (o.bed) return [o.it.x * C, (ctx.hmap ? groundSmooth.cell(ctx.hmap, o.room.x, o.room.y) : 0.1) + 0.05, o.it.y * C, o.it.rot, o.it.sc, o.it.sc, o.it.sc]; // lit d'une pièce : posé sur son sol (gfx_interior.open)
  const H = stepHeftGfx.H, h = H && H.handle(ctx, o);
  if (!h) return [o.x * C, ctx.grid ? heightAt(ctx.grid, o.x, o.y) : 0.1, o.y * C, 0, 1, 1, 1];
  const P = boxOf.pos(ctx, H, o, h), a = h.a;
  return [P[0], P[1], P[2], a ? a.rotation.y : h.p.rot || 0, a ? a.scale.x : h.p.sx || 1, a ? a.scale.z : h.p.sz ?? (h.p.sx || 1), a ? a.scale.y : 1];
}

// Une image. G : l'état des attelages (gfx_world) ; drv / held : ceux que l'on tient. Retourne le nombre d'êtres tenus.
export function seatUsers(ctx, s, G) {
  const U = s.wt && s.wt.use, lie = G.lie || (G.lie = new Set()), now = new Set(); let n = 0;
  if (U && U.on.size) {
    const slot = new Map(); // places déjà prises sur chaque objet (dans l'ordre où l'on s'est assis)
    for (const [i, on] of U.on) {
      const m = meshOf(ctx, s, i), k = slot.get(on[0]) | 0; slot.set(on[0], k + 1); // caché par le seul budget (npc_life : u.bgH), ou pas dessiné : sa place reste comptée, personne ne glisse sur lui
      const o = m && (m.visible || m.userData.bgH) ? seatOf.thing(s, on[0]) : null, f = o && footOf(o.k); if (!f) continue;
      const [px, py, pz, r, sx, sz, sy] = pose(ctx, s, o), c = Math.cos(r), sn = Math.sin(r);
      const x0 = f.x0 * sx, x1 = f.x1 * sx, z0 = f.z0 * sz, z1 = f.z1 * sz, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lx = x1 - x0, lz = z1 - z0, alongX = lx >= lz;
      const ox = on[2] * C - px, oz = on[3] * C - pz, qx = ox * c - oz * sn, qz = ox * sn + oz * c; // sa case d'origine dans le repère de l'objet
      let ax = cx, az = cz, yaw;
      if (on[1] === 1) yaw = alongX ? Math.PI / 2 : 0; // couché dans la longueur
      else if (Math.max(lx, lz) < 1.3 * Math.min(lx, lz)) yaw = Math.atan2(qx - cx, qz - cz); // caisse, tonneau : tourné vers d'où il vient
      else { // banc, tronc, plateau : de côté, au bord qui donne sur sa case, deux places dans la longueur
        const L = Math.max(lx, lz), sd = alongX ? Math.sign(qz - cz) || 1 : Math.sign(qx - cx) || 1, edge = Math.max(0, (alongX ? lz : lx) / 2 - 0.18), off = (k === 0 ? -1 : 1) * L * 0.22;
        if (alongX) { ax += off; az += sd * edge; yaw = sd > 0 ? 0 : Math.PI; } else { az += off; ax += sd * edge; yaw = sd > 0 ? Math.PI / 2 : -Math.PI / 2; }
      }
      const u = m.userData, st = u.seat || (u.seat = {}), so = (shapeOf(o.k) || { socks: {} }).socks, q = (on[1] === 1 && so.lie) || so.sit, y = py + (q ? q[1] * sy : f.seat || 0.45); // l'assise du modèle au centimètre (sock_sit, sock_lie), sinon celle de l'emprise
      st.x = px + ax * c + az * sn; st.z = pz - ax * sn + az * c; st.y = on[1] === 1 ? y : y - HIP; st.yaw = r + yaw;
      u.act = on[1] === 1 ? 'sleep_curled' : 'sit_tavern'; u.faceT = undefined;
      if (on[1] === 1) { u.lift = 0.5; lie.add(m); now.add(m); } // anim_graph : couché sur le dos (sleep_bed), comme sur un lit
      G.drv.add(m); G.held.add(m); n++;
    }
  }
  for (const m of lie) if (!now.has(m)) { m.userData.lift = 0; lie.delete(m); }
  return n;
}
