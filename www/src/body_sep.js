// www/src/body_sep.js — À l'écran, deux corps ne se traversent plus : ils se croisent épaule contre épaule (CORE pur, 0 aléa/alloc).
// La simulation range les êtres par cases (jamais deux au repos sur une case) ; entre deux cases, leurs modèles pouvaient passer l'un dans
// l'autre. Chaque image, les corps proches du héros deviennent des capsules à la taille de leur modèle (body_col.bodyRadius.shape), un peu
// allongées vers l'avant quand ils marchent : ils se voient venir, chacun serre à sa droite, puis reprend sa route. L'écart (u.sepS) est
// posé par-dessus la route par loco.js, jamais lu par la simulation ; il est suivi par un ressort critique, donc sans à-coup.
// Celui qui marche s'écarte plus que celui qui est arrêté, un gros moins qu'un petit ; ne cède pas du tout : couché, assis, attelé, en
// train de toucher quelque chose ou de se fendre. Rien n'est poussé dans un mur, une caisse ni un tronc.
import { bodyRadius, separateBodies } from './body_col.js';
import { clearSpot } from './bumps.js';

// max : écart au plus (m) ; look : secondes de marche regardées devant soi, reach : au plus (m) ; back : retour sur la route (1/s) ; w : raideur du ressort (1/s).
export const BODY_SEP = Object.freeze({ max: 0.6, look: 0.55, reach: 0.9, back: 2.2, w: 11, n: 64 });
const pos = new Float32Array(BODY_SEP.n * 2), base = new Float32Array(BODY_SEP.n * 2), caps = [], SH = [0, 0, 0], H = [0, 0];
const STILL = /^(sit|sleep|lie|prone|die|down|ko|kneel|swim|ride|mount|climb|fly|carry_wounded|carried|rise|faint)/;
for (let i = 0; i < BODY_SEP.n; i++) caps.push({ r: 0, hf: 0, hb: 0, sin: 0, cos: 1, m: 1, v: 0 });

const held = (u) => !!((u.shaft && u.shaft[1] > 0) || u.vlt || u.lift > 0.05 || (u.lng && (u.lng[0] || u.lng[1])) || u.push > 0 || STILL.test(u.anim || ''));
const fixed = (u) => !!(u.spot && !u.spot.talk) || held(u), posted = (u) => !!u.spot && !u.spot.talk && !u.lnP && !u.tote && !held(u); // posted : à l'ouvrage, sans rien toucher ni tenir de plus

// Deux corps au même endroit d'une même chose (une seule enclume) : le premier installé le garde, l'autre se range à côté (o.yd, tenu tant que
// leurs places se touchent) ; jamais le héros.
function share(s, meshes, ids, n) {
  for (let i = 0; i < n; i++) {
    const u = meshes[i].userData, o = u.sepS, c = caps[i]; if (!posted(u) || ids[i] === s.playerIdx) { o.yd = 0; continue; } let y = 0;
    for (let j = 0; j < n && !y; j++) {
      const x = base[j * 2] - base[i * 2], z = base[j * 2 + 1] - base[i * 2 + 1], r = c.r + caps[j].r; if (j === i || x * x + z * z > r * r || !posted(meshes[j].userData)) continue;
      const q = meshes[j].userData.sepS.yd, dv = c.v - caps[j].v; y = o.yd || (!q && (ids[j] === s.playerIdx || (Math.abs(dv) > 0.1 ? dv > 0 : ids[i] > ids[j]))) ? 1 : 0;
    }
    if ((o.yd = y)) c.m = 0.2 / c.r;
  }
}

// s : état ; meshes / ids / n : corps dessinés près du héros et leurs indices ; B : bosses du décor (bumps.js). Rend le nombre de contacts.
export function stepBodySep(s, meshes, ids, n, dt, B) {
  if (!s || !(dt > 0) || n < 1) return 0;
  const T = Math.min(dt, 0.05), k = Math.exp(-BODY_SEP.back * T); if (n > BODY_SEP.n) n = BODY_SEP.n;
  for (let i = 0; i < n; i++) {
    const mesh = meshes[i], u = mesh.userData, mv = u.mv || {}, o = u.sepS || (u.sepS = { x: 0, z: 0, qx: 0, qz: 0, vx: 0, vz: 0, on: 0, yd: 0 }), c = caps[i], v = u.spd || 0;
    const yaw = v > 0.3 && Number.isFinite(mv.hd) ? mv.hd : mesh.rotation.y; bodyRadius.shape(mesh, SH);
    c.r = SH[0]; c.hf = SH[1] + Math.min(BODY_SEP.reach, v * BODY_SEP.look); c.hb = SH[2]; c.v = v > 0.3 ? v : 0; c.sin = Math.sin(yaw); c.cos = Math.cos(yaw);
    c.m = fixed(u) ? 0 : ((0.2 + Math.min(v, 3)) / c.r) * (ids[i] === s.playerIdx ? 0.5 : 1);
    base[i * 2] = mesh.position.x - (mv.qx || 0); base[i * 2 + 1] = mesh.position.z - (mv.qz || 0);
    pos[i * 2] = base[i * 2] + o.x * k; pos[i * 2 + 1] = base[i * 2 + 1] + o.z * k;
  }
  if (n > 1) share(s, meshes, ids, n);
  let hit = n > 1 ? separateBodies(s, pos, ids, n, T, caps) : 0; if (hit) hit += separateBodies(s, pos, ids, n, T, caps); // deux tours : poussé par l'un, on peut toucher l'autre
  for (let i = 0; i < n; i++) {
    const u = meshes[i].userData, o = u.sepS, j = i * 2; let x = pos[j] - base[j], z = pos[j + 1] - base[j + 1];
    if (caps[i].m && B && x * x + z * z > 1e-4) { clearSpot.hard(B, pos[j], pos[j + 1], base[j], base[j + 1], Math.min(caps[i].r, 0.5), H); x = H[0] - base[j]; z = H[1] - base[j + 1]; }
    const l = Math.hypot(x, z), f = l > BODY_SEP.max ? BODY_SEP.max / l : l < 0.002 ? 0 : 1; o.x = x * f; o.z = z * f;
    const w = BODY_SEP.w; o.vx += (w * w * (o.x - o.qx) - 2 * w * o.vx) * T; o.vz += (w * w * (o.z - o.qz) - 2 * w * o.vz) * T;
    o.qx += o.vx * T; o.qz += o.vz * T; o.on = 3; // on : images où l'écart est tenu sans nouvelle de nous (sorti du champ : loco.js le rend)
  }
  return hit;
}
