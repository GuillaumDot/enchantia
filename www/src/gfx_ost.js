// www/src/gfx_ost.js — La guerre telle qu'elle se voit (rendu ; règles : ost*.js, siege.js, ici on ne fait que lire). Devant une place assiégée, le camp : un feu,
// une bâche par homme aux couleurs du bourg, l'enseigne tournée vers les murs, le tronc qu'on taille en bélier sur ses tréteaux. En route, l'enseigne marche à
// côté de son porteur ; le soir, un feu et des couches. Sur la place d'un bourg occupé, l'enseigne du vainqueur. Une porte enfoncée reste enfoncée (gfx_gate).
//   syncOsts(ctx, B, s, p, H)   deux fois par seconde (gfx_build.stepBuild ; H.want pose ou retire)      syncOsts.frame(ctx, s, dt)   chaque image
import * as THREE from '../vendor/three.module.min.js';
import { groundSmooth } from './loco.js';
import { syncMercs } from './gfx_mercs.js';
import { stepGates } from './gfx_gate.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { GATES } from './interiors.js';
import { ARMS_OF } from './signs.js';
import { campSpot } from './merc.js';
import { living } from './zone_ledger.js';
import { PH, ostsOf } from './ost.js';
import { campAt } from './ost_march.js';
import { gatePoint, gatePv, ramAt, SIEGE } from './siege.js';
import { rankOf } from './ost_pose.js';

const FAR = 48, N = {}, WOOD = [0.2, 0.14, 0.09], BARK = [0.16, 0.12, 0.085], CUT = [0.42, 0.31, 0.18], IRON = [0.13, 0.13, 0.14], ROPE = [0.3, 0.26, 0.18];
const band = (t) => { const a = ARMS_OF[t] || ARMS_OF[0]; return ['', a[0], a[1]]; }, near = (p, x, y, r = FAR) => Math.abs(x - p.gridX) <= r && Math.abs(y - p.gridY) <= r;
const drop = (ctx, o) => { ctx.scene.remove(o); o.geometry.dispose(); };

function tube(K, G, r0, r1, z0, z1, c, n = 9) { K.sheet(G, (u, v) => { const a = u * Math.PI * 2, r = r0 + (r1 - r0) * v; return [Math.cos(a) * r, Math.sin(a) * r, z0 + (z1 - z0) * v]; }, () => c, n, 2); }
// Le bélier, le long de z, axe à y = 0 : un tronc brut, puis écorcé, percé de trois barres de portage, enfin coiffé de fer.
function ramMesh(e, stand) {
  const K = syncMercs.kit, G = K.pen(), k = Math.min(1, e), c = BARK.map((v, j) => v + (CUT[j] - v) * k); tube(K, G, 0.25, 0.23, -2.2, 1.95, c); tube(K, G, 0.001, 0.25, -2.21, -2.2, CUT);
  if (e >= 1) { tube(K, G, 0.27, 0.27, 1.55, 1.95, IRON); tube(K, G, 0.27, 0.05, 1.95, 2.35, IRON); } else tube(K, G, 0.23, 0.1 * (1 - k) + 0.1, 1.95, 1.95 + 0.3 * k + 0.01, CUT);
  for (const [z, at] of [[-1.4, 0.3], [0, 0.55], [1.2, 0.8]]) if (e >= at) { K.pole(G, [-0.95, 0.02, z], [0.95, 0.02, z], 0.045, WOOD); tube(K, G, 0.262, 0.262, z - 0.16, z - 0.08, ROPE); tube(K, G, 0.262, 0.262, z + 0.08, z + 0.16, ROPE); }
  if (stand) for (const z of [-1.5, 1.3]) { K.pole(G, [-0.5, -0.62, z], [0.32, 0.12, z], 0.05, WOOD); K.pole(G, [0.5, -0.62, z], [-0.32, 0.12, z], 0.05, WOOD); } return K.mesh(G, 'ost_ram');
}
function flag(t) { const K = syncMercs.kit, G = K.pen(); K.ensign(G, 0, 0, 0, 0, band(t)); const o = K.mesh(G, 'ost_flag'); o.userData.t = t; return o; }

