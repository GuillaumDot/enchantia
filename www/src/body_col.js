// www/src/body_col.js — Anti-collision des corps calibrée sur la structure physique réelle (CORE pur, 0 Three/DOM/aléa/alloc).
// Rayon corporel strictement borné au torse/épaules réels du modèle 3D (jamais gonflé par les bras, armes, outils, capes ou sacs) :
// humain adulte fin (passe aisément une porte), enfant/ado réduit, animaux et mobs selon leur espèce et stade.
// Séparation corps-à-corps bornée par pas de temps, vérifiant toujours le décor solide (OCC/murs) avant déplacement, avec report
// sur l'autre corps ou glissement tangentiel déterministe en passage étroit. Morts et dormeurs au lit ne bloquent pas le passage.
import { MATH_CAPS } from './data_world.js';
import { hash2D } from './state.js';
import { furnAt } from './interiors.js';
import { roomBlock } from './doors.js';

const FL = MATH_CAPS.FLAGS, ST = 64, WILD = ['wolf', 'boar', 'bear', 'stag'];
const _out = [0, 0, 0, 0];

export const BODY_COL = Object.freeze({
  doorWidth: 0.95,
  humanAdult: 0.22,
  humanAge: Object.freeze([0.12, 0.15, 0.195, 0.22]),
  headRatio: 0.62,
  fatSpan: 0.02,
  maxStep: 0.18,
  slideK: 0.55,
  youngScale: 0.72,
  species: Object.freeze({
    chicken: 0.14, rabbit: 0.14, fox: 0.2, dog: 0.22, goat: 0.25, sheep: 0.26, pig: 0.27,
    wolf: 0.28, ghoul: 0.22, bandit: 0.22, boar: 0.32, stag: 0.34, deer: 0.32, roe: 0.26,
    chamois: 0.26, cow: 0.42, horse: 0.44, bear: 0.46, wyrm: 0.55, eel: 0.48
  })
});

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function bedStructAt(s, x, y) {
  if (!s.cellAt || !s.structures) return false;
  const v = s.cellAt(x, y), sidx = (v >>> 24) & 255;
  if (!sidx) return false;
  const st = s.structures[sidx - 1];
  return !!(st && !st.broken && st.kind === 'bed');
}

// Un être génère-t-il une collision bloquante ? Faux pour les morts, carcasses, fantômes et PNJ allongés au lit.
export function isBodySolid(s, idx) {
  if (!s || !s.dv || idx < 0 || idx >= s.npcCount) return false;
  const b = idx * ST, f = s.dv.getUint32(b + 32, true);
  if (!(f & FL.ALIVE) || (f & (FL.DEAD | FL.CARCASS | FL.GHOST))) return false;
  if (f & FL.ASLEEP) {
    const e = s.ext && s.ext[idx];
    if (e && e.bedAt) return false;
    const gx = s.dv.getInt16(b + 4, true), gy = s.dv.getInt16(b + 6, true);
    const fu = furnAt(gx, gy);
    if ((fu && fu.use === 'bed') || bedStructAt(s, gx, gy)) return false;
  }
  return true;
}

// Rayon structurel exact (m) à partir d'un descripteur d'entité { bitFlags, ageLife, bodyFat, beastVar, stage } et ext.
// Ignore totalement armes, boucliers, sacs, capes et équipements.
export function bodyRadius(n, ext) {
  if (!n) return BODY_COL.humanAdult;
  const f = n.bitFlags | 0, e = ext || null;
  if (f & FL.BEAST) {
    const k = (e && e.kind) || WILD[(n.beastVar | 0) & 3] || 'wolf';
    let r = BODY_COL.species[k] || 0.28;
    if ((n.stage | 0) === 0 && !(e && e.kind && k !== 'wolf' && k !== 'boar' && k !== 'bear' && k !== 'stag')) r *= BODY_COL.youngScale;
    const sc = e && Number.isFinite(e.scale) ? clamp(e.scale, 0.5, 2.2) : 1;
    return r * sc;
  }
  const age = n.ageLife !== undefined ? (n.ageLife & 7) : 3;
  const base = BODY_COL.humanAge[age < 3 ? age : 3];
  const fat = n.bodyFat !== undefined ? clamp((n.bodyFat - 100) / 155, -0.5, 1) * BODY_COL.fatSpan : 0;
  const sc = e && Number.isFinite(e.scale) ? clamp(e.scale, 0.65, 1.35) : 1;
  return clamp((base + fat) * sc, 0.1, BODY_COL.doorWidth * 0.42);
}

// Même calcul depuis mesh.userData (rendu / locomotion) sans dépendance Three.js.
bodyRadius.fromMesh = (mesh) => {
  const u = mesh && mesh.userData;
  if (!u) return BODY_COL.humanAdult;
  if (u.beast) {
    let r = BODY_COL.species[u.kind] || 0.28;
    const sc = mesh.scale && Number.isFinite(mesh.scale.x) ? clamp(mesh.scale.x, 0.5, 2.2) : 1;
    return r * sc;
  }
  const age = u.age !== undefined ? (u.age & 7) : 3;
  const base = BODY_COL.humanAge[age < 3 ? age : 3];
  const h = u.look && Number.isFinite(u.look.height) ? clamp(u.look.height, 0.85, 1.15) : 1;
  return clamp(base * h, 0.1, BODY_COL.doorWidth * 0.42);
};

