// scripts/beings/species/ghoul.mjs — Goule adulte, à sa vraie taille : 0,95 m aux épaules, 0,72 m aux hanches, 1,35 m du nez à la croupe.
// Charognard décharné qui marche à quatre pattes comme un grand singe : bras très longs et maigres posés sur de longues mains griffues,
// jambes courtes repliées, dressées sur la plante (talon en l'air), épaules énormes et voûtées, côtes et échine en saillie, crâne chauve
// tendu en avant sur un cou maigre, orbites creuses où luisent deux yeux, gueule sans lèvres trop large aux dents en scie, pas de queue.
// Os : Knee avant = coude (plié au repos, la patte se déplie en partant vers l'arrière), Knee arrière = talon, Tail = coccyx.
// Les os qui saillent sous la peau (côtes, vertèbres, bassin) sont de vrais volumes : la peinture les retrouve par leur distance (primDist).
import { quadBones } from '../build.mjs';
import { primDist } from '../sdf.mjs';

const FZ = 0.36, HZ = -0.37; // mains / plantes des pieds (z)
const SH = [0.172, 0.79, 0.27], EL = [0.226, 0.43, 0.185], WR = [0.2, 0.078, FZ - 0.02]; // épaule, coude, poignet (côté gauche)
const HP = [0.118, 0.6, -0.4], KN = [0.2, 0.375, -0.17], AN = [0.158, 0.225, -0.47], BA = [0.163, 0.034, HZ]; // hanche, genou, talon, plante
const NK = [0, 0.79, 0.36], OY = 0.84, OZ = 0.625, hd = (x, y, z) => [x, OY + y, OZ + z]; // base du cou ; centre du crâne : la tête est posée par rapport à lui
const SPINE = [[0.35, 0.835], [0.27, 0.882], [0.17, 0.89], [0.05, 0.862], [-0.08, 0.81], [-0.21, 0.768], [-0.34, 0.738], [-0.46, 0.7], [-0.54, 0.662]]; // échine (z, y), du cou au coccyx
const RC = [0, 0.735, 0.17], RR = [0.145, 0.172, 0.215], RT = -0.22; // cage thoracique : centre, demi-axes, bascule (l'avant plus haut)
const FINGERS = [[-0.5, 0.085], [-0.16, 0.105], [0.16, 0.108], [0.46, 0.092]]; // doigts : angle autour de l'axe de la main (rad, + vers l'extérieur), longueur
const EYE = [0.034, -0.03, 0.105]; // centre de l'orbite (repère du crâne)
const MX = [0.055, 0.112, 0.038, 0.032, 1.15], JA = [0.047, -0.127, 0.012], JC = [0.016, -0.15, 0.118]; // mâchoire du haut (z arrière, z avant, rayons, largeur) ; angle et bout de la mandibule
let BODY = null, BONES = [], LAST = ''; // la chair (pour poser les pièces nettes à fleur de peau) ; volumes d'os sous la peau (pour la peinture) ; dernière nappe vue par paint

const spineAt = (t) => { const n = SPINE.length - 1, i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i; return [0, SPINE[i][1] + (SPINE[i + 1][1] - SPINE[i][1]) * f, SPINE[i][0] + (SPINE[i + 1][0] - SPINE[i][0]) * f]; };
const ribPt = (s, zi, phi) => { // point d'une côte sur la cage : zi le long de la cage, phi depuis l'échine (0) vers le sternum (π)
  const f = Math.sqrt(Math.max(0.05, 1 - (zi / RR[2]) ** 2)) * 0.955, x = RR[0] * f * Math.sin(phi) * s, y = RR[1] * f * Math.cos(phi), c = Math.cos(RT), sn = Math.sin(RT);
  return [RC[0] + x, RC[1] + y * c - zi * sn, RC[2] + y * sn + zi * c];
};
// Point de la peau atteint en partant de p dans la direction d (marche dans le champ de chair), enfoncé de « sink » mètres.
function skin(p, d, sink = 0) {
  const l = Math.hypot(d[0], d[1], d[2]), u = [d[0] / l, d[1] / l, d[2] / l], q = p.slice();
  for (let i = 0; i < 80; i++) { const e = BODY.dist(q[0], q[1], q[2]); if (e < 2e-4) break; q[0] += u[0] * e; q[1] += u[1] * e; q[2] += u[2] * e; }
  return [q[0] + u[0] * sink, q[1] + u[1] * sink, q[2] + u[2] * sink];
}
const boneNear = (c) => { let m = 1; for (const q of BONES) { const d = primDist(q, c.x, c.y, c.z); if (d < m) m = d; } return m; }; // distance à l'os le plus proche (m)

