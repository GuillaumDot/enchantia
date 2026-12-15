// www/src/loco.js — Locomotion visuelle : la position simulée (case de 2 m) est suivie à vitesse réelle, pas par lissage exponentiel.
// Accélération / freinage (inertie), arrivée sans dépassement, rotation lissée, inclinaison en course et en virage,
// pieds collés au sol (rampe douce entre deux dalles de hauteurs différentes), cadence du cycle de marche synchronisée à la vitesse.
const ACC = 6, DEC = 11, TURN = 11, SNAP = 8; // m/s², m/s², rad/s (lissage), m (au-delà : téléportation)
const WALK_V = { rig: 1.5, proc: 2.6 }; // m/s couverts par le cycle walk à vitesse 1 (rig : 1,0 s, vitesse moyenne du pied d’appui mesurée ; procédural : 0,63 s)
export const LOCO = { vNpc: 2.0, rateMin: 0.45, rateMax: 2.2 };
export function strideK(spd) { return Math.max(1, Math.min(1.45, 1 + (spd - 1.9) * 0.22)); } // foulée du rig : > 1 en course (human_pose.js)

function tileH(h, x, z) { return h[((z & 63) << 6) | (x & 63)]; }

// Hauteur du sol : plateau de la dalle, rampe lissée sur 0,8 m de part et d'autre des bords (marche douce, jamais de saut).
export function groundSmooth(h, wx, wz) {
  const fx = wx / 2, fz = wz / 2, ix = Math.round(fx), iz = Math.round(fz), ox = fx - ix, oz = fz - iz;
  const sx = ox < 0 ? -1 : 1, sz = oz < 0 ? -1 : 1;
  const bx = ramp(Math.abs(ox)), bz = ramp(Math.abs(oz));
  const c = tileH(h, ix, iz), x1 = tileH(h, ix + sx, iz), z1 = tileH(h, ix, iz + sz), d = tileH(h, ix + sx, iz + sz);
  const a = c + (x1 - c) * bx, b = z1 + (d - z1) * bx;
  return a + (b - a) * bz;
}
function ramp(o) { const t = Math.max(0, Math.min(1, (o - 0.3) / 0.4)); return t * t * (3 - 2 * t); } // 0,5 pile sur le bord : continu des deux côtés

function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

// Se tourner vers un point (x, z monde) : l'orientation tient à l'arrêt, la marche la reprend ensuite.
export function faceToward(mesh, x, z) {
  if (!mesh || !Number.isFinite(x) || !Number.isFinite(z)) return;
  const u = mesh.userData, mv = u.mv || (u.mv = { vx: 0, vz: 0, yaw: mesh.rotation.y, lean: 0, bank: 0 });
  if (Math.hypot(x - mesh.position.x, z - mesh.position.z) > 0.05) mv.yaw = Math.atan2(x - mesh.position.x, z - mesh.position.z);
}