// Lecture directe dans s.dv (zéro allocation) : rayon structurel exact de l'entité idx.
export function entityBodyR(s, idx) {
  if (!s || !s.dv || idx < 0 || idx >= s.npcCount) return BODY_COL.humanAdult;
  const b = idx * ST, d = s.dv, f = d.getUint32(b + 32, true), e = s.ext && s.ext[idx];
  if (f & FL.BEAST) {
    const k = (e && e.kind) || WILD[d.getUint8(b + 27) & 3] || 'wolf';
    let r = BODY_COL.species[k] || 0.28;
    if (d.getUint8(b + 26) === 0 && !(e && e.kind && k !== 'wolf' && k !== 'boar' && k !== 'bear' && k !== 'stag')) r *= BODY_COL.youngScale;
    const sc = e && Number.isFinite(e.scale) ? clamp(e.scale, 0.5, 2.2) : 1;
    return r * sc;
  }
  const age = d.getUint8(b + 63) & 7;
  const base = BODY_COL.humanAge[age < 3 ? age : 3];
  const fat = clamp((d.getUint8(b + 58) - 100) / 155, -0.5, 1) * BODY_COL.fatSpan;
  const sc = e && Number.isFinite(e.scale) ? clamp(e.scale, 0.65, 1.35) : 1;
  return clamp((base + fat) * sc, 0.1, BODY_COL.doorWidth * 0.42);
}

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
  if (px !== cx && cellBlocked(s, x0, y0, px, cz, self)) return true;
  if (mx !== cx && cellBlocked(s, x0, y0, mx, cz, self)) return true;
  if (pz !== cz && cellBlocked(s, x0, y0, cx, pz, self)) return true;
  if (mz !== cz && cellBlocked(s, x0, y0, cx, mz, self)) return true;
  if (px !== cx && pz !== cz && cellBlocked(s, x0, y0, px, pz, self)) return true;
  if (mx !== cx && pz !== cz && cellBlocked(s, x0, y0, mx, pz, self)) return true;
  if (px !== cx && mz !== cz && cellBlocked(s, x0, y0, px, mz, self)) return true;
  if (mx !== cx && mz !== cz && cellBlocked(s, x0, y0, mx, mz, self)) return true;
  return false;
}

// Résout le chevauchement entre deux corps a et b (positions monde ax, az, bx, bz).
// Écrit [dax, daz, dbx, dbz] dans out (0 alloc). Jamais de poussée dans un obstacle solide ; glissement tangentiel déterministe en blocage.
export function resolveBodyPair(s, a, b, ax, az, bx, bz, dt = 1 / 60, out = _out) {
  out[0] = out[1] = out[2] = out[3] = 0;
  if (!isBodySolid(s, a) || !isBodySolid(s, b)) return false;
  const ra = entityBodyR(s, a), rb = entityBodyR(s, b), minD = ra + rb;
  let dx = bx - ax, dz = bz - az, d2 = dx * dx + dz * dz;
  if (d2 >= minD * minD) return false;
  let nx, nz, dist;
  if (d2 > 1e-8) { dist = Math.sqrt(d2); nx = dx / dist; nz = dz / dist; }
  else {
    dist = 0;
    const ang = (hash2D(a, b, (s.seed || 1) ^ 0x9e3779b9) & 1023) * (6.283185307179586 / 1024);
    nx = Math.cos(ang); nz = Math.sin(ang);
  }
  const lim = BODY_COL.maxStep * clamp((dt > 0 ? dt : 1 / 60) * 15, 0.25, 1.5);
  const push = Math.min(minD - dist, lim);
  const wa = a === s.playerIdx ? 0.25 : b === s.playerIdx ? 0.75 : 0.5, wb = 1 - wa;
  let pa = push * wa, pb = push * wb;
  const okA = (sx, sz) => !worldPosSolid(s, ax + sx, az + sz, ra, a);
  const okB = (sx, sz) => !worldPosSolid(s, bx + sx, bz + sz, rb, b);
  let dax = -nx * pa, daz = -nz * pa, dbx = nx * pb, dbz = nz * pb;
  const freeA = okA(dax, daz), freeB = okB(dbx, dbz);
  if (!freeA && freeB) {
    dax = 0; daz = 0;
    if (okB(nx * push, nz * push)) { dbx = nx * push; dbz = nz * push; }
  } else if (freeA && !freeB) {
    dbx = 0; dbz = 0;
    if (okA(-nx * push, -nz * push)) { dax = -nx * push; daz = -nz * push; }
  } else if (!freeA && !freeB) {
    dax = daz = dbx = dbz = 0;
    const sg = a < b ? 1 : -1, sl = push * BODY_COL.slideK;
    for (let k = 0; k < 2; k++) {
      const sgn = k === 0 ? sg : -sg, tx = -nz * sgn * sl, tz = nx * sgn * sl;
      if (okA(tx, tz)) { dax = tx; daz = tz; }
      if (okB(-tx, -tz)) { dbx = -tx; dbz = -tz; }
      if (dax || daz || dbx || dbz) break;
    }
  }
  if (!dax && !daz && !dbx && !dbz) return false;
  out[0] = dax; out[1] = daz; out[2] = dbx; out[3] = dbz;
  return true;
}

// Passe de séparation sur une liste d'entités (pos = Float32Array [x0,z0,x1,z1,...], indices = Int32Array/Array, count).
export function separateBodies(s, pos, indices, count, dt = 1 / 60) {
  let moved = 0;
  for (let i = 0; i < count; i++) {
    const a = indices[i];
    if (!isBodySolid(s, a)) continue;
    for (let j = i + 1; j < count; j++) {
      const b = indices[j];
      if (resolveBodyPair(s, a, b, pos[i * 2], pos[i * 2 + 1], pos[j * 2], pos[j * 2 + 1], dt, _out)) {
        pos[i * 2] += _out[0]; pos[i * 2 + 1] += _out[1];
        pos[j * 2] += _out[2]; pos[j * 2 + 1] += _out[3];
        moved++;
      }
    }
  }
  return moved;
}
