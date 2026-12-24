// scripts/beings/species/golem.mjs — Golem des ruines (Z4), lot 6.1 : colosse de pierre trapu de 2,0 m, bâti de gros blocs taillés
// séparés par de vrais creux (plans de coupe, comme crag() du troll). Tête : bloc distinct en avant des épaules, visible du dessus.
// Épaules larges et inégales. Poings énormes posés au sol à la place des pattes avant, jambes courtes derrière. Runes gravées sur le dos
// et le dessus des épaules, mousse sur les seules faces du dessus. Matières : stone_golem (pierre) et eye_glow.
// Os : ceux du contrat des bêtes, aux mêmes places que l'ancien golem (Knee avant = coude, Knee arrière = cheville, Tail = coccyx).
import { quadBones } from '../build.mjs';

const SH = [0.44, 1.6, 0.48], EL = [0.5, 0.9, 0.35];
const HP = [0.27, 1.0, -0.76], AN = [0.38, 0.2, -0.8];
const NK = [0, 1.4, 0.6];
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const hash = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

// Bloc taillé : boule coupée par 6 plans (boîte orientée de demi-côtés h autour de c, axes u, v, w), coins abattus, k petit = arêtes vives.
function block(B, c, h, o = {}) {
  const { rot = [0, 0, 0], k = 0.012, bevel = 0.22, tag = 'block', seed = 1, ...rest } = o;
  const [rx, ry, rz] = rot, cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const R = (p) => { let [x, y, z] = p; [y, z] = [y * cx - z * sx, y * sx + z * cx]; [x, z] = [x * cy + z * sy, -x * sy + z * cy]; [x, y] = [x * cz - y * sz, x * sz + y * cz]; return [x, y, z]; };
  const ax = [R([1, 0, 0]), R([0, 1, 0]), R([0, 0, 1])];
  const q = B.ball(c, Math.hypot(...h) * 1.02, { k, tag, ...rest }); q.clip = [];
  const pl = (m, d) => { m = unit(m); q.clip.push([m[0], m[1], m[2], dot(m, c) + d]); };
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) pl(ax[i].map((v) => v * s), h[i] * (0.97 + 0.06 * hash(seed * 7 + i * 2 + s)));
  let j = 0;
  for (const a of [1, -1]) for (const b of [1, -1]) for (const e of [1, -1]) { // coins abattus
    if (hash(seed * 13 + j) < 0.35) { j++; continue; }
    const m = [0, 1, 2].map((i) => ax[0][i] * a / h[0] + ax[1][i] * b / h[1] + ax[2][i] * e / h[2]);
    const n = unit(m), d = Math.min(...[0, 1, 2].map(() => 0)) + (3 - bevel * (0.6 + 0.8 * hash(seed * 3 + j))) / Math.hypot(a / h[0], b / h[1], e / h[2]) * Math.hypot(a / h[0], b / h[1], e / h[2]) / Math.hypot(a / h[0], b / h[1], e / h[2]);
    pl(n, d); j++;
  }
  return q;
}
// Bloc le long d'un segment a -> b (membre), section 2·w × 2·t.
function limbBlock(B, a, b, w, t, o = {}) {
  const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const yaw = Math.atan2(d[0], d[2]), pitch = -Math.asin(Math.max(-1, Math.min(1, d[1])));
  return block(B, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [w, len / 2 + (o.ext ?? 0.04), t], { ...o, rot: [pitch, yaw, o.roll || 0] });
}

