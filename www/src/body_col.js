// www/src/body_col.js — Anti-collision des corps, limitée à la forme de leur modèle (CORE pur, 0 Three/DOM/aléa/alloc).
// Rayon = demi-largeur du tronc mesurée sur le modèle 3D (body_data.js, écrit par tools/bodies.mjs), jamais gonflée par les bras, armes,
// outils, armures, capes ou sacs. Une seule règle de taille (bodyRadius.stageK : petit, adulte, vieux mâle) pour la simulation
// (entityBodyR) et pour l'écran (bodyRadius.fromMesh) : les deux rayons sont égaux. Un corps long (cheval, vache) est une capsule du
// museau à la croupe (axisGap). Séparation bornée par pas de temps, vérifiant toujours le décor solide (OCC/murs) avant déplacement, avec
// report sur l'autre corps ou glissement tangentiel déterministe en passage étroit. Morts et dormeurs au lit ne bloquent pas le passage.
import { MATH_CAPS } from './data_world.js';
import { BODY_DATA } from './body_data.js';
import { getCell } from './grid.js';
import { hash2D } from './state.js';
import { furnAt } from './interiors.js';
import { roomBlock } from './doors.js';
import { FAUNA_KINDS } from './fauna.js';

const FL = MATH_CAPS.FLAGS, ST = 64, WILD = ['wolf', 'boar', 'bear', 'stag'], TEEN = 0.9, D = BODY_DATA;
const _out = [0, 0, 0, 0], _ax = [0, 0, 0];

export const BODY_COL = Object.freeze({
  doorWidth: 1.44, // l'ouverture réelle d'une porte de maison (foot_bumps.js)
  gap: 0.1, // m d'air pour se croiser sans se frotter
  humanAdult: D.human.r,
  humanAge: Object.freeze([D.infant.r, D.child.r, D.human.r * TEEN, D.human.r]),
  teenK: TEEN,
  grow: Object.freeze([0.72, 1, 1.25]), up: 1.25, lgd: 1.2, // taille par stade : bêtes qui naissent petites ; toutes les autres naissent adultes et forcissent
  growers: Object.freeze({ wolf: 1, boar: 1, bear: 1, stag: 1, ...Object.fromEntries(FAUNA_KINDS.map((k) => [k, 1])) }),
  maxStep: 0.18,
  slideK: 0.55
});

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function bedStructAt(s, x, y) {
  if (!s.cellAt || !s.structures) return false;
  const sidx = getCell.sidx(s.cellAt(x, y));
  if (!sidx) return false;
  const st = s.structures[sidx - 1];
  return !!(st && !st.broken && st.kind === 'bed');
}

// Un être génère-t-il une collision bloquante ? Faux pour les morts, carcasses, fantômes et PNJ allongés au lit.
export function isBodySolid(s, idx) {
  if (!s || !s.dv || idx < 0 || idx >= s.npcCount) return false;
  const b = idx * ST, f = s.dv.getUint32(b + 32, true);
  if (!(f & FL.ALIVE) || (f & (FL.DEAD | FL.CARCASS | FL.GHOST))) return false;
  if (s.net && s.ext[idx] && s.ext[idx].peer && !(f & FL.COMBAT)) return false; // en ligne, les joueurs se croisent : personne ne barre la route à personne
  if (f & FL.ASLEEP) {
    const gx = s.dv.getInt16(b + 4, true), gy = s.dv.getInt16(b + 6, true);
    const fu = furnAt(gx, gy);
    if ((fu && fu.use === 'bed') || bedStructAt(s, gx, gy)) return false;
  }
  return true;
}

const humanOf = (age, sex) => (age === 0 ? D.infant : age === 1 ? (sex ? D.child_f : D.child) : sex ? D.human_f : D.human);
const humanR = (age, sex, fat) => { const d = humanOf(age, sex); return (d.r + d.fat * clamp((fat - 110) / 120, 0, 1)) * (age === 2 ? TEEN : 1); }; // même engraissement que human_rig.humanMorphs
const beastOf = (k) => D[k] || D.wolf;