// Une frame pour une entité : suit la cible (tx, tz), oriente, colle au sol, fixe u.spd (m/s) et u.rate (cadence d'anim).
export function stepLocomotion(mesh, tx, tz, dt, hmap) {
  const u = mesh.userData, p = mesh.position;
  const mv = u.mv || (u.mv = { vx: 0, vz: 0, yaw: mesh.rotation.y, lean: 0, bank: 0 });
  if (mesh.rotation.order !== 'YXZ') mesh.rotation.order = 'YXZ';
  const st = u.seat; // tenu par ce qui le porte (roulier sur son banc : cart_fx.js) : ni pas ni inertie
  if (st && Number.isFinite(st.x)) { p.set(st.x, st.y, st.z); mesh.rotation.set(0, st.yaw, 0); mv.vx = mv.vz = 0; mv.yaw = st.yaw; mv.tx = tx; mv.tz = tz; mv.lt = 0; u.spd = 0; u.rate = 1; return 0; }
  const so = u.spot; // pas fait vers la chose qu'on touche (anim_live.js) : tenu tant que la case simulée ne change pas
  if (so) { if (so.tx === undefined) { so.tx = tx; so.tz = tz; } if (so.tx !== tx || so.tz !== tz) u.spot = null; else { tx = so.x; tz = so.z; } }
  let dx = tx - p.x, dz = tz - p.z, dist = Math.hypot(dx, dz);
  if (!(dist <= SNAP)) { p.x = tx; p.z = tz; mv.vx = mv.vz = 0; dist = 0; dx = dz = 0; } // apparition / téléportation (ou position NaN)
  if (!(dt > 0) || !(dt < 1)) { if (hmap) p.y = groundSmooth(hmap, p.x, p.z); return u.spd || 0; } // 1re frame / onglet réveillé : dt invalide
  // PNJ : la simulation avance par cases à sa propre cadence (broute 1,8 s, fuite 0,5 s) -> croisière = reste à parcourir / cadence mesurée
  mv.lt = (mv.lt || 0) + dt;
  if (tx !== mv.tx || tz !== mv.tz) {
    if (mv.tx !== undefined && mv.lt > 0.12) mv.iv = mv.lt > 2.6 ? u.pace || mv.iv || 1 : mv.iv ? mv.iv + (mv.lt - mv.iv) * 0.6 : mv.lt;
    mv.tx = tx; mv.tz = tz; mv.lt = 0; mv.cv = Math.max(0.8, Math.min(7.5, (dist / Math.max(0.25, mv.iv || u.pace || 1)) * 0.97)); // 3 % de retard : jamais d'arrêt entre deux cases
  }
  const vmax = (u.vmax || mv.cv || LOCO.vNpc) + Math.max(0, dist - 3.2) * 1.5; // rattrapage seulement si la simulation a pris > 1,5 case d’avance
  const want = dist > 1e-3 && !u.lock ? Math.min(vmax, Math.sqrt(2 * DEC * dist)) : 0; // freinage pour s'arrêter pile sur la case ; u.lock : il se relève d'abord (anim_flow.js)
  const wx = dist > 1e-3 ? (dx / dist) * want : 0, wz = dist > 1e-3 ? (dz / dist) * want : 0;
  const ex = wx - mv.vx, ez = wz - mv.vz, el = Math.hypot(ex, ez);
  const sp0 = Math.hypot(mv.vx, mv.vz), lim = (want > sp0 ? ACC : DEC) * dt;
  if (el > lim) { mv.vx += (ex / el) * lim; mv.vz += (ez / el) * lim; } else { mv.vx = wx; mv.vz = wz; }
  let nx = p.x + mv.vx * dt, nz = p.z + mv.vz * dt;
  if ((tx - nx) * dx + (tz - nz) * dz <= 0) { nx = tx; nz = tz; mv.vx = mv.vz = 0; } // arrivé : jamais de dépassement
  p.x = nx; p.z = nz;
  mv.lift = (mv.lift || 0) + ((u.lift || 0) - (mv.lift || 0)) * Math.min(1, dt * 4); // lift : couché sur un lit (gfx_interior), assis sur un siège : on y monte, on n'y saute pas
  if (hmap) p.y = groundSmooth(hmap, p.x, p.z) + mv.lift;
  const sp = Math.hypot(mv.vx, mv.vz);
  if (sp > 0.25 && !u.faceLock) mv.yaw = Math.atan2(mv.vx, mv.vz);
  const dy = wrap(mv.yaw - mesh.rotation.y), turn = dy * Math.min(1, dt * TURN);
  mesh.rotation.y = wrap(mesh.rotation.y + turn);
  const yawRate = dt > 0 ? turn / dt : 0, accel = dt > 0 ? (sp - (u.spd || 0)) / dt : 0;
  mv.lean += (Math.min(0.14, sp * 0.022 + Math.max(-0.05, Math.min(0.06, accel * 0.012))) - mv.lean) * Math.min(1, dt * 8); // buste en avant en course / au démarrage
  mv.bank += (Math.max(-0.1, Math.min(0.1, -yawRate * sp * 0.012)) - mv.bank) * Math.min(1, dt * 8); // penche dans le virage
  mesh.rotation.x = /^(walk|limp|idle)/.test(u.anim) ? mv.lean : 0; mesh.rotation.z = mv.bank;
  u.spd = sp;
  u.rate = Math.max(LOCO.rateMin, Math.min(LOCO.rateMax, sp / (u.rig ? WALK_V.rig * strideK(sp) : WALK_V.proc)));
  return sp;
}
