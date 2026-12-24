// scripts/beings/species/tarpan.mjs — Tarpan, petit cheval sauvage de la lande, adulte, à sa vraie taille : 1,30 m au garrot, 2,0 m du
// nez à la croupe, nuque à 1,5 m, bouche à 1,1 m. Primitif et trapu : tête lourde au chanfrein droit, encolure courte et épaisse portée
// bas, ventre rond, membres courts et forts, queue fournie. Robe gris souris : raie de mulet noire du garrot à la queue, bas des membres
// noirs défaits en 3 zébrures au-dessus du genou et du jarret, chanfrein charbonné, museau farineux. Crinière DRESSÉE en brosse et queue : pièces
// nettes (mane_hair). Sabots et bout du nez restent dans la matière du corps (3 appels de dessin : fur, mane_hair, eye_amber).
// Os : épaule et hanche pivotent à la pointe de l'épaule et à la tête du fémur, Knee au genou (0,40 m) et au jarret (0,50 m) ; la
// crinière suit Neck et se fond vers Spine au garrot, la queue pend de Tail et reste d'aplomb par Spine.
import { quadBones } from '../build.mjs';

const FZ = 0.5, HZ = -0.5, FX = 0.15, HX = 0.155, KF = 0.4, KH = 0.5; // pieds avant / arrière (z), écart des pieds (x), hauteur du genou et du jarret
// Repère de la tête : origine au sommet de la nuque, t le long du chanfrein vers le nez, d en profondeur vers la ganache.
const HO = [1.52, 0.79], HA = 0.78, SN = Math.sin(HA), CS = Math.cos(HA);
const hd = (t, d, x = 0) => [x, HO[0] - SN * t - CS * d, HO[1] + CS * t - SN * d];
let EARY = 1.64; // sommet de l'oreille (peinture de la pointe)
const EYE = [0.2, 0.06], FACE = new Set(['skull', 'face', 'muzzle', 'jaw', 'chin', 'cheek', 'brow', 'nose']); // œil (t, d), étiquettes de la tête
let BODY = null; // chair, pour poser les pièces sur la peau

function hoof(X, x, z, bone) { // sabot rond et sombre : semelle à plat, paroi inclinée en pince, talons bas
  const n = 8, pos = [], tri = [];
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; pos.push(x + Math.sin(a) * 0.066, 0, z + 0.004 + Math.cos(a) * 0.073); }
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; pos.push(x + Math.sin(a) * 0.05, 0.072 + 0.022 * Math.cos(a), z - 0.012 + Math.cos(a) * 0.054); }
  pos.push(x, 0, z + 0.004, x, 0.072, z - 0.012);
  for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; tri.push(k, k1, n + k1, k, n + k1, n + k, 2 * n, k1, k, 2 * n + 1, n + k, n + k1); }
  X.add(pos, tri, { bone, tag: 'hoof' });
}