// Rayon du tronc (m) à partir d'un descripteur d'entité { entityId, bitFlags, ageLife, bodyFat, beastVar, stage } et ext.
export function bodyRadius(n, ext) {
  if (!n) return BODY_COL.humanAdult;
  if ((n.bitFlags | 0) & FL.BEAST) { const k = (ext && ext.kind) || WILD[(n.beastVar | 0) & 3]; return beastOf(k).r * bodyRadius.stageK(k, n.stage, ext && ext.lgd); }
  return humanR(n.ageLife === undefined ? 3 : Math.min(3, n.ageLife & 7), bodyRadius.sexOf(n.entityId, ext), n.bodyFat === undefined ? 100 : n.bodyFat);
}
// Taille d'une bête selon son stade : la même règle pour le modèle dessiné (anim3d.js) et pour la simulation.
bodyRadius.stageK = (kind, stage, lgd) => { const g = Math.min(2, stage | 0); return (BODY_COL.growers[kind] ? BODY_COL.grow[g] : BODY_COL.up ** g) * (lgd ? BODY_COL.lgd : 1); }; // lgd : bête légendaire
// Sexe (1 = femme) : fixé par le foyer (ext.sex) sinon tiré de l'entityId (npc_look.js, prénoms).
bodyRadius.sexOf = (id, ext) => { if (ext && ext.sex != null) return ext.sex & 1; let h = ((id | 0) * 374761393 + 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) % 100 < 42 ? 1 : 0; };
// Le même rayon lu sur le modèle dessiné (mesh.userData), sans Three.
bodyRadius.fromMesh = (mesh) => {
  const u = mesh && mesh.userData; if (!u) return BODY_COL.humanAdult;
  if (u.beast) return beastOf(u.kind).r * (mesh.scale && mesh.scale.x > 0 ? mesh.scale.x : 1);
  const L = u.look; return humanR(u.age === undefined ? 3 : Math.min(3, u.age & 7), L ? L.sex : 0, L && L.fat !== undefined ? L.fat : 100);
};
// Capsule d'un modèle dessiné : out = [rayon, demi-axe vers l'avant, demi-axe vers l'arrière] (un humain est un disque).
bodyRadius.shape = (mesh, out) => {
  const u = mesh.userData, r = out[0] = bodyRadius.fromMesh(mesh); out[1] = out[2] = 0;
  if (u.beast) { const d = beastOf(u.kind), k = mesh.scale && mesh.scale.x > 0 ? mesh.scale.x : 1; out[1] = Math.max(0, d.zf * k - r); out[2] = Math.max(0, d.zb * k - r); }
  return out;
};

// Lecture directe dans s.dv (zéro allocation) : rayon du tronc de l'entité idx.
export function entityBodyR(s, idx) {
  if (!s || !s.dv || idx < 0 || idx >= s.npcCount) return BODY_COL.humanAdult;
  const b = idx * ST, d = s.dv, e = s.ext && s.ext[idx];
  if (d.getUint32(b + 32, true) & FL.BEAST) { const k = (e && e.kind) || WILD[d.getUint8(b + 27) & 3]; return beastOf(k).r * bodyRadius.stageK(k, d.getUint8(b + 26), e && e.lgd); }
  return humanR(Math.min(3, d.getUint8(b + 63) & 7), bodyRadius.sexOf(d.getUint32(b, true), e), d.getUint8(b + 58));
}
// a et b se croisent-ils épaule contre épaule dans un passage de w mètres (une case : 2 m) ?
entityBodyR.fits = (s, a, b, w = 2) => 2 * (entityBodyR(s, a) + entityBodyR(s, b)) + BODY_COL.gap <= w;

function cellBlocked(s, x0, y0, gx, gy, self) {
  const rb = roomBlock(s, x0, y0, gx, gy, self, 0);
  if (rb === 1) return true;
  if (rb === 2) return false;
  if (s.blocked) return !!s.blocked(gx, gy);
  return s.cellAt ? !!((s.cellAt(gx, gy) >> 20) & 1) : false;
}

