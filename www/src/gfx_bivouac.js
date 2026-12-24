// www/src/gfx_bivouac.js — Le bivouac du roulier à l'écran (cart_camp.js : c.cp). Tant qu'il marche (il descend, va au bois, remonte),
// la marche ordinaire le montre ; à sa place, il s'assoit par terre tourné vers son feu, sa couche déroulée à côté de lui, puis s'y
// couche roulé dans sa couverture. Tenu par u.seat (loco.js), comme sur son banc (cart_fx.js) : gfx_world.carts l'appelle avant
// releaseDrivers. La couche : une natte de laine et un ballot en guise d'oreiller, une par camp proche, rangée quand il lève le camp.
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { heightAt } from './relief.js';
import { groundSmooth } from './loco.js';
import { roomAt, roomById } from './interiors.js';
import { guestsOf } from './inn_stay.js';

const FL = MATH_CAPS.FLAGS, N = {}, C = 2, FAR = 60, H = Math.PI / 2;
const meshOf = (ctx, s, i) => (i >= 0 && i < s.npcCount ? ctx.entityMeshes.get(s.dv.getUint32(i * 64, true)) : null);
let KIT = null;
function roll() { // la couche : natte de laine, couverture repliée, ballot au chevet (géométries partagées)
  if (!KIT) KIT = { mat: new THREE.BoxGeometry(0.72, 0.05, 1.85), cover: new THREE.BoxGeometry(0.66, 0.07, 0.9), bun: new THREE.CylinderGeometry(0.13, 0.13, 0.55, 8), wool: new THREE.MeshStandardMaterial({ color: 0x6a6458, roughness: 1 }), red: new THREE.MeshStandardMaterial({ color: 0x7a3a2a, roughness: 1 }), tan: new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 1 }) };
  const g = new THREE.Group(), a = new THREE.Mesh(KIT.mat, KIT.wool), b = new THREE.Mesh(KIT.cover, KIT.red), p = new THREE.Mesh(KIT.bun, KIT.tan);
  a.position.y = 0.025; b.position.set(0, 0.06, 0.35); p.rotation.z = Math.PI / 2; p.position.set(0, 0.12, -0.8); // la tête du dormeur est vers -z
  for (const m of [a, b, p]) { m.castShadow = false; m.receiveShadow = true; g.add(m); }
  g.userData.bivouac = 1; return g;
}

// Une image : les rouliers à leur bivouac (assis au feu, couchés). Retourne le nombre de rouliers tenus.
export function campDrivers(ctx, s, G, p) {
  const R = G.rolls || (G.rolls = new Map()), seen = new Set(); let k = 0;
  for (const c of (s.w && s.w.carts) || []) {
    const P = c.cp; if (!P || c.st >= 2 || Math.abs(P.x - p.gridX) > FAR || Math.abs(P.y - p.gridY) > FAR) continue;
    const m = meshOf(ctx, s, c.drv); if (!m || !m.visible) continue;
    const n = getNpc(s, c.drv, N), f = n.bitFlags; if (!(f & FL.ALIVE) || f & (FL.COMBAT | FL.FLEE)) continue;
    if (P.k !== 3 || n.gridX !== P.x || n.gridY !== P.y) continue; // il marche : la locomotion le montre
    const st = P.f ? s.structures[P.f - 1] : null, fx = st && !st.taken ? st.x : c.cx, fy = st && !st.taken ? st.y : c.cy;
    const yaw = Math.atan2(fx - P.x, fy - P.y), sd = (c.id & 1) * 2 - 1, ox = Math.cos(yaw) * 0.55 * sd, oz = -Math.sin(yaw) * 0.55 * sd; // la couche à côté de lui, dans l'axe du feu
    const g = ctx.grid ? heightAt(ctx.grid, P.x, P.y) : m.position.y, sleep = !!(f & FL.ASLEEP);
    let r = R.get(c.id); if (!r) { r = roll(); ctx.scene.add(r); R.set(c.id, r); }
    r.position.set(P.x * C + ox, g + 0.01, P.y * C + oz); r.rotation.set(0, yaw, 0); seen.add(c.id);
    const u = m.userData, at = u.seat || (u.seat = {});
    if (sleep) { at.x = r.position.x; at.z = r.position.z; at.y = g + 0.06; at.yaw = yaw + Math.PI / 2; u.act = 'sleep_curled'; } // roulé dans sa couverture, sur la natte
    else { at.x = P.x * C - ox * 0.4; at.z = P.y * C - oz * 0.4; at.y = g; at.yaw = yaw; u.act = 'sit_ground'; } // assis par terre, face au feu
    u.faceT = undefined; G.drv.add(m); G.held.add(m); k++;
  }
  for (const [id, r] of R) if (!seen.has(id)) { ctx.scene.remove(r); R.delete(id); }
  return k;
}

// Les clients d'une auberge sans lit libre (inn_stay.js : lg[6] & 1) : la natte déroulée sur le plancher, dans le sens où la place est libre ; il
// la roule en se levant. Seulement au niveau montré : à un autre étage, l'être n'a pas de corps ici.
campDrivers.lodgers = (ctx, s, G, p) => {
  const R = G.pallets || (G.pallets = new Map()), seen = new Set();
  for (const i of guestsOf(s)) {
    const L = s.ext[i] && s.ext[i].lg; if (!L || !(L[6] & 1)) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ASLEEP) || Math.abs(n.gridX - p.gridX) > FAR || Math.abs(n.gridY - p.gridY) > FAR) continue;
    const m = meshOf(ctx, s, i), x = n.gridX, y = n.gridY; if (!m || !m.visible || !roomAt(x, y)) continue; let r = R.get(i);
    if (!r) { r = roll(); const F = roomById(L[0]).free, free = (a, b) => F.some((q) => q[0] === a && q[1] === b); r.userData.yaw = free(x - 1, y) || free(x + 1, y) ? H : 0; if (free(x, y - 1) || free(x, y + 1)) r.userData.yaw = 0; ctx.scene.add(r); R.set(i, r); }
    const g = ctx.hmap ? groundSmooth(ctx.hmap, x * C, y * C) : ctx.grid ? heightAt(ctx.grid, x, y) : 0, yaw = r.userData.yaw; r.position.set(x * C, g + 0.01, y * C); r.rotation.set(0, yaw, 0); seen.add(i);
    const u = m.userData, at = u.seat || (u.seat = {}); at.yaw = yaw + H; at.x = x * C - Math.sin(at.yaw) * 0.18; at.z = y * C - Math.cos(at.yaw) * 0.18; at.y = g + 0.06; u.act = 'sleep_curled'; u.faceT = undefined; G.drv.add(m); G.held.add(m);
  }
  for (const [i, r] of R) if (!seen.has(i)) { ctx.scene.remove(r); R.delete(i); }
  return seen.size;
};