export default {
  key: 'beast_tarpan', kind: 'tarpan', h: 0.0082, tris: 2760, tex: 512, mat: 'fur', sigma: 0.05,
  body: { k: 0.08, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 0.99, 0], neck: [0, 1.07, 0.5], tail: [0, 1.19, -0.72], front: { hip: [0.16, 0.92, 0.51], knee: [FX, KF, FZ] }, hind: { hip: [0.15, 1.02, -0.44], knee: [HX, KH, -0.6] } }),

  flesh(B) {
    BODY = B;
    // tronc : cage ronde, ventre de foin, rein court, croupe ronde un peu avalée, garrot peu sorti
    B.ball([0, 0.945, 0.19], [0.245, 0.3, 0.41]); // cage thoracique, profonde
    B.cone([0, 0.93, 0.04], [0, 1.02, -0.36], 0.285, 0.245, { s: [0.9, 1, 1] }); // rein
    B.ball([0, 0.885, -0.05], [0.255, 0.262, 0.34]); // ventre rond
    B.ball([0, 1.03, -0.5], [0.228, 0.245, 0.29]); // croupe
    B.ball([0, 1.185, 0.27], [0.08, 0.1, 0.2], { k: 0.12 }); // garrot
    B.ball([0, 0.93, 0.5], [0.17, 0.19, 0.12], { k: 0.08 }); // poitrail
    // encolure courte et épaisse, portée bas : large à la base, gorge pleine
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.cone([0, 1.1, 0.47], [0, 1.27, 0.59], 0.215, 0.18, { k: 0.1, s: [0.66, 1, 1] });
    B.chain([[0, 1.27, 0.59], [0, 1.355, 0.67], [0, 1.42, 0.735]], [0.18, 0.15, 0.112], { k: 0.05, s: [0.65, 1, 1] });
    B.cone([0, 1.42, 0.735], hd(0.076, 0.119), 0.112, 0.09, { k: 0.04, s: [0.72, 1, 1] }); // nuque
    // tête lourde en coin : front plat, chanfrein droit, bout du nez carré, ganache ronde et profonde, auge, arcades
    B.cone(hd(0.038, 0.095), hd(0.172, 0.097), 0.087, 0.095, { k: 0.04, s: [1.12, 1, 1], tag: 'skull' });
    B.cone(hd(0.15, 0.093), hd(0.455, 0.066), 0.092, 0.064, { k: 0.04, s: [1.05, 1, 1], tag: 'face' });
    B.ball(hd(0.513, 0.076), [0.066, 0.074, 0.068], { k: 0.035, tag: 'muzzle' });
    B.cone(hd(0.195, 0.216), hd(0.455, 0.132), 0.07, 0.045, { k: 0.03, s: [0.62, 1, 1], tag: 'jaw' });
    B.ball(hd(0.513, 0.138), [0.046, 0.037, 0.046], { k: 0.03, tag: 'chin' });
    B.both((s) => {
      B.ball(hd(0.195, 0.184, 0.049 * s), [0.052, 0.114, 0.122], { k: 0.03, tag: 'cheek' }); // ganache
      B.ball(hd(0.2, 0.054, 0.076 * s), [0.037, 0.037, 0.048], { k: 0.03, tag: 'brow' }); // arcade
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      // antérieur : épaule plate sur la cage, bras, avant-bras court et musclé, genou large, canon court, boulet, paturon
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.14 * s, 1.12, 0.3], [0.16 * s, 0.92, 0.52], 0.135, 0.095, { s: [0.45, 1, 1], k: 0.09, tag: 'coat' }); // épaule
      B.cone([0.16 * s, 0.91, 0.515], [0.165 * s, 0.76, 0.42], 0.095, 0.095, { s: [0.6, 1, 1], k: 0.08, tag: 'coat' }); // bras, coude
      B.cone([0.165 * s, 0.775, 0.465], [FX * s, KF + 0.02, FZ], 0.106, 0.06, { k: 0.05, s: [0.78, 1, 1] }); // avant-bras
      B.set({ bone: 'Knee' + f, tag: 'shank' });
      B.ball([FX * s, KF, FZ + 0.008], [0.056, 0.07, 0.062], { k: 0.025 }); // genou
      B.cone([FX * s, KF, FZ], [FX * s, 0.165, FZ - 0.006], 0.044, 0.041, { k: 0.02, s: [0.85, 1, 1.1] }); // canon
      B.ball([FX * s, 0.145, FZ - 0.01], [0.052, 0.055, 0.06], { k: 0.025 }); // boulet
      B.cone([FX * s, 0.135, FZ - 0.004], [FX * s, 0.06, FZ + 0.018], 0.047, 0.056, { k: 0.02 }); // paturon
      // postérieur : cuisse et fesse rondes, jambe, jarret, canon
      B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
      B.cone([0.135 * s, 1.07, -0.42], [0.18 * s, 0.81, -0.35], 0.205, 0.13, { s: [0.55, 1, 1], k: 0.09, tag: 'coat' }); // cuisse
      B.cone([0.115 * s, 1.05, -0.615], [0.155 * s, 0.73, -0.55], 0.15, 0.09, { s: [0.6, 1, 1], k: 0.08, tag: 'coat' }); // fesse
      B.cone([0.17 * s, 0.79, -0.39], [HX * s, KH + 0.01, -0.59], 0.115, 0.062, { k: 0.05, s: [0.7, 1, 1] }); // jambe
      B.set({ bone: 'Knee' + h, tag: 'shank' });
      B.ball([HX * s, KH, -0.6], [0.054, 0.074, 0.066], { k: 0.025 }); // jarret
      B.ball([HX * s, KH + 0.03, -0.645], [0.028, 0.048, 0.034], { k: 0.04 }); // pointe du jarret
      B.cone([HX * s, KH - 0.015, -0.6], [HX * s, 0.175, -0.566], 0.046, 0.043, { k: 0.02, s: [0.85, 1, 1.1] }); // canon
      B.ball([HX * s, 0.15, -0.566], [0.052, 0.055, 0.06], { k: 0.025 }); // boulet
      B.cone([HX * s, 0.14, -0.56], [HX * s, 0.06, -0.515], 0.047, 0.056, { k: 0.02 }); // paturon
    });
    B.set({ part: 'body', bone: 'Tail', tag: 'dock' });
    B.cone([0, 1.19, -0.72], [0, 1.11, -0.81], 0.05, 0.036, { k: 0.05 }); // tronçon de la queue
  },

  parts(X) {
    const B = BODY, snap = (p) => { const g = [0, 0, 0]; for (let i = 0; i < 6; i++) { const d = B.dist(p[0], p[1], p[2]); B.grad(p[0], p[1], p[2], 2e-3, g); p = [p[0] - g[0] * d, p[1] - g[1] * d, p[2] - g[2] * d]; } return p; }; // point ramené sur la peau
    X.both((s) => {
      hoof(X, FX * s, FZ + 0.02, 'Knee' + (s > 0 ? 0 : 1));
      hoof(X, HX * s, HZ - 0.008, 'Knee' + (s > 0 ? 2 : 3));
      // oreille courte en feuille, dressée, ouverte vers l'avant et le dehors
      const e = hd(0.013, 0.052, 0.054 * s);
      EARY = e[1] + 0.182;
      X.tube([e, [e[0] + 0.012 * s, e[1] + 0.068, e[2] + 0.004], [e[0] + 0.023 * s, e[1] + 0.13, e[2] + 0.011], [e[0] + 0.026 * s, e[1] + 0.182, e[2] + 0.024]], [[0.023, 0.016], [0.033, 0.013], [0.024, 0.009], 0], { seg: 5, side: [0.75 * s, 0, 0.66], bone: 'Neck', tag: 'ear' });
      const y = snap(hd(EYE[0], EYE[1], 0.12 * s));
      X.orb([y[0] - 0.004 * s, y[1], y[2]], [0.013, 0.019, 0.02], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
    });
    X.orb(hd(0.553, 0.067), [0.054, 0.05, 0.043], { seg: 6, bone: 'Neck', tag: 'nose' }); // bout du nez, naseaux peints
    // crinière en brosse : lame de crins courts dressée sur la crête de l'encolure, de la nuque (entre les oreilles) au garrot, sommet en dents
    const G = [[1.52, 0.765], [1.51, 0.67], [1.4, 0.48], [1.32, 0.36], [1.3, 0.24]], N = 12, W = 0.043, pos = [], tri = [];
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1) * (G.length - 1), j = Math.min(G.length - 2, Math.floor(u)), f = u - j, c = snap([0, G[j][0] + (G[j + 1][0] - G[j][0]) * f, G[j][1] + (G[j + 1][1] - G[j][1]) * f]);
      const g = B.grad(0, c[1], c[2], 2e-3), hgt = 0.152 * Math.min(1, 0.5 + i * 0.4, 0.2 + (N - 1 - i) * 0.3) * (i % 2 ? 1.08 : 0.93), at = (x, a) => pos.push(x, c[1] + g[1] * a, c[2] + g[2] * a);
      at(-W, -0.03); at(-W * 0.82, hgt * 0.78); at(0, hgt); at(W * 0.82, hgt * 0.78); at(W, -0.03); at(0, -0.045);
    }
    for (let i = 0; i + 1 < N; i++) for (let k = 0; k < 6; k++) { const a = i * 6 + k, a1 = i * 6 + (k + 1) % 6; tri.push(a, a1, a1 + 6, a, a1 + 6, a + 6); }
    for (let k = 1; k < 5; k++) tri.push(0, k + 1, k, (N - 1) * 6, (N - 1) * 6 + k, (N - 1) * 6 + k + 1);
    X.add(pos, tri, { bone: 'Neck', bone2: 'Spine', along: [[0, 1.43, 0.5], [0, 1.29, 0.2]], tag: 'mane', mat: 'mane_hair' });
    // queue fournie : crins portés un peu décollés des fesses, jusqu'aux boulets ; le bout reste d'aplomb sous le dos quand le tronçon bouge
    X.tube([[0, 1.18, -0.74], [0, 1.12, -0.838], [0, 0.95, -0.868], [0, 0.7, -0.864], [0, 0.45, -0.845], [0, 0.24, -0.82]], [[0.048, 0.044], [0.08, 0.068], [0.1, 0.088], [0.098, 0.088], [0.074, 0.066], 0], { seg: 6, side: [1, 0, 0], bone: 'Tail', bone2: 'Spine', tag: 'tailhair', mat: 'mane_hair' });
  },

  detail: (x, y, z) => (z > 0.66 && y > 1.0 ? 3 : y < 0.2 ? 2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) { // robe gris souris : dos plus sombre, ventre clair, raie de mulet, bas des membres noirs, zébrures, nez farineux
    const g = c.tag, x = Math.abs(c.x), { mix, sstep, hex } = K, n = K.fbm(c.x * 16, c.y * 16, c.z * 9, 3), k = 0.86 + 0.28 * n;
    const mul = (a, f) => [a[0] * f, a[1] * f, a[2] * f], black = hex(0x2c2826);
    if (g === 'hoof') return mul(hex(0x3e3732), 0.8 + 0.3 * K.noise(c.x * 30, c.y * 120, c.z * 30) - (c.y < 0.012 ? 0.2 : 0));
    if (g === 'mane') { const st = K.fbm((c.y * 0.6 + c.z * 0.8) * 120, c.x * 12, 0, 2); return mul(mix(black, hex(0x574d44), st * 0.7), 0.8 + 0.35 * st); } // crins striés dans le sens du poil
    if (g === 'tailhair') { const st = K.fbm(c.x * 90, c.y * 7, c.z * 90, 2); return mul(mix(black, hex(0x574d44), st * 0.7), 0.8 + 0.35 * st); }
    const dy = c.y - HO[0], dz = c.z - HO[1], t = -SN * dy + CS * dz, d = -CS * dy - SN * dz;
    if (g === 'eye') { const r = Math.hypot(t - EYE[0], (d - EYE[1]) * 1.25); return r < 0.008 ? [0.04, 0.03, 0.03] : r < 0.014 ? hex(0x4a2e18) : [0.07, 0.055, 0.05]; }
    let col = mix(hex(0x878277), hex(0x625e58), sstep(0.95, 1.22, c.y)); // flancs gris souris, dos plus sombre
    const leg = c.part === 'legF' || c.part === 'legH';
    col = mix(col, hex(0xaca596), sstep(0.84, 0.7, c.y) * (leg ? 0.3 : x < 0.22 ? 0.75 : 0.3)); // ventre clair
    if (g === 'neck') col = mix(col, hex(0x625e58), 0.3 * sstep(1.15, 1.35, c.y)); // encolure un peu plus sombre vers la tête
    if (g === 'ear') { const tip = sstep(EARY - 0.05, EARY - 0.012, c.y); return mul(c.nz > 0.35 ? mix(hex(0x8c8578), black, 0.2 + 0.7 * tip) : mix(mix(col, hex(0x878277), 0.55), black, tip * 0.92), k); } // dedans clair, pointe noire
    if (leg) { // noir jusqu'au-dessus du genou et du jarret, qui se défait en 3 zébrures de plus en plus fines sur un fond qui s'éclaircit
      const F = c.part === 'legF', u = F ? c.y - KF - 0.03 : (c.y - KH - 0.04) * 0.814 + (c.z + 0.6) * 0.581; // hauteur au-dessus du noir, le long du membre (la jambe est oblique)
      const per = F ? 0.068 : 0.062, v = (u + 0.016 * (K.noise(c.x * 26, c.y * 9, c.z * 26) - 0.5)) / per - 0.75, r = Math.round(v);
      let m = Math.max(sstep(0.015, -0.01, u), 0.62 * sstep(0.2, 0, u)); // noir plein, puis fond charbonné qui s'efface en 20 cm
      if (r >= 0 && r <= 2) m = Math.max(m, sstep(0.34 - 0.05 * r, 0.2 - 0.04 * r, Math.abs(v - r)) * (1 - 0.13 * r) * (F ? 1 : sstep(-0.3, -0.36, c.z) * sstep(0.78, 0.72, c.y))); // à l'arrière : sur la jambe, pas sur le grasset ni la fesse
      col = mix(col, black, m * 0.96);
    }
    if (!FACE.has(g)) col = mix(col, black, sstep(0.052, 0.03, x) * sstep(0.15, 0.5, c.ny) * sstep(0.95, 1.1, c.y) * 0.94); // raie de mulet, du garrot à la queue (et sous la crinière)
    if (g === 'dock') col = mix(col, black, 0.9);
    if (FACE.has(g)) {
      col = mix(hex(0x7d786e), hex(0x5d5851), 0.75 * sstep(0.0, 0.1, t) * sstep(0.27, 0.12, d)); // joues gris souris, front et chanfrein charbonnés
      col = mix(col, hex(0xa8a091), 0.9 * sstep(0.36, 0.5, t)); // museau farineux, en dégradé
      col = mix(col, hex(0x544c46), sstep(0.548, 0.596, t) * 0.85); // peau sombre du bout du nez et des lèvres
      if (Math.hypot(t - 0.566, d - 0.058, (x - 0.032) * 1.2) < 0.019) return [0.09, 0.065, 0.065]; // naseau
      if (Math.abs(d - 0.124) < 0.005 && t > 0.43) return mul(hex(0x3a2c28), 0.8); // bouche
      const r = Math.hypot(t - EYE[0], d - EYE[1]); if (r < 0.032 && x > 0.06) col = mix(col, hex(0x2e2623), sstep(0.032, 0.018, r) * 0.85); // tour de l'œil
    }
    if (!FACE.has(g) && !leg && c.ny > 0.35 && c.y > 0.95) { // dos lisible : raie sombre bordee de clair
      const ax_ = Math.abs(c.x), lite = sstep(0.03, 0.045, ax_) * sstep(0.11, 0.075, ax_) * sstep(0.35, 0.7, c.ny);
      col = mix(col, hex(0xcfc6b2), lite * 0.85);
      col = mix(col, hex(0xbdb4a2), sstep(0.11, 0.16, ax_) * sstep(0.3, 0.22, ax_) * sstep(0.35, 0.7, c.ny) * 0.0);
    }
    return mul(col, k);
  }
};