// Combien d'hommes d'armes sont devant le héros : la foule des grands jours (npc_life.budget) les dessine tous, les plus lointains en corps légers.
function crowd(ctx, s, p) { let k = 0; for (const o of ostsOf(s)) for (const L of [o.m, o.pr || []]) for (const i of L) if (living(s, i) && near(p, getNpc(s, i, N).gridX, N.gridY, 26)) k++; const w = ctx.ostK || 0; ctx.ostK = k > w ? Math.min(k, w + 6) : Math.max(k, w - 1); if (w && !ctx.ostK && ctx.throngMax < 64) ctx.throngMax += 16; return k; }

export function syncOsts(ctx, B, s, p, H) {
  const Q = ctx.osts || (ctx.osts = { s, camp: new Map(), ram: new Map(), flag: new Map(), n: 0 }), L = ctx.hmap.win && p.gridX >= -1024 ? ostsOf(s) : []; if (Q.s !== s) { for (const M of [Q.camp, Q.ram, Q.flag]) { for (const o of M.values()) drop(ctx, o); M.clear(); } Q.s = s; } if (!L.length && !Q.n && !ctx.ostK) return 0;
  const live = new Set(), K = syncMercs.kit, gh = (x, y) => groundSmooth(ctx.hmap, x * 2, y * 2), keep = (M, id, sig, make) => { let o = M.get(id); if (o && o.userData.sig !== sig) { drop(ctx, o); o = null; } if (!o) { o = make(); o.userData.sig = sig; ctx.scene.add(o); M.set(id, o); } live.add(o); return o; }; crowd(ctx, s, p);
  for (const o of L) {
    const c = campAt(s, o), n = o.m.length; if (c && near(p, c[0], c[1])) {
      const C = { x: c[0], y: c[1] }, beds = []; for (let m = 0; m < Math.min(n, 12); m++) beds.push(campSpot.bed(C, m)); const id = 'ot' + o.id, T = SETTLEMENTS[o.to], a0 = Math.atan2(T.y - c[1], T.x - c[0]), k = Math.round((a0 - Math.PI / 8) / (Math.PI / 4)), a = Math.PI / 8 + k * Math.PI / 4;
      const f = H.want(ctx, B, id + 'f', 'campfire_01', c[0] * 2, gh(c[0], c[1]), c[1] * 2, 0.6, 1); if (f && ctx.fireFx && !ctx.fireFx.sp.some((q) => q.a === f)) ctx.fireFx.sp.push({ a: f, an: [0, 0.3, 0, 1] });
      beds.forEach(([x, y], m) => { const r = Math.atan2(c[1] - y, c[0] - x); H.want(ctx, B, id + 'b' + m, 'hm_bedroll', x * 2 - Math.cos(r) * 0.15, gh(x, y) + 0.03, y * 2 - Math.sin(r) * 0.15, -r, 1); });
      if (o.ph === PH.camp) { keep(Q.camp, o.id, [c, n, o.t].join(), () => { const G = K.pen(), b = band(o.t); for (const [x, y] of beds) { const d = Math.hypot(c[0] - x, c[1] - y) || 1; K.tarp(G, ctx.hmap, x * 2, y * 2, (c[0] - x) / d, (c[1] - y) / d, b); } const ex = c[0] + Math.cos(a) * 3.4, ey = c[1] + Math.sin(a) * 3.4; K.ensign(G, ex * 2, gh(ex, ey), ey * 2, a + Math.PI / 2, b); return K.mesh(G, 'ost_camp'); });
        const e = Math.PI / 8, put = (q, key, r, d, rot) => { const x = c[0] + Math.cos(r) * d, y = c[1] + Math.sin(r) * d; H.want(ctx, B, id + q, key, x * 2, gh(x, y), y * 2, rot, 1); }; put('w', 'int_weapon_rack', e * 5, 4.1, -e * 5 - Math.PI / 2); if (o.f >= n) put('s', 'int_sacks', e * 11, 4, 0.8); if (o.f >= n * 4) put('k', 'prop_crate_02', e * 11 + 0.28, 4.3, 0.3); }
    }
    const R = o.ph === PH.camp ? ramAt(o) : null; if (R && near(p, R[0], R[1])) { const st = o.as ? 0 : 1, q = keep(Q.ram, o.id, [Math.floor(o.e * 10), st].join(), () => ramMesh(o.e, st)); q.userData.o = o; if (st) { q.position.set(R[0] * 2, gh(R[0], R[1]) + 0.6, R[1] * 2); q.rotation.set(0, 0, 0); } else if (!q.userData.at) q.position.set(R[0] * 2, gh(R[0], R[1]) + 0.9, R[1] * 2); }
    if (o.ph === PH.hold && o.z && near(p, o.z[0], o.z[1])) { const q = keep(Q.flag, 'h' + o.id, String(o.t), () => flag(o.t)); q.position.set(o.z[0] * 2 + 1.4, gh(o.z[0] + 0.7, o.z[1] + 0.7), o.z[1] * 2 + 1.4); }
    else if (!o.rt && o.q !== 2 && !c && n > 2 && o.m.some((i) => near(p, getNpc(s, i, N).gridX, N.gridY, 30))) { const q = keep(Q.flag, 'm' + o.id, String(o.t), () => flag(o.t)); q.userData.o = o; q.userData.who = o.m.find((i) => rankOf(s, o, i) === 1) ?? o.m[0]; }
  }
  for (const M of [Q.camp, Q.ram, Q.flag]) for (const [id, o] of M) if (!live.has(o)) { drop(ctx, o); M.delete(id); } Q.n = live.size; return Q.n;
}
// Chaque image : l'enseigne suit la main de son porteur ; le bélier, l'équipe qui le porte jusqu'à la porte, et ses coups.
syncOsts.frame = (ctx, s, dt) => {
  const Q = ctx.osts; if (!Q || !Q.n) return;
  for (const f of Q.flag.values()) { const i = f.userData.who; if (i === undefined) continue; const m = ctx.entityMeshes.get(i + 1); f.visible = !!m && m.visible; if (!m) continue; const r = m.rotation.y, c = Math.cos(r), n = Math.sin(r); f.position.set(m.position.x - c * 0.36 + n * 0.16, m.position.y + 0.12, m.position.z + n * 0.36 + c * 0.16); f.rotation.y = r; f.rotation.x = 0.06; }
  for (const q of Q.ram.values()) {
    const o = q.userData.o; if (!o || !o.as || !o.z) continue; const g = GATES.find((x) => x.id === o.z[2]); if (!g) continue; const P = gatePoint(g, 1), P2 = gatePoint(g, 9), dx = P[0] - P2[0], dy = P[1] - P2[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, broke = gatePv(s, g) <= 0; let x = 0, z = 0, k = 0;
    if (!broke) for (const i of o.m) { if (rankOf(s, o, i) >= SIEGE.ranks) continue; const m = ctx.entityMeshes.get(i + 1); if (m && m.visible) { x += m.position.x; z += m.position.z; k++; } } if (k) { x /= k; z /= k; } else { const e = gatePoint(g, 4); x = q.userData.at ? q.position.x : e[0] * 2; z = q.userData.at ? q.position.z : e[1] * 2; }
    q.userData.hit = Math.max(0, (q.userData.hit || 0) - dt * 1.6); const sw = Math.sin(q.userData.hit * Math.PI) * 0.8, w = Math.min(1, dt * 4), y = groundSmooth(ctx.hmap, x, z) + (broke ? 0.26 : 0.92); q.userData.sw = q.userData.sw || 0;
    const bx = q.position.x - ux * q.userData.sw, bz = q.position.z - uy * q.userData.sw; q.position.set(bx + (x - bx) * w + ux * sw, q.position.y + (y - q.position.y) * w, bz + (z - bz) * w + uy * sw); q.userData.sw = sw; q.rotation.y = Math.atan2(ux, uy); q.userData.at = 1;
  }
};
stepGates.broke = (s, g) => (s.w && s.w.ost && gatePv(s, g) <= 0 ? 1 : 0);
