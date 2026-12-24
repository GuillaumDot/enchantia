// scripts/beings/species/basilisk.mjs — Basilic adulte, à sa vraie taille : 0,50 m au dos à l'aplomb des épaules, 1,70 m du museau à la
// base de la queue, queue épaisse de 1,30 m tenue au-dessus du sol (3,00 m en tout). Grand lézard des landes pierreuses et des ruines,
// entre le varan et le dragon sans ailes : tronc long, large et bas, porté par quatre pattes musclées REDRESSÉES sous les flancs (coude
// vers l'arrière, genou vers l'avant, dans le plan avant-arrière : le pilote ne tourne hanches et genoux que sur X), tête triangulaire
// large à l'arrière, couronne de pointes osseuses, crête d'épines de la nuque au milieu de la queue, gueule entrouverte, gorge renflée,
// gros yeux jaunes saillants à pupille fendue, écailles vert-de-gris sombre à selles ocre bordées de noir (en chevron, effilées vers le
// ventre, sans anneaux sur les pattes : membres sombres semés d'ocre), ventre jaune pâle.
// Choix propres à cette fiche : l'épaule tient au tronc (os Spine) ; l'os Knee est au poignet / à la cheville, relevés comme chez un
// varan qui court (le coude et le genou sont des plis fixes du haut de patte, sur Hip), à l'aplomb de l'avant d'une paume courte : avec
// de longs doigts loin devant le pivot, la main repliée au pas plongeait de 10 cm dans le sol (4 cm ainsi) ; les 0,80 m de l'avant de la
// queue tiennent au tronc et l'os Tail n'en porte que le bout (0,55 m), relevé en courbe au repos : le pilote baisse la queue de 0,25 à
// 0,7 rad en marche et en fuite, une queue de 1,30 m d'un seul bloc labourerait le sol ; pour la même raison, l'attaque « rear » (tronc
// cabré) est à éviter : la queue passerait 0,8 m sous terre. Épines, couronne et griffes partagent une matière (horn_bone) ;
// le centre de l'œil et le pied de chaque épine sont gardés à la pose des pièces, pour les peindre là où elles sont vraiment.
import { quadBones } from '../build.mjs';
import { primDist } from '../sdf.mjs';

const FZ = 0.44, HZ = -0.45, LX = 0.185, HX = 0.195; // pieds avant / arrière (z), écart des pattes (x)
const WR = [LX, 0.14, FZ + 0.015], HK = [HX, 0.145, +(HZ - 0.02).toFixed(3)]; // poignet et cheville : pivots des os Knee, à l'aplomb de l'avant de la paume
const OY = 0.51, OZ = 0.8, hd = (x, y, z) => [x, OY + y, OZ + z]; // centre du crâne : toute la tête est posée par rapport à lui
const TAIL = [[0.378, -0.62, 0.124], [0.366, -0.8, 0.116], [0.358, -0.98, 0.105], [0.354, -1.16, 0.092], [0.357, -1.3, 0.081], [0.366, -1.42, 0.07], [0.388, -1.55, 0.057], [0.422, -1.68, 0.044], [0.468, -1.79, 0.031], [0.525, -1.895, 0.017], [0.55, -1.935, 0.008]]; // y, z, rayon : épaisse à la base, effilée d'un trait, le bout relevé en courbe douce
const TP = 5; // la queue plie à cette clé (os Tail)
const TOES = [[-0.62, 0.052], [-0.2, 0.066], [0.2, 0.07], [0.62, 0.058]]; // doigts : angle depuis l'avant (vers le dehors), longueur
const EYE = { y: OY + 0.012, z: OZ + 0.065, ry: 0.03, rz: 0.036 }, SPN = []; // centre de l'œil (côté de la tête, sous l'arcade) ; épines posées (z, y du pied, hauteur) pour la peinture
const toeAt = (lx, fz, s, a, r, y) => [(lx + Math.sin(a) * r) * s, y, fz + Math.cos(a) * r];
let BODY = null, LAST = null; // la chair, gardée pour poser les pièces nettes à fleur de peau ; dernière pièce peinte

