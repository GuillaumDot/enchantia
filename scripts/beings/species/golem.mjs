// scripts/beings/species/golem.mjs — Golem des ruines (Z4) : colosse de pierre trapu de 2,0 m, bâti de gros blocs taillés séparés par de
// vrais creux (plans de coupe, comme crag() du troll). Tête : bloc distinct en avant des épaules, sourcils en surplomb. Épaules larges et
// inégales. Poings énormes posés au sol à la place des pattes avant, jambes courtes derrière. Runes au fond de rainures sur le dos et le
// dessus des épaules, mousse sur les seules faces du dessus. Chaque bloc suit un seul os ; une boule prise dans les deux blocs voisins ferme
// chaque jointure quand elle plie (sans elle, il se disloquait). Matières : stone_golem (pierre) et eye_glow.
// Os : ceux du contrat des bêtes, aux mêmes places que le troll (Knee avant = coude, Knee arrière = cheville, Tail = coccyx).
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
    pl(m, (3 - bevel * (0.6 + 0.8 * hash(seed * 3 + j))) / Math.hypot(a / h[0], b / h[1], e / h[2])); j++;
  }
  return q;
}
// Bloc le long d'un segment a -> b (membre), section 2·w × 2·t : l'axe Y du bloc suit le membre (block : X, puis Y, puis Z).
function limbBlock(B, a, b, w, t, o = {}) {
  let d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); if (d[1] < 0) d = [-d[0], -d[1], -d[2]];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return block(B, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [w, len / 2 + (o.ext ?? 0.04), t], { ...o, rot: [Math.asin(d[2]), 0, Math.atan2(-d[0], d[1])] });
}