export default {
  key: 'beast_golem', kind: 'golem', h: 0.0095, tris: 3500, tex: 512, mat: 'stone_golem', sigma: 0.08, ao: 0.08, aoK: 0.6,
  mats: { stone_golem: { rough: 0.96 }, eye_glow: { rough: 0.3, emissive: [0.3, 0.62, 0.8] } },
  body: { k: 0.025, bone: 'Spine', part: 'body', tag: 'block' },
  bones: quadBones({ spine: [0, 1.3, 0], neck: NK, tail: [0, 1.05, -1.09], front: { hip: SH, knee: EL }, hind: { hip: HP, knee: AN } }),

  flesh(B) {
    let sd = 1;
    // tronc : bassin, ventre, poitrail, dos en blocs empilés
    block(B, [0, 0.92, -0.36], [0.44, 0.27, 0.36], { seed: sd++, tag: 'pelvis' });
    block(B, [0, 1.22, -0.08], [0.42, 0.2, 0.38], { seed: sd++, rot: [0.08, 0, 0] });
    block(B, [0, 1.46, 0.2], [0.47, 0.22, 0.36], { seed: sd++, rot: [-0.1, 0, 0], tag: 'chest' });
    block(B, [0.02, 1.66, -0.02], [0.42, 0.13, 0.36], { seed: sd++, rot: [0.12, 0.05, 0], tag: 'back' });
    block(B, [-0.03, 1.8, -0.1], [0.34, 0.1, 0.3], { seed: sd++, rot: [0.1, -0.08, 0], tag: 'back' }); // dessus du dos
    // épaules larges et inégales
    B.both((s) => {
      const big = s > 0;
      block(B, [0.35 * s, big ? 1.74 : 1.68, 0.3], big ? [0.19, 0.2, 0.27] : [0.165, 0.17, 0.24], { seed: sd++, rot: [0, 0, -0.12 * s], tag: 'shoulder' });
    });
    B.cone([0, 1.6, 0.3], [0, 1.62, 0.62], 0.2, 0.17, { k: 0.04, tag: 'neck' }); // lien poitrail-tête
    B.both((s) => { const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      B.cone([0.3 * s, 1.5, 0.26], [0.46 * s, 1.6, 0.34], 0.17, 0.15, { k: 0.04, bone: 'Hip' + f, tag: 'arm' }); // lien épaule-bras
      B.cone([0.26 * s, 0.95, -0.4], [0.3 * s, 0.86, -0.62], 0.17, 0.15, { k: 0.04, bone: 'Hip' + h, tag: 'leg' }); }); // lien bassin-jambe
    // tête : bloc distinct en avant des épaules
    B.set({ bone: 'Neck', part: 'head', tag: 'head' });
    block(B, [0, 1.58, 0.66], [0.17, 0.13, 0.16], { seed: sd++, k: 0.03, tag: 'neck' });
    block(B, [0, 1.8, 0.8], [0.23, 0.2, 0.21], { seed: sd++, rot: [0.06, 0, 0], tag: 'head' });
    block(B, [0, 1.63, 0.86], [0.18, 0.07, 0.16], { seed: sd++, k: 0.02, tag: 'jaw' }); // mâchoire
    B.set({ bone: 'Spine', part: 'body', tag: 'block' });
    // bras : épaule -> coude -> poignet, poings posés au sol
    B.both((s) => {
      const f = s > 0 ? 0 : 1;
      limbBlock(B, [0.42 * s, 1.62, 0.34], [0.43 * s, 0.62, 0.44], 0.15, 0.16, { seed: sd++, bone: 'Hip' + f, rot2: 0, tag: 'arm' });
      limbBlock(B, [0.43 * s, 1.08, 0.4], [0.45 * s, 0.22, 0.62], 0.15, 0.16, { seed: sd++, bone: 'Knee' + f, tag: 'forearm' });
      block(B, [0.46 * s, 0.265, 0.70], [0.21, 0.22, 0.40], { seed: sd++, bone: 'Knee' + f, tag: 'fist', rot: [0.1, 0, 0] });
      B.cone([0.44 * s, 0.42, 0.5], [0.46 * s, 0.24, 0.66], 0.15, 0.17, { k: 0.03, bone: 'Knee' + f, tag: 'fist' }); // lien avant-bras-poing
      B.cone([0.43 * s, 1.0, 0.42], [0.44 * s, 0.72, 0.56], 0.15, 0.15, { k: 0.03, bone: 'Knee' + f, tag: 'elbow' }); // lien bras-avant-bras (coude)
    });
    // jambes courtes derrière
    B.both((s) => {
      const h = s > 0 ? 2 : 3;
      limbBlock(B, [0.27 * s, 0.92, -0.62], [0.33 * s, 0.36, -0.6], 0.15, 0.16, { seed: sd++, bone: 'Hip' + h, tag: 'leg' });
      limbBlock(B, [0.33 * s, 0.36, -0.6], [0.35 * s, 0.16, -0.78], 0.13, 0.14, { seed: sd++, bone: 'Knee' + h, tag: 'shin' });
      block(B, [0.40 * s, 0.09, -0.86], [0.15, 0.09, 0.34], { seed: sd++, bone: 'Knee' + h, tag: 'foot' });
    });
    block(B, [0, 1.0, -0.9], [0.12, 0.1, 0.3], { seed: sd++, bone: 'Tail', k: 0.03, tag: 'pelvis' }); // coccyx, enfoncé dans le bassin pour rester d'un seul tenant
  },

  // yeux lumineux : deux petites billes dans la fente du visage (matière eye_glow), os Neck
  parts(X) { X.both((s) => { X.orb([0.085 * s, 1.66, 1.0], 0.03, { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_glow' }); }); },

  paint(c, K) {
    if (c.tag === 'eye') return K.hex(0xbfe8f2);
    const x = c.x, y = c.y, z = c.z, n = K.fbm(x * 3 + 5, y * 3, z * 3, 3), g = K.fbm(x * 40, y * 40, z * 40, 2);
    let col = K.mix(K.hex(0x8d8a80), K.hex(0xb3ad9c), K.sstep(0.4, 0.7, n)); col = K.mix(col, K.hex(0x5f6063), K.sstep(0.5, 0.3, n) * 0.6);
    // runes gravées : traits sombres en bâtons sur le dos et le dessus des épaules
    const back = c.ny > 0.25 && z < 0.45 && y > 1.45 && c.part !== 'head';
    if (back) {
      const u = x, v = z * 0.8 + y * 0.6, gx = Math.floor(u / 0.16), gz = Math.floor(v / 0.2), fx = u / 0.16 - gx - 0.5, fz = v / 0.2 - gz - 0.5, kind = Math.floor(K.hash3(gx, gz, 3) * 4);
      const st = kind === 0 ? Math.abs(fx) : kind === 1 ? Math.abs(fx - fz * 0.6) : kind === 2 ? Math.abs(fz + 0.2) : Math.min(Math.abs(fx), Math.abs(fz));
      if (st < 0.07 && Math.abs(fx) < 0.32 && Math.abs(fz) < 0.36) col = K.mix(col, K.hex(0x3f6f80), 0.75);
    }
    // mousse sur les seules faces du dessus
    const moss = K.sstep(0.55, 0.85, c.ny) * K.sstep(0.42, 0.62, K.fbm(x * 5, y * 5, z * 5 + 3, 3));
    col = K.mix(col, K.hex(0x46532f), moss * 0.85);
    if (c.part === 'head' && z > 0.9 && Math.abs(y - 1.82) < 0.035 && Math.abs(x) < 0.16 && Math.abs(x) > 0.05) col = K.hex(0x1d2a30); // fente des yeux
    const k = 0.86 + 0.28 * (g - 0.5); return [col[0] * k, col[1] * k, col[2] * k];
  }
};