// Point de la peau atteint en partant de p dans la direction d (marche dans le champ de chair), enfoncé de « sink » mètres.
function skin(p, d, sink = 0) {
  const l = Math.hypot(d[0], d[1], d[2]), u = [d[0] / l, d[1] / l, d[2] / l], q = p.slice();
  for (let i = 0; i < 80; i++) { const e = BODY.dist(q[0], q[1], q[2]); if (e < 2e-4) break; q[0] += u[0] * e; q[1] += u[1] * e; q[2] += u[2] * e; }
  return [q[0] + u[0] * sink, q[1] + u[1] * sink, q[2] + u[2] * sink];
}
function boneAt(p) { let b = 'Spine', m = 1e9; for (const q of BODY.P) { if (q.cut) continue; const e = primDist(q, p[0], p[1], p[2]); if (e < m) { m = e; b = q.bone; } } return b; } // os de la chair la plus proche
const crestH = (z) => (z > 0.5 ? 0.085 + (0.7 - z) * 0.2 : z > -0.7 ? 0.105 + 0.025 * Math.cos((z - 0.42) * 6.6) : 0.116 * Math.max(0.28, (z + 1.45) / 0.75)); // hauteur des épines : hautes sur la nuque, les épaules et les hanches, basses au milieu du dos, mourant sur la queue