// Vérifie qu'un disque de rayon rad centré en (wx, wz) monde (case de 2 m) n'entre dans aucun obstacle solide (OCC/mur).
export function worldPosSolid(s, wx, wz, rad, self = -1) {
  if (!s || (!s.blocked && !s.cellAt)) return false;
  const cx = Math.round(wx * 0.5), cz = Math.round(wz * 0.5);
  const x0 = self >= 0 && s.dv && self < s.npcCount ? s.dv.getInt16(self * ST + 4, true) : cx;
  const y0 = self >= 0 && s.dv && self < s.npcCount ? s.dv.getInt16(self * ST + 6, true) : cz;
  if (cellBlocked(s, x0, y0, cx, cz, self)) return true;
  const r = rad > 0 ? rad : BODY_COL.humanAdult;
  const px = Math.round((wx + r) * 0.5), mx = Math.round((wx - r) * 0.5);
  const pz = Math.round((wz + r) * 0.5), mz = Math.round((wz - r) * 0.5);
  for (let k = 0; k < 8; k++) { // les quatre bords, puis les quatre coins
    const gx = k === 2 || k === 3 ? cx : k & 1 ? mx : px, gz = k < 2 ? cz : k < 4 ? (k & 1 ? mz : pz) : k < 6 ? pz : mz;
    if ((k < 2 ? gx !== cx : k < 4 ? gz !== cz : gx !== cx && gz !== cz) && cellBlocked(s, x0, y0, gx, gz, self)) return true;
  }
  return false;
}

// Écart entre les axes de deux capsules A et B = { r, hf, hb, sin, cos, v } posées en (ax, az) et (bx, bz) : out = [nx, nz, distance], n de a vers b.
// Droit devant un marcheur (v > 0), ou axes confondus : n est de côté, chacun serre à sa droite.
export function axisGap(ax, az, A, bx, bz, B, out) {
  const ux = A.sin * (A.hf + A.hb), uz = A.cos * (A.hf + A.hb), vx = B.sin * (B.hf + B.hb), vz = B.cos * (B.hf + B.hb);
  const px = ax - A.sin * A.hb, pz = az - A.cos * A.hb, qx = bx - B.sin * B.hb, qz = bz - B.cos * B.hb, wx = px - qx, wz = pz - qz;
  const a = ux * ux + uz * uz, e = vx * vx + vz * vz, f = vx * wx + vz * wz, c = ux * wx + uz * wz; let t = 0, w = 0;
  if (a < 1e-9) w = e < 1e-9 ? 0 : clamp(f / e, 0, 1);
  else if (e < 1e-9) t = clamp(-c / a, 0, 1);
  else {
    const b = ux * vx + uz * vz, den = a * e - b * b; t = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0; w = (b * t + f) / e;
    if (w < 0) { w = 0; t = clamp(-c / a, 0, 1); } else if (w > 1) { w = 1; t = clamp((b - c) / a, 0, 1); }
  }
  const dx = qx + vx * w - px - ux * t, dz = qz + vz * w - pz - uz * t, d = Math.hypot(dx, dz);
  const A1 = A.v > 0 && dx * A.sin + dz * A.cos > 0.8 * d, B1 = !A1 && B.v > 0 && dx * B.sin + dz * B.cos < -0.8 * d; // droit devant celui qui marche : il s'écarte de côté, il ne recule pas
  if (d <= 1e-4 || A1 || B1) {
    let lx = B1 ? -B.cos : A.cos, lz = B1 ? B.sin : -A.sin, g = dx * lx + dz * lz; const cx = bx - ax, cz = bz - az, l = Math.hypot(cx, cz);
    if (d <= 1e-4 && l > 1e-4 && Math.abs(cx * A.sin + cz * A.cos) < 0.7 * l) { lx = cx / l; lz = cz / l; g = 0; } // axes croisés : on s'écarte des centres
    if (g < -0.05) { lx = -lx; lz = -lz; g = -g; } // déjà d'un côté : on y reste
    out[0] = lx; out[1] = lz; out[2] = Math.max(0, g); return out;
  }
  out[0] = dx / d; out[1] = dz / d; out[2] = d;
  return out;
}