export default {
  key: 'beast_golem', kind: 'golem', h: 0.0095, tris: 3500, tex: 512, mat: 'stone_golem', sigma: 0.08, ao: 0.08, aoK: 0.6,
  mats: { stone_golem: { rough: 0.96 }, eye_glow: { rough: 0.3, emissive: [0.3, 0.62, 0.8] } },
  body: { k: 0.025, bone: 'Spine', part: 'body', tag: 'block' },
  bones: quadBones({ spine: [0, 1.3, 0], neck: NK, tail: [0, 1.05, -1.09], front: { hip: SH, knee: EL }, hind: { hip: HP, knee: AN } }),

  flesh(B) {
    let sd = 1;
    // tronc : bassin, reins, poitrail, dos en blocs empilés, en pente des épaules au bassin
    block(B, [0, 0.94, -0.42], [0.4, 0.26, 0.34], { seed: sd++, tag: 'pelvis' });
    block(B, [0, 1.16, -0.02], [0.4, 0.24, 0.36], { seed: sd++, rot: [0.08, 0, 0] });
    block(B, [0, 1.3, -0.3], [0.37, 0.17, 0.32], { seed: sd++, rot: [-0.34, 0.06, 0], tag: 'back' }); // reins
    block(B, [0, 1.44, 0.22], [0.47, 0.27, 0.36], { seed: sd++, rot: [-0.1, 0, 0], tag: 'chest' });
    block(B, [0.02, 1.64, -0.04], [0.4, 0.17, 0.33], { seed: sd++, rot: [-0.2, 0.05, 0], tag: 'back' });
    block(B, [-0.03, 1.82, 0.12], [0.27, 0.1, 0.25], { seed: sd++, rot: [-0.12, -0.12, 0], tag: 'back' }); // dalle de la nuque
    B.both((s) => { const h = s > 0 ? 2 : 3; B.cone([0.2 * s, 0.98, -0.42], [0.29 * s, 0.86, -0.6], 0.17, 0.16, { k: 0.04, bone: 'Hip' + h, tag: 'leg' }); }); // lien bassin-jambe
    // tête : bloc distinct en avant des épaules, sourcils en surplomb
    B.set({ bone: 'Neck', part: 'head', tag: 'head' });
    B.cone([0, 1.46, 0.46], [0, 1.54, 0.74], 0.19, 0.15, { k: 0.04, tag: 'neck' }); // lien poitrail-tête
    block(B, [0, 1.64, 0.82], [0.2, 0.17, 0.19], { seed: sd++, tag: 'head' });
    block(B, [0, 1.76, 0.87], [0.22, 0.06, 0.2], { seed: sd++, rot: [0.1, 0, 0], tag: 'brow' });
    block(B, [0, 1.485, 0.87], [0.17, 0.075, 0.18], { seed: sd++, rot: [-0.06, 0, 0], tag: 'jaw' }); // mâchoire
    B.set({ bone: 'Spine', part: 'body', tag: 'block' });
    // bras : épaule, bras, avant-bras en massue, poing posé au sol ; une boule à chaque jointure, prise dans les deux blocs, la ferme quand elle plie
    B.both((s) => {
      const f = s > 0 ? 0 : 1, big = s > 0, X = (p) => [p[0] * 0.95 * s, p[1], p[2]];
      block(B, X([0.42, big ? 1.71 : 1.67, 0.34]), big ? [0.24, 0.23, 0.29] : [0.225, 0.2, 0.27], { seed: sd++, rot: [0, 0, -0.14 * s], bone: 'Hip' + f, part: 'legF', tag: 'shoulder' }); // larges et inégales ; suivent le bras
      B.ball(X([0.32, 1.56, 0.36]), 0.2, { k: 0.03, bone: 'Hip' + f, part: 'legF', tag: 'arm' }); // articulation
      limbBlock(B, X([0.46, 1.6, 0.4]), X([0.49, 1.02, 0.36]), 0.155, 0.18, { seed: sd++, bone: 'Hip' + f, part: 'legF', tag: 'arm' });
      B.ball(X(EL), [0.13, 0.15, 0.15], { k: 0.02, bone: 'Knee' + f, part: 'legF', tag: 'elbow' });
      limbBlock(B, X([0.485, 0.88, 0.37]), X([0.475, 0.42, 0.52]), 0.19, 0.21, { seed: sd++, ext: 0.03, bone: 'Knee' + f, part: 'legF', tag: 'forearm' });
      B.ball(X([0.47, 0.36, 0.56]), 0.15, { k: 0.02, bone: 'Knee' + f, part: 'legF', tag: 'fist' });
      block(B, X([0.46, 0.185, 0.68]), [0.205, 0.18, 0.25], { seed: sd++, bone: 'Knee' + f, part: 'legF', tag: 'fist' });
      block(B, X([0.46, 0.27, 0.86]), [0.19, 0.1, 0.13], { seed: sd++, bone: 'Knee' + f, part: 'legF', tag: 'fist' }); // phalanges repliées
    });
    // jambes courtes derrière
    B.both((s) => {
      const h = s > 0 ? 2 : 3, X = (p) => [p[0] * s, p[1], p[2]];
      limbBlock(B, X([0.3, 0.92, -0.62]), X([0.36, 0.42, -0.7]), 0.165, 0.19, { seed: sd++, bone: 'Hip' + h, part: 'legH', tag: 'leg' });
      B.ball(X([0.375, 0.26, -0.78]), 0.13, { k: 0.02, bone: 'Knee' + h, part: 'legH', tag: 'shin' }); // cheville
      block(B, X([0.385, 0.1, -0.74]), [0.17, 0.1, 0.27], { seed: sd++, bone: 'Knee' + h, part: 'legH', tag: 'foot' });
    });
    block(B, [0, 1.0, -0.78], [0.2, 0.15, 0.13], { seed: sd++, bone: 'Tail', k: 0.02, tag: 'pelvis' }); // coccyx, pris dans le bassin
  },

  // yeux lumineux : deux petites billes dans l'ombre des sourcils (matière eye_glow), os Neck
  parts(X) { X.both((s) => { X.orb([0.085 * s, 1.67, 1.005], 0.03, { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_glow' }); }); },

  paint(c, K) {
    if (c.tag === 'eye') return K.hex(0xbfe8f2);
    const x = c.x, y = c.y, z = c.z, n = K.fbm(x * 3 + 5, y * 3, z * 3, 3), g = K.fbm(x * 40, y * 40, z * 40, 2);
    let col = K.mix(K.hex(0x8d8a80), K.hex(0xb3ad9c), K.sstep(0.4, 0.7, n)); col = K.mix(col, K.hex(0x5f6063), K.sstep(0.5, 0.3, n) * 0.6);
    // runes gravées : traits sombres en bâtons sur le dos et le dessus des épaules
    const back = c.ny > 0.25 && z < 0.45 && y > 1.45 && c.part !== 'head';
    if (back && K.hash3(Math.floor(x / 0.16), Math.floor((z * 0.8 + y * 0.6) / 0.2), 9) > 0.35) {
      const u = x, v = z * 0.8 + y * 0.6, gx = Math.floor(u / 0.16), gz = Math.floor(v / 0.2), fx = u / 0.16 - gx - 0.5, fz = v / 0.2 - gz - 0.5, kind = Math.floor(K.hash3(gx, gz, 3) * 4);
      const st = kind === 0 ? Math.abs(fx) : kind === 1 ? Math.abs(fx - fz * 0.6) : kind === 2 ? Math.abs(fz + 0.2) : Math.min(Math.abs(fx), Math.abs(fz));
      if (st < 0.075 && Math.abs(fx) < 0.34 && Math.abs(fz) < 0.38) { const rn = K.sstep(0.075, 0.04, st); col = K.mix(K.mix(col, K.hex(0x24282a), 0.8), K.hex(0x7fc4d6), rn); } // trait bleu au fond d'une rainure sombre
    }
    // mousse sur les seules faces du dessus
    const moss = K.sstep(0.55, 0.85, c.ny) * K.sstep(0.42, 0.62, K.fbm(x * 5, y * 5, z * 5 + 3, 3));
    col = K.mix(col, K.hex(0x46532f), moss * 0.85);
    if (c.part === 'head' && z > 0.95 && Math.abs(y - 1.665) < 0.04 && Math.abs(x) < 0.15) col = K.hex(0x1d2a30); // fente des yeux
    const k = 0.86 + 0.28 * (g - 0.5); return [col[0] * k, col[1] * k, col[2] * k];
  }
};
