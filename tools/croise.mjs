#!/usr/bin/env node
// tools/croise.mjs — Deux corps qui se croisent à l'écran, sans rendu (Node) : ce que body_sep.js et pass_by.js font d'un croisement, mesuré.
//   node tools/croise.mjs [--root arbre]     quatre scènes : nez à nez, frôlement, dépassement, marcheur contre quelqu'un d'arrêté
// Par scène : à quelle distance il commence à s'écarter (il l'a vu venir), vitesse de côté au plus (au-delà de 0,5 m/s le corps part en
// crabe : il « glisse »), à-coup au plus (m/s²), écart des centres au plus près contre la somme des rayons (épaules), rotation des épaules
// au plus et quand elle est à mi-course (avant le contact = il a anticipé), contacts d'épaules et mains tendues, retour sur sa ligne.
// Comparer deux arbres (--root : un worktree de main), jamais un chiffre seul.
import path from 'path';
import { pathToFileURL } from 'url';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const SRC = pathToFileURL(path.resolve(opt('--root', '.'), 'www/src')).href + '/', imp = (m) => import(SRC + m + '.js');
globalThis.ENCHANTIA_SEED = 7;
const [ST, DW, CO, GR, BC, BS] = await Promise.all(['state', 'data_world', 'collide', 'grid', 'body_col', 'body_sep'].map(imp)), PB = await imp('pass_by').catch(() => null);
const FL = DW.MATH_CAPS.FLAGS, dt = 1 / 60;
// [nom, a: [x, z, cap, vitesse], b: idem] ; les deux partent à 8 m l'un de l'autre
const SC = [['nez à nez', [0, -4, 0, 1.4], [0, 4, Math.PI, 1.4]], ['frôlement (lignes à 0,45 m)', [0, -4, 0, 1.4], [0.45, 4, Math.PI, 1.4]], ['dépassement', [0, -4, 0, 2.4], [0.15, -1, 0, 0.9]], ['contre un arrêté', [0, -4, 0, 1.4], [0.1, 0, Math.PI / 2, 0]], ['course contre un marcheur', [0, -6, 0, 4.2], [0.1, 4, Math.PI, 1.2]]];
for (const [name, a, b] of SC) {
  const s = ST.createWorldState(813); CO.installCollide(s, GR.getCell); s.cellAt = () => 0;
  const ids = [a, b].map((q, k) => { const i = s.npcCount++; ST.setNpc(s, i, { entityId: i + 1, gridX: 10 + k * 4, gridY: 10, bitFlags: FL.ALIVE | FL.CIVIL, hp: 50, hpMax: 50 }); return i; });
  const R = [a, b].map((q, k) => ({ position: { x: 20 + q[0], y: 0, z: 20 + q[1] }, rotation: { y: q[2] }, scale: { x: 1 }, userData: { age: 3, look: { sex: k, fat: 100 }, spd: q[3], anim: q[3] ? 'walk' : 'idle', mv: { hd: q[2], qx: 0, qz: 0 } } }));
  const base = [a, b].map((q) => [20 + q[0], 20 + q[1]]), out = [], rs = R.map((m) => BC.bodyRadius.fromMesh(m));
  let first = -1, vmax = 0, amax = 0, near = 9, tw = 0, tHalf = -1, tNear = 0, hits = 0, hands = 0, lv = 0, lx = 0, tA = 0;
  for (let k = 0; k < 60 * 9; k++) {
    for (let j = 0; j < 2; j++) { const q = [a, b][j], u = R[j].userData, sq = u.sepS; base[j][0] += Math.sin(q[2]) * q[3] * dt; base[j][1] += Math.cos(q[2]) * q[3] * dt; u.mv.qx = sq ? sq.qx : 0; u.mv.qz = sq ? sq.qz : 0; R[j].position.x = base[j][0] + u.mv.qx; R[j].position.z = base[j][1] + u.mv.qz; }
    BS.stepBodySep(s, R, ids, 2, dt, null);
    if (PB) { out.length = 0; PB.stepPassBy(R, 2, dt, BS.stepBodySep.caps, out); for (let q = 0; q < out.length; q += PB.PASS.rec) { if (out[q + 5]) hands++; else hits++; } }
    const d = Math.hypot(R[0].position.x - R[1].position.x, R[0].position.z - R[1].position.z), o = R[0].userData.sepS, off = Math.hypot(o.qx, o.qz), v = (off - lx) / dt; lx = off;
    if (first < 0 && off > 0.02) first = d; if (k > 1) { vmax = Math.max(vmax, Math.abs(v)); if (Math.abs(v - lv) / dt > amax) { amax = Math.abs(v - lv) / dt; tA = k * dt; } } lv = v;
    if (d < near) { near = d; tNear = k * dt; } const q = R[0].userData.pbS ? Math.abs(R[0].userData.pbS.q) : 0; if (q > tw) tw = q; if (tHalf < 0 && PB && q > PB.PASS.turn * 0.5) tHalf = k * dt;
  }
  const end = R.reduce((m, r) => Math.max(m, Math.hypot(r.userData.sepS.qx, r.userData.sepS.qz)), 0);
  console.log(`${name.padEnd(30)} s'écarte à ${first < 0 ? '–' : first.toFixed(2) + ' m'} · de côté ${vmax.toFixed(2)} m/s, à-coup ${amax.toFixed(1)} m/s² (à ${tA.toFixed(2)} s) · au plus près ${near.toFixed(2)} m (rayons ${(rs[0] + rs[1]).toFixed(2)}) à ${tNear.toFixed(2)} s · épaules ${PB ? (tw * 57.3).toFixed(0) + '°' + (tHalf >= 0 ? ' (mi-course à ' + tHalf.toFixed(2) + ' s)' : '') : '–'} · contacts ${hits}, mains ${hands} · retour ${end.toFixed(3)} m`);
}