// Résout le chevauchement entre deux corps a et b (positions monde ax, az, bx, bz). A, B : leurs capsules { …, m : aisance à céder, 0 = immobile }.
// Écrit [dax, daz, dbx, dbz] dans out (0 alloc). Jamais de poussée dans un obstacle solide ; glissement tangentiel déterministe en blocage.
export function resolveBodyPair(s, a, b, ax, az, bx, bz, dt = 1 / 60, out = _out, A = null, B = null) {
  out[0] = out[1] = out[2] = out[3] = 0;
  if (!isBodySolid(s, a) || !isBodySolid(s, b) || (A && !A.m && !B.m)) return false;
  const ra = A ? A.r : entityBodyR(s, a), rb = B ? B.r : entityBodyR(s, b), minD = ra + rb;
  const dx = bx - ax, dz = bz - az, d2 = dx * dx + dz * dz, far = A ? minD + Math.max(A.hf, A.hb) + Math.max(B.hf, B.hb) : minD;
  if (d2 >= far * far) return false;
  let nx, nz, dist;
  if (A) { axisGap(ax, az, A, bx, bz, B, _ax); nx = _ax[0]; nz = _ax[1]; dist = _ax[2]; if (dist >= minD) return false; }
  else if (d2 > 1e-8) { dist = Math.sqrt(d2); nx = dx / dist; nz = dz / dist; }
  else {
    dist = 0;
    const ang = (hash2D(a, b, (s.seed || 1) ^ 0x9e3779b9) & 1023) * (6.283185307179586 / 1024);
    nx = Math.cos(ang); nz = Math.sin(ang);
  }
  const lim = BODY_COL.maxStep * clamp((dt > 0 ? dt : 1 / 60) * 15, 0.25, 1.5);
  const push = Math.min(minD - dist, lim);
  const wa = A ? A.m / (A.m + B.m) : a === s.playerIdx ? 0.25 : b === s.playerIdx ? 0.75 : 0.5, wb = 1 - wa;
  let pa = push * wa, pb = push * wb;
  const okA = (sx, sz) => !worldPosSolid(s, ax + sx, az + sz, ra, a);
  const okB = (sx, sz) => !worldPosSolid(s, bx + sx, bz + sz, rb, b);
  let dax = -nx * pa, daz = -nz * pa, dbx = nx * pb, dbz = nz * pb;
  const freeA = okA(dax, daz), freeB = okB(dbx, dbz);
  if (!freeA && freeB && wb > 0) {
    dax = 0; daz = 0;
    if (okB(nx * push, nz * push)) { dbx = nx * push; dbz = nz * push; }
  } else if (freeA && !freeB && wa > 0) {
    dbx = 0; dbz = 0;
    if (okA(-nx * push, -nz * push)) { dax = -nx * push; daz = -nz * push; }
  } else if (!freeA || !freeB) {
    dax = daz = dbx = dbz = 0;
    const sg = a < b ? 1 : -1, sl = push * BODY_COL.slideK;
    for (let k = 0; k < 2; k++) {
      const sgn = k === 0 ? sg : -sg, tx = -nz * sgn * sl, tz = nx * sgn * sl;
      if (wa && okA(tx, tz)) { dax = tx; daz = tz; }
      if (wb && okB(-tx, -tz)) { dbx = -tx; dbz = -tz; }
      if (dax || daz || dbx || dbz) break;
    }
  }
  if (!dax && !daz && !dbx && !dbz) return false;
  out[0] = dax; out[1] = daz; out[2] = dbx; out[3] = dbz;
  return true;
}

// Passe de séparation sur une liste d'entités (pos = Float32Array [x0,z0,x1,z1,...], indices, count ; caps : leurs capsules, body_sep.js).
export function separateBodies(s, pos, indices, count, dt = 1 / 60, caps = null) {
  let moved = 0;
  for (let i = 0; i < count; i++) {
    if (!isBodySolid(s, indices[i])) continue;
    for (let j = i + 1; j < count; j++) {
      if (Math.abs(pos[i * 2] - pos[j * 2]) > 6 || Math.abs(pos[i * 2 + 1] - pos[j * 2 + 1]) > 6) continue;
      if (resolveBodyPair(s, indices[i], indices[j], pos[i * 2], pos[i * 2 + 1], pos[j * 2], pos[j * 2 + 1], dt, _out, caps && caps[i], caps && caps[j])) {
        pos[i * 2] += _out[0]; pos[i * 2 + 1] += _out[1];
        pos[j * 2] += _out[2]; pos[j * 2 + 1] += _out[3];
        moved++;
      }
    }
  }
  return moved;
}