export default {
  key: 'beast_ghoul', kind: 'ghoul', h: 0.0054, tris: 3100, tex: 512, mat: 'skin_ghoul', sigma: 0.02,
  mats: { skin_ghoul: { rough: 0.8 }, eye_glow: { rough: 0.3, emissive: [0.55, 0.62, 0.2] }, claw_dark: { rough: 0.45 }, teeth_bone: { rough: 0.5 } },
  body: { k: 0.04, bone: 'Spine', part: 'body', tag: 'skin' },
  bones: quadBones({ spine: [0, 0.74, 0], neck: NK, tail: [0, 0.665, -0.535], front: { hip: SH, knee: EL }, hind: { hip: HP, knee: AN } }),

  flesh(B) {
    BODY = B; BONES = [];
    const bone = (q) => (BONES.push(q), q);
    // tronc : cage thoracique en tonneau, bréchet, taille creusée, bassin osseux
    B.ball(RC, RR, { rot: [RT, 0, 0], tag: 'cage' });
    B.cone([0, 0.625, 0.33], [0, 0.585, 0.13], 0.05, 0.04, { k: 0.04, tag: 'cage' }); // bréchet
    B.cone([0, 0.715, -0.03], [0, 0.668, -0.33], 0.076, 0.062, { s: [0.8, 1, 1], k: 0.05, tag: 'belly' });
    B.ball([0, 0.645, -0.43], [0.11, 0.078, 0.12], { k: 0.04, tag: 'pelvis' });
    B.both((s) => {
      bone(B.ball([0.088 * s, 0.703, -0.365], [0.032, 0.028, 0.05], { k: 0.025, tag: 'pelvis' })); // crêtes iliaques
      B.cone([0.075 * s, 0.86, 0.16], [0.15 * s, 0.868, 0.265], 0.056, 0.08, { k: 0.05, tag: 'back' }); // omoplates en bosse (tiennent au tronc)
      for (let i = 0; i < 6; i++) { // côtes : arcs sur la cage, qui fuient vers l'arrière en descendant
        const zi = 0.1 - i * 0.05, top = 2.25 - i * 0.13, pts = [0, 1, 2, 3, 4].map((j) => { const phi = 0.5 + (top - 0.5) * j / 4; return ribPt(s, zi - 0.05 * (phi - 0.5), phi); });
        for (let j = 0; j < 4; j++) bone(B.cone(pts[j], pts[j + 1], 0.013, 0.013, { k: 0.012, tag: 'cage' }));
      }
    });
    // échine : colonne posée sur le dos, vertèbres en chapelet
    B.chain(SPINE.map(([z, y]) => [0, y, z]), SPINE.map(() => 0.032), { k: 0.03, tag: 'back' });
    for (let i = 0; i < 14; i++) { const p = spineAt((i + 0.5) / 14); bone(B.ball([0, p[1] + 0.026, p[2]], [0.016, 0.019, 0.02], { k: 0.012, tag: 'back' })); }
    bone(B.ball([0, 0.655, -0.555], [0.024, 0.024, 0.03], { k: 0.02, bone: 'Tail', tag: 'pelvis' })); // coccyx : pas de queue
    // cou maigre, tête tendue en avant
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.cone([0, 0.795, 0.37], hd(0, -0.04, -0.075), 0.05, 0.038, { k: 0.05 });
    for (let i = 0; i < 3; i++) bone(B.ball([0, 0.846 + i * 0.006, 0.405 + i * 0.05], [0.014, 0.016, 0.018], { k: 0.012 })); // vertèbres de la nuque
    B.ball(hd(0, 0.005, -0.012), [0.074, 0.072, 0.105], { rot: [0.25, 0, 0], k: 0.03, tag: 'skull' }); // boîte crânienne, allongée, front fuyant
    B.ball(hd(0, -0.04, 0.058), [0.052, 0.05, 0.05], { k: 0.025, tag: 'face' }); // face étroite
    B.both((s) => {
      B.cone(hd(0.004 * s, -0.012, 0.1), hd(0.05 * s, 0.004, 0.084), 0.017, 0.018, { k: 0.012, tag: 'brow' }); // arcades froncées
      B.ball(hd(0.058 * s, -0.05, 0.062), [0.018, 0.014, 0.034], { k: 0.012, tag: 'cheek' }); // pommettes
    });
    B.cone(hd(0, -0.076, MX[0]), hd(0, -0.08, MX[1]), MX[2], MX[3], { k: 0.015, s: [MX[4], 0.6, 1], tag: 'muzzle' }); // mâchoire du haut, plate, sans nez
    B.both((s) => { // mandibule : deux branches maigres qui se rejoignent au menton, gueule ouverte
      B.cone(hd(0.05 * s, -0.07, 0.005), hd(JA[0] * s, JA[1], JA[2]), 0.016, 0.014, { k: 0.01, tag: 'jaw' });
      B.cone(hd(JA[0] * s, JA[1], JA[2]), hd(JC[0] * s, JC[1], JC[2]), 0.014, 0.013, { k: 0.01, tag: 'jaw' });
    });
    B.ball(hd(0, JC[1] - 0.001, JC[2] + 0.004), [0.024, 0.014, 0.016], { k: 0.01, tag: 'jaw' }); // menton
    B.ball(hd(0, JC[1] + 0.002, 0.062), [0.04, 0.011, 0.058], { k: 0.01, tag: 'maw' }); // plancher de la gueule
    B.ball(hd(0, -0.108, 0.0), [0.045, 0.04, 0.038], { k: 0.015, tag: 'maw' }); // fond de la gorge
    B.both((s) => B.ball(hd(EYE[0] * s, EYE[1], EYE[2]), 0.026, { cut: true, k: 0.006 })); // orbites
    B.ball(hd(0, -0.06, 0.112), [0.011, 0.016, 0.014], { cut: true, k: 0.005 }); // trou du nez
    // membres
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3, X = (p) => [p[0] * s, p[1], p[2]];
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'arm' });
      B.ball(X([0.182, 0.812, 0.265]), [0.066, 0.08, 0.072], { k: 0.05, tag: 'shoulder' }); // moignon de l'épaule
      B.cone(X(SH), X(EL), 0.042, 0.029, { k: 0.03 }); // bras
      bone(B.ball(X([EL[0], EL[1], EL[2] - 0.012]), 0.034, { k: 0.02 })); // coude saillant
      B.set({ bone: 'Knee' + f });
      B.cone(X(EL), X(WR), 0.031, 0.021, { k: 0.025 }); // avant-bras
      bone(B.ball(X(WR), 0.027, { k: 0.015 })); // poignet noueux
      B.ball(X([0.2, 0.03, FZ + 0.02]), [0.042, 0.024, 0.05], { k: 0.02, tag: 'hand' }); // paume à plat
      B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
      B.ball(X([0.118, 0.61, -0.41]), [0.06, 0.072, 0.075], { k: 0.045 }); // fesse sèche
      B.cone(X(HP), X(KN), 0.052, 0.035, { k: 0.035 }); // cuisse maigre
      bone(B.ball(X(KN), 0.04, { k: 0.02 })); // genou
      B.cone(X(KN), X(AN), 0.034, 0.024, { k: 0.025 }); // jambe
      B.set({ bone: 'Knee' + h });
      bone(B.ball(X([AN[0], AN[1], AN[2] - 0.008]), 0.03, { k: 0.015 })); // talon
      B.cone(X(AN), X(BA), 0.024, 0.027, { k: 0.02, tag: 'foot' }); // pied dressé sur la plante
      B.ball(X([0.165, 0.024, HZ + 0.045]), [0.044, 0.021, 0.055], { k: 0.02, tag: 'foot' }); // orteils
    });
  },

  parts(X) {
    const rnd = (i) => { const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); }; // irrégularité fixe des dents
    X.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      for (const [a, len] of FINGERS) { // doigts osseux en éventail, phalange en l'air, longue griffe au bout
        const dx = Math.sin(a) * s, dz = Math.cos(a), o = [0.2 * s + dx * 0.02, 0.03, FZ + 0.03 + dz * 0.02], at = (t, y) => [o[0] + dx * len * t, y, o[2] + dz * len * t];
        X.tube([at(0, 0.03), at(0.5, 0.044), at(1, 0.014)], [0.013, 0.012, 0.009], { seg: 3, side: [0, 1, 0], bone: 'Knee' + f, tag: 'finger' });
        X.tube([at(0.93, 0.016), at(1.25, 0.014), at(1.52, 0.002)], [0.0085, 0.006, 0], { seg: 3, side: [0, 1, 0], bone: 'Knee' + f, tag: 'claw', mat: 'claw_dark' });
      }
      for (const dx of [-0.026, 0, 0.026]) X.tube([[(0.165 + dx) * s, 0.02, HZ + 0.08], [(0.165 + dx * 1.4) * s, 0.003, HZ + 0.128]], [0.008, 0], { seg: 3, side: [0, 1, 0], bone: 'Knee' + h, tag: 'claw', mat: 'claw_dark' });
      X.orb(hd(EYE[0] * s, EYE[1], EYE[2] - 0.019), 0.009, { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_glow' });
      // dents en scie : rangée du haut plantée sous la mâchoire (arc puis côtés), rangée du bas le long de la mandibule
      const up = [0.2, 0.66, 1.12, 1.52].map((a) => [0.86 * MX[3] * MX[4] * Math.sin(a), MX[1] + 0.86 * MX[3] * Math.cos(a)]).concat([0.5, 0.94, 1.38].map((t) => [0.86 * MX[4] * (MX[3] + (MX[2] - MX[3]) * t * 0.9), MX[1] - (MX[1] - MX[0]) * t * 0.95]));
      const lo = [[0.006, JC[2] + 0.012]].concat([0.03, 0.23, 0.43, 0.63, 0.83].map((t) => [JC[0] + (JA[0] - JC[0]) * t, JC[2] + (JA[2] - JC[2]) * t]));
      up.forEach(([x, z], i) => { const b = skin(hd(x * s, -0.135, z), [0, 1, 0], 0.005), l = (i === 2 ? 0.03 : 0.013 + rnd(i * 2 + f) * 0.012); X.tube([b, [b[0] + 0.002 * s, b[1] - 0.005 - l, b[2] + 0.002]], [0.0062, 0], { seg: 3, bone: 'Neck', tag: 'tooth', mat: 'teeth_bone' }); });
      lo.forEach(([x, z], i) => { const b = skin(hd(x * s, -0.108, z), [0, -1, 0], 0.005), l = (i === 2 ? 0.026 : 0.011 + rnd(i * 2 + f + 31) * 0.012); X.tube([b, [b[0] - 0.001 * s, b[1] + 0.005 + l, b[2]]], [0.006, 0], { seg: 3, bone: 'Neck', tag: 'tooth', mat: 'teeth_bone' }); });
    });
  },

  detail: (x, y, z) => (z > 0.47 && y > 0.64 ? 4 : y < 0.07 ? 2 : y > 0.55 && z > -0.1 && z < 0.4 ? 1.6 : 1),

  paint(c, K) {
    if (c.part !== undefined) LAST = c.part; // l'atelier ne donne la nappe qu'au premier texel de chaque triangle : on la garde
    const head = LAST === 'head', t = LAST[0] === '#' ? LAST.slice(LAST.indexOf(':') + 1) : c.tag, x = c.x, y = c.y, z = c.z;
    if (t === 'eye') return K.hex(0xeaf58a);
    if (t === 'claw') return K.mix(K.hex(0x4a4036), K.hex(0x1d1a17), K.fbm(x * 60, y * 60, z * 60, 2));
    if (t === 'tooth') return K.mix(K.hex(0xd9cfa4), K.hex(0x8a7650), K.sstep(0.35, 0.8, K.fbm(x * 90, y * 90, z * 90, 2)));
    const pale = K.hex(0xa9b39a), mid = K.hex(0x7f8c74), dark = K.hex(0x505b4e), boneC = K.hex(0xc3c7ac), blood = K.hex(0x4e2a24);
    const n = K.fbm(x * 10, y * 10, z * 10, 3), g = K.fbm(x * 45, y * 45, z * 45, 2);
    let col = K.mix(mid, pale, K.sstep(0.4, 0.7, n)); col = K.mix(col, dark, K.sstep(0.5, 0.3, n) * 0.6);
    const bd = boneNear(c); col = K.mix(col, boneC, K.sstep(0.012, -0.004, bd) * 0.55); col = K.mix(col, dark, K.sstep(0.004, 0.02, bd) * K.sstep(0.05, 0.02, bd) * (t === 'cage' ? 0.55 : 0.25)); // os sous la peau, creux entre les os
    if (head) {
      const ex = Math.abs(x) - EYE[0], ey = y - OY - EYE[1], ez = z - OZ - EYE[2], de = Math.hypot(ex, ey, ez);
      col = K.mix(col, [0.05, 0.05, 0.05], K.sstep(0.04, 0.022, de)); // orbites noires
      if (t === 'maw') col = K.hex(0x2a1614);
      if (t === 'muzzle' || t === 'jaw') col = K.mix(col, blood, K.sstep(0.45, 0.6, K.fbm(x * 30, y * 30, z * 30, 2)) * 0.7);
    }
    if (t === 'finger' || t === 'hand' || t === 'foot') col = K.mix(col, K.hex(0x3d3a34), 0.5);
    const k = 0.9 + 0.2 * (g - 0.5);
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