export default {
  key: 'beast_basilisk', kind: 'basilisk', h: 0.01, tris: 2850, tex: 512, mat: 'scales', sigma: 0.03, ao: 0.06, aoK: 0.55,
  mats: { scales: { rough: 0.55 }, eye_yellow: { rough: 0.18 }, horn_bone: { rough: 0.5 } },
  body: { k: 0.05, bone: 'Spine', part: 'body', tag: 'body' },
  bones: quadBones({ spine: [0, 0.372, 0], neck: [0, 0.39, 0.52], tail: [0, TAIL[TP][0], TAIL[TP][1]], front: { hip: [0.145, 0.355, FZ], knee: WR }, hind: { hip: [0.125, 0.378, HZ], knee: HK } }),

  flesh(B) {
    BODY = B;
    B.ball([0, 0.36, 0.35], [0.176, 0.143, 0.2]); // poitrail profond et ceinture des épaules
    B.cone([0, 0.366, 0.2], [0, 0.384, -0.3], 0.15, 0.138, { s: [1.16, 0.78, 1] }); // tronc long, large et bas
    B.ball([0, 0.34, -0.03], [0.205, 0.122, 0.26], { k: 0.07 }); // ventre large qui pend entre les deux ceintures : vu de dessus, le corps s'évase puis se resserre au bassin
    B.ball([0, 0.386, -0.45], [0.148, 0.114, 0.17]); // bassin
    B.set({ bone: 'Neck', part: 'head' });
    B.cone([0, 0.38, 0.5], hd(0, -0.03, -0.08), 0.118, 0.088, { k: 0.06, s: [1, 0.9, 1], tag: 'neck' }); // cou court et fort, relevé : la tête passe au-dessus de la ligne du dos
    B.ball([0, 0.388, 0.7], [0.08, 0.076, 0.115], { k: 0.04, tag: 'throat' }); // gorge renflée
    B.ball(hd(0, 0.002, -0.01), [0.112, 0.066, 0.105], { tag: 'skull' }); // crâne large et plat
    B.both((s) => B.ball(hd(0.09 * s, -0.024, -0.045), [0.056, 0.055, 0.08], { k: 0.03, tag: 'cheek' })); // angles des mâchoires : tête en triangle, large à l'arrière
    B.cone(hd(0, -0.002, 0.04), hd(0, -0.016, 0.235), 0.08, 0.04, { s: [1.12, 0.6, 1], k: 0.04, tag: 'snout' }); // mufle long et plat, en coin
    B.both((s) => B.cone(hd(0.074 * s, 0.054, -0.04), hd(0.05 * s, 0.026, 0.12), 0.031, 0.017, { k: 0.02, tag: 'brow' })); // arcades osseuses lourdes, froncées vers le mufle
    B.both((s) => B.ball(hd(0.022 * s, 0, 0.258), [0.013, 0.011, 0.016], { k: 0.012, tag: 'nostril' })); // naseaux
    B.cone(hd(0, -0.066, -0.03), hd(0, -0.112, 0.192), 0.054, 0.028, { s: [1.25, 0.55, 1], k: 0.02, tag: 'jaw' }); // mâchoire inférieure, entrouverte
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.ball([0.136 * s, 0.384, FZ - 0.01], [0.074, 0.098, 0.105], { k: 0.06, bone: 'Spine', tag: 'body' }); // épaule : tient au tronc
      B.cone([0.155 * s, 0.35, FZ], [(LX + 0.005) * s, 0.228, FZ - 0.085], 0.086, 0.065, { s: [0.82, 1, 1], k: 0.05 }); // bras musclé, coude vers l'arrière
      B.cone([(LX + 0.005) * s, 0.228, FZ - 0.085], [LX * s, WR[1], WR[2]], 0.065, 0.044, { k: 0.03 }); // avant-bras fuselé
      B.set({ bone: 'Knee' + f });
      B.cone([LX * s, WR[1], WR[2]], [LX * s, 0.055, FZ + 0.012], 0.043, 0.042, { k: 0.025 }); // poignet relevé, plus fin que l'avant-bras
      B.ball([LX * s, 0.036, FZ], [0.064, 0.034, 0.064], { k: 0.02, tag: 'paw' }); // main large et courte : repliée au poignet, elle ne plonge pas dans le sol
      for (const [a, l] of TOES) B.cone(toeAt(LX, FZ, s, a, 0.03, 0.024), toeAt(LX, FZ, s, a, 0.03 + l, 0.018), 0.022, 0.016, { k: 0.01, tag: 'toe' }); // doigts forts, en éventail
      B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
      B.cone([0.125 * s, 0.385, HZ], [HX * s, 0.252, HZ + 0.105], 0.118, 0.08, { s: [0.72, 1, 1], k: 0.06 }); // cuisse, genou vers l'avant
      B.cone([HX * s, 0.252, HZ + 0.105], [HX * s, HK[1], HK[2]], 0.074, 0.047, { k: 0.035 }); // jambe fuselée
      B.set({ bone: 'Knee' + h });
      B.cone([HX * s, HK[1], HK[2]], [HX * s, 0.055, HZ], 0.045, 0.043, { k: 0.025 }); // cheville relevée
      B.ball([HX * s, 0.036, HZ + 0.005], [0.066, 0.034, 0.068], { k: 0.02, tag: 'paw' });
      for (const [a, l] of TOES) B.cone(toeAt(HX, HZ + 0.005, s, a, 0.032, 0.024), toeAt(HX, HZ + 0.005, s, a, 0.034 + l, 0.018), 0.023, 0.016, { k: 0.01, tag: 'toe' });
    });
    B.set({ part: 'tail', bone: 'Spine', tag: 'tail' });
    const T = TAIL.map(([y, z]) => [0, y, z]), R = TAIL.map((t) => t[2]);
    B.chain(T.slice(0, TP + 1), R.slice(0, TP + 1), { k: 0.05, s: [0.9, 1, 1] }); // moitié avant de la queue : tient au tronc
    B.chain(T.slice(TP), R.slice(TP), { k: 0.03, s: [0.9, 1, 1], bone: 'Tail' }); // moitié arrière, relevée : os Tail
  },

  parts(X) {
    const horn = (o) => ({ mat: 'horn_bone', ...o });
    SPN.length = 0;
    for (let z = 0.662, k = 0; z > -1.31; z -= 0.082, k++) { // crête d'épines, de la nuque au milieu de la queue, une grande, une petite
      const p = skin([0, 1, z], [0, -1, 0], 0.012), h = crestH(z) * (k % 2 ? 0.66 : 1); SPN.push([z, p[1], h]);
      X.tube([p, [0, p[1] + h + 0.012, z - h * 0.5]], [[0.016, 0.03 + h * 0.12], 0], horn({ seg: 4, side: [1, 0, 0], bone: boneAt(p), tag: 'spine' }));
    }
    for (let i = -3; i <= 3; i++) { // couronne : sept pointes osseuses en arc à l'arrière du crâne, une haute, une courte ; celles du milieu dressées, celles des côtés couchées vers l'arrière (les deux plus basses sortent des joues)
      const n = Math.abs(i), a = i * 0.43, sa = Math.sin(a), ca = Math.cos(a), l = (n % 2 ? 0.135 : 0.2) - 0.012 * n, b = skin([0.4 * sa, OY + 0.4 * ca, OZ - 0.06 - 0.012 * n], [-sa, -ca, 0], 0.014), d = [sa * 0.78, ca * 0.72 + 0.1, -0.36 - 0.13 * n];
      X.tube([b, [b[0] + d[0] * l * 0.5, b[1] + d[1] * l * 0.5 + 0.008, b[2] + d[2] * l * 0.5], [b[0] + d[0] * l, b[1] + d[1] * l + 0.03, b[2] + d[2] * l]], [0.031, 0.02, 0], horn({ seg: 4, bone: 'Neck', tag: 'crown' }));
    }
    X.both((s) => {
      const e = skin([0.3 * s, EYE.y, EYE.z], [-s, 0, 0], 0.006); // posé à l'horizontale : son centre reste (EYE.y, EYE.z), celui de la peinture
      X.orb(e, [0.02, EYE.ry, EYE.rz], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_yellow' }); // gros œil saillant : il se voit aussi de dessus et de trois quarts arrière
      X.orb([e[0] + 0.0158 * s, e[1], e[2]], [0.0062, 0.025, 0.0072], { seg: 4, bone: 'Neck', tag: 'pupil', mat: 'eye_yellow' }); // pupille fendue, en relief
      for (const [leg, lx, z] of [[s > 0 ? 0 : 1, LX, FZ], [s > 0 ? 2 : 3, HX, HZ + 0.005]]) for (const [a, l] of TOES) {
        const r = (leg < 2 ? 0.03 : 0.034) + l;
        X.tube([toeAt(lx, z, s, a, r - 0.008, 0.021), toeAt(lx, z, s, a, r + 0.042, 0.003)], [0.017, 0], horn({ seg: 3, bone: 'Knee' + leg, tag: 'claw' })); // griffes fortes
      }
    });
  },

  detail: (x, y, z) => (z > 0.68 ? 5 : y < 0.07 ? 1.6 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) {
    if (c.part !== undefined) LAST = c.part; const crisp = LAST && LAST[0] === '#' ? LAST.slice(LAST.indexOf(':') + 1) : null, tag = crisp || c.tag;
    const ax = Math.abs(c.x), sx = c.x < 0 ? -1 : 1, { mix, sstep, hex } = K, mul = (a, f) => [a[0] * f, a[1] * f, a[2] * f], fr = (v) => v - Math.floor(v);
    const black = [0.07, 0.075, 0.07], ochre = hex(0xb98c40), pale = hex(0xdccb86), bone = hex(0xe0d4ae), boneD = hex(0x86745a);
    if (tag === 'eye') { const r = Math.hypot((c.y - EYE.y) / EYE.ry, (c.z - EYE.z) / EYE.rz); return r > 0.95 ? black : mix(hex(0xffe648), hex(0xe9a21e), sstep(0.5, 0.95, r)); } // iris jaune vif, liseré sombre
    if (tag === 'pupil') return [0.03, 0.03, 0.025];
    if (tag === 'claw') return mix(hex(0xb9aa86), hex(0x4a3d2f), sstep(0.005, 0.021, c.y)); // corne sombre au pied, pointe claire : elle se détache du sol
    const n = K.fbm(c.x * 8, c.y * 8, c.z * 8, 3), g = K.fbm(c.x * 70, c.y * 70, c.z * 70, 2);
    if (tag === 'spine') { let b = SPN[0]; for (const q of SPN) if (Math.abs(q[0] - c.z - 0.02) < Math.abs(b[0] - c.z - 0.02)) b = q; return mul(mix(boneD, bone, sstep(0.01, b[2] * 0.75, c.y - b[1])), 0.9 + 0.2 * g); } // pied sombre, pointe claire
    if (tag === 'crown') return mul(mix(boneD, bone, sstep(0.1, 0.19, Math.hypot(c.x, c.y - OY, c.z - OZ + 0.05))), 0.9 + 0.2 * g);
    const leg = tag === 'leg' || tag === 'paw' || tag === 'toe', head = tag === 'skull' || tag === 'cheek' || tag === 'snout' || tag === 'brow' || tag === 'jaw' || tag === 'nostril';
    if ((tag === 'snout' && c.ny < -0.4 && c.z > OZ + 0.02) || (tag === 'jaw' && c.ny > 0.4 && c.z > OZ)) return mix(mix(hex(0x7c2a2a), hex(0x34121a), n), [0.05, 0.02, 0.025], sstep(OZ + 0.2, OZ - 0.02, c.z) * 0.6); // dedans de la gueule, sombre vers le fond
    const up = sstep(-0.8, -0.4, c.ny + (n - 0.5) * 0.3); // 0 dessous, 1 flancs et dos
    const side = leg ? 0 : sstep(0.7, -0.3, c.ny), hi = leg ? sstep(0.19, 0.31, c.y) : 1; // 0 sur le dos, 1 au bas du flanc ; haut de patte
    let col = mix(hex(0x2c3d37), hex(0x587062), n); // vert-de-gris sombre
    col = mix(col, hex(0x7d8f77), sstep(0.56, 0.74, K.fbm(c.x * 5 + 9, c.y * 5, c.z * 5, 2)) * 0.4); // plaques plus claires, comme un lichen sur la pierre
    // Selles ocre bordées de noir, en chevron (le flanc en retard sur le dos), chacune de sa largeur, larges sur le dos, effilées et
    // brisées vers le ventre ; elles meurent sur l'épaule et la cuisse : pas d'anneaux sur les pattes.
    const wob = (K.fbm(c.x * 4 + 3, c.y * 4, c.z * 2.2, 2) - 0.5) * 0.55 + (K.fbm(c.x * 15, c.y * 15, c.z * 15 + 5, 2) - 0.5) * 0.16;
    const t = (c.z + 0.34 * ax + 0.07 * side) / 0.3 + 0.1 + wob, bi = Math.floor(t), d = Math.abs(t - bi - 0.5);
    const jb = 0.72 + 0.6 * K.hash3(bi, 7, 3), wo = 0.145 * jb * (1 - 0.7 * side), wb = wo + 0.065 + 0.04 * jb;
    let oc = sstep(wo, wo - 0.03, d) * (1 - side * sstep(0.44, 0.6, K.fbm(c.x * 19, c.y * 19, c.z * 19, 2))) * hi, bk = sstep(wb, wb - 0.03, d) * (0.35 + 0.65 * hi);
    const fl = K.spots(c.x * 27, c.y * 27, c.z * 27), fk = K.fbm(c.x * 6 + 9, c.y * 6, c.z * 6, 2); // semis entre les selles
    if (fl < 0.2 && fk > (leg ? 0.47 : 0.57)) oc = Math.max(oc, leg ? 0.85 : 0.7); // écailles ocre en petits groupes, plus denses sur les membres
    if (K.spots(c.x * 21 + 7, c.y * 21, c.z * 21) < 0.2 && fk < 0.44) bk = Math.max(bk, 0.75); // écailles noires
    if (leg) bk = Math.max(bk, (0.2 + 0.5 * sstep(0.4, 0.62, K.fbm(c.x * 13 + 4, c.y * 13, c.z * 13, 2))) * (1 - 0.45 * hi)); // membres marbrés de noir, plus sombres vers le bas
    if (head) { // tête sombre, marbrée de noir, lèvres et tempes semées d'ocre
      bk = 0.3 + 0.5 * sstep(0.42, 0.66, K.fbm(c.x * 15, c.y * 15, c.z * 15, 2)); oc = fl < 0.2 && c.ny < 0.8 && fk > 0.42 ? 0.8 : 0;
      const ey = EYE.y, ez = EYE.z, vy = -0.055, vz = -0.17, u = Math.max(0, Math.min(1, ((c.y - ey) * vy + (c.z - ez) * vz) / (vy * vy + vz * vz)));
      if (ax > 0.04) { const m = sstep(0.03, 0.014, Math.hypot(c.y - ey - vy * u, c.z - ez - vz * u)) * sstep(0.7, 0.35, c.ny) * sstep(-0.01, 0.03, (ez - c.z)); bk = Math.max(bk, m); oc *= 1 - m; } // trait noir de l'arrière de l'œil à l'angle de la mâchoire, sur le côté seulement
    }
    if (tag === 'paw' || tag === 'toe') { oc *= 0.3; bk = Math.max(bk, 0.5); } // mains sombres
    col = mix(mix(col, black, bk * 0.9), mix(ochre, hex(0x8a6427), sstep(0.35, 0.7, K.fbm(c.x * 23, c.y * 23, c.z * 23, 2))), oc * 0.95);
    col = mix(col, hex(0x1c2426), sstep(0.085, 0.02, ax) * sstep(0.55, 0.95, c.ny) * 0.6 * (1 - oc * 0.6)); // raie sombre au pied de la crête
    let under = 1 - up; // dessous jaune pâle, plaques en travers
    if (leg) under = Math.max(under * 0.8, sstep(0.2, -0.5, sx * c.nx) * 0.35); // dedans des pattes plus clair
    if (tag === 'throat') under = Math.max(under, sstep(OY - 0.1, OY - 0.135, c.y + (n - 0.5) * 0.02)); // gorge claire
    if (tag === 'jaw') under = Math.max(under, 0.85);
    col = mix(col, mul(pale, 0.84 + 0.2 * sstep(0, 0.35, fr(c.z * 20))), under);
    if (tag === 'throat') col = mix(col, ochre, sstep(0.3, 0.1, K.spots(c.x * 40, c.y * 40, c.z * 40)) * 0.5 * under); // gorge piquetée d'ocre
    if (tag === 'jaw' || tag === 'snout') col = mix(col, black, sstep(0.3, 0.42, Math.abs(fr(c.z * 24) - 0.5)) * sstep(0.022, 0.008, Math.abs(c.y - (OY - 0.045 - (c.z - OZ) * 0.2))) * 0.8); // barres noires des lèvres
    if (head && ax > 0.04) col = mix(col, black, sstep(0.056, 0.042, Math.hypot(c.y - EYE.y, c.z - EYE.z)) * sstep(0.85, 0.5, c.ny) * 0.9); // mince tour de l'œil noir
    if (tag === 'nostril' && c.nz > 0.2 && c.ny > -0.2) col = mix(col, black, 0.85);
    if (tag === 'tail') col = mix(col, black, sstep(-1.78, -1.9, c.z) * 0.8); // bout de queue noir
    const sc = K.spots(c.x * 30, c.y * 30, c.z * 30); // écailles
    if (c.ny > 0.45 && !leg && c.part !== 'head') { // plaques claires du dos
      const pl = sstep(0.35, 0.48, Math.abs(((c.z * 9) % 1 + 1) % 1 - 0.5)) * sstep(0.45, 0.8, c.ny);
      col = mix(col, hex(0xd6c48a), pl * 0.55);
    }
    return mul(col, (0.9 + 0.2 * g) * (1 - 0.26 * sstep(0.5, 0.72, sc) * (1 - under * 0.6)));
  }
};
