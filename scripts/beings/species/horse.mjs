// scripts/beings/species/horse.mjs — Cheval de trait léger (cob) adulte, nu (harnais, selle et cavalier sont dessinés à part par le jeu),
// à sa vraie taille : 1,60 m au garrot, 2,35 m du nez à la queue, nuque à 2,0 m, bouche à 1,5 m. Encolure rouée et musclée, tête longue
// au chanfrein droit, croupe ronde et puissante, membres forts (genoux, jarrets, boulets marqués), sabots ronds, fanons légers.
// Robe baie : corps brun, crins, queue et bas des membres noirs, liste blanche. Crinière, toupet et queue : pièces nettes (mane_hair).
import { quadBones } from '../build.mjs';

const FZ = 0.58, HZ = -0.58, FX = 0.165, HX = 0.175; // pieds avant / arrière (z), écart des pieds (x)
// Repère de la tête : origine au sommet de la nuque, t le long du chanfrein vers le nez, d en profondeur vers la ganache.
const HO = [2.03, 0.945], HA = 0.87, SN = Math.sin(HA), CS = Math.cos(HA);
const hd = (t, d, x = 0) => [x, HO[0] - SN * t - CS * d, HO[1] + CS * t - SN * d];
const EYE = [0.2, 0.058], MANE = []; // œil (t, d), stations de la crinière (peinture)
let BODY = null, EYEX = 0.1; // chair, pour poser les pièces sur la peau

function hoof(X, x, z, bone) { // sabot rond : semelle à plat, paroi inclinée en pince, talons bas
  const n = 8, pos = [], tri = [];
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; pos.push(x + Math.sin(a) * 0.068, 0, z + 0.004 + Math.cos(a) * 0.076); }
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; pos.push(x + Math.sin(a) * 0.05, 0.078 + 0.024 * Math.cos(a), z - 0.014 + Math.cos(a) * 0.054); }
  pos.push(x, 0, z + 0.004, x, 0.08, z - 0.014);
  for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; tri.push(k, k1, n + k1, k, n + k1, n + k, 2 * n, k1, k, 2 * n + 1, n + k, n + k1); }
  X.add(pos, tri, { bone, tag: 'hoof', mat: 'hoof_dark' });
}

export default {
  key: 'beast_horse', kind: 'horse', h: 0.0094, tris: 3300, tex: 512, mat: 'fur', sigma: 0.05,
  body: { k: 0.08, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 1.22, 0], neck: [0, 1.33, 0.6], tail: [0, 1.46, -0.8], front: { hip: [0.17, 1.15, 0.6], knee: [FX, 0.5, FZ] }, hind: { hip: [0.16, 1.25, -0.52], knee: [HX, 0.62, -0.7] } }),

  flesh(B) {
    BODY = B;
    // tronc : cage profonde, ventre rond, rein court, croupe ronde, garrot
    B.ball([0, 1.18, 0.2], [0.29, 0.335, 0.46]); // cage thoracique
    B.cone([0, 1.19, 0.05], [0, 1.27, -0.42], 0.32, 0.28, { s: [0.92, 1, 1] }); // ventre, rein
    B.ball([0, 1.3, -0.55], [0.265, 0.28, 0.32]); // croupe
    B.ball([0, 1.49, 0.36], [0.085, 0.11, 0.22], { k: 0.12 }); // garrot
    B.ball([0, 1.14, 0.56], [0.17, 0.2, 0.13], { k: 0.08 }); // poitrail
    // encolure rouée : large à la base, fine à la gorge, crête bombée
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.cone([0, 1.4, 0.545], [0, 1.6, 0.625], 0.22, 0.162, { k: 0.1, s: [0.6, 1, 1] });
    B.chain([[0, 1.6, 0.625], [0, 1.775, 0.715], [0, 1.915, 0.835]], [0.162, 0.113, 0.08], { k: 0.05, s: [0.52, 1, 1] });
    B.cone([0, 1.915, 0.835], hd(0.07, 0.11), 0.08, 0.075, { k: 0.04, s: [0.7, 1, 1] }); // nuque
    // tête en coin : front plat, chanfrein droit, bout du nez carré, ganache ronde et profonde, auge, arcades
    B.cone(hd(0.035, 0.088), hd(0.17, 0.09), 0.08, 0.088, { k: 0.04, s: [1.12, 1, 1], tag: 'skull' });
    B.cone(hd(0.15, 0.085), hd(0.47, 0.052), 0.083, 0.05, { k: 0.04, s: [1.05, 1, 1], tag: 'face' });
    B.ball(hd(0.535, 0.066), [0.058, 0.066, 0.062], { k: 0.035, tag: 'muzzle' });
    B.cone(hd(0.2, 0.21), hd(0.47, 0.115), 0.06, 0.034, { k: 0.03, s: [0.62, 1, 1], tag: 'jaw' });
    B.ball(hd(0.535, 0.124), [0.04, 0.032, 0.04], { k: 0.03, tag: 'chin' });
    B.both((s) => {
      B.ball(hd(0.195, 0.175, 0.045 * s), [0.046, 0.105, 0.115], { k: 0.03, tag: 'cheek' }); // ganache
      B.ball(hd(0.2, 0.05, 0.07 * s), [0.034, 0.034, 0.044], { k: 0.03, tag: 'brow' }); // arcade
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      // antérieur : épaule plate sur la cage, bras, avant-bras musclé, genou, canon, boulet, paturon
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.15 * s, 1.4, 0.36], [0.17 * s, 1.15, 0.6], 0.15, 0.1, { s: [0.45, 1, 1], k: 0.09, tag: 'coat' }); // épaule
      B.cone([0.17 * s, 1.13, 0.595], [0.175 * s, 0.95, 0.48], 0.1, 0.1, { s: [0.6, 1, 1], k: 0.08, tag: 'coat' }); // bras, coude
      B.cone([0.175 * s, 0.97, 0.54], [FX * s, 0.52, FZ], 0.108, 0.055, { k: 0.05, s: [0.78, 1, 1] }); // avant-bras
      B.set({ bone: 'Knee' + f, tag: 'shank' });
      B.ball([FX * s, 0.5, FZ + 0.01], [0.055, 0.075, 0.062], { k: 0.025 }); // genou
      B.cone([FX * s, 0.5, FZ], [FX * s, 0.2, FZ - 0.008], 0.046, 0.043, { k: 0.02, s: [0.85, 1, 1.1] }); // canon
      B.ball([FX * s, 0.175, FZ - 0.012], [0.05, 0.056, 0.06], { k: 0.025 }); // boulet
      B.ball([FX * s, 0.14, FZ - 0.062], [0.032, 0.05, 0.034], { k: 0.03, tag: 'feather' }); // fanon
      B.cone([FX * s, 0.165, FZ - 0.005], [FX * s, 0.07, FZ + 0.022], 0.046, 0.058, { k: 0.02, tag: 'feather' }); // paturon, poils sur la couronne
      // postérieur : cuisse et fesse larges, jambe, jarret, canon
      B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
      B.cone([0.15 * s, 1.33, -0.48], [0.2 * s, 1.0, -0.4], 0.235, 0.15, { s: [0.55, 1, 1], k: 0.09, tag: 'coat' }); // cuisse
      B.cone([0.13 * s, 1.3, -0.7], [0.175 * s, 0.9, -0.63], 0.17, 0.1, { s: [0.6, 1, 1], k: 0.08, tag: 'coat' }); // fesse
      B.cone([0.19 * s, 0.98, -0.45], [HX * s, 0.63, -0.69], 0.125, 0.06, { k: 0.05, s: [0.7, 1, 1] }); // jambe
      B.set({ bone: 'Knee' + h, tag: 'shank' });
      B.ball([HX * s, 0.62, -0.7], [0.052, 0.08, 0.068], { k: 0.025 }); // jarret
      B.ball([HX * s, 0.655, -0.75], [0.03, 0.055, 0.036], { k: 0.04 }); // pointe du jarret
      B.cone([HX * s, 0.6, -0.7], [HX * s, 0.215, -0.662], 0.05, 0.045, { k: 0.02, s: [0.85, 1, 1.1] }); // canon
      B.ball([HX * s, 0.185, -0.662], [0.05, 0.056, 0.06], { k: 0.025 }); // boulet
      B.ball([HX * s, 0.15, -0.712], [0.032, 0.05, 0.034], { k: 0.03, tag: 'feather' }); // fanon
      B.cone([HX * s, 0.175, -0.655], [HX * s, 0.07, -0.6], 0.046, 0.058, { k: 0.02, tag: 'feather' }); // paturon
    });
    B.set({ part: 'body', bone: 'Tail', tag: 'dock' });
    B.cone([0, 1.46, -0.8], [0, 1.36, -0.93], 0.055, 0.04, { k: 0.05 }); // tronçon de la queue
  },

  parts(X) {
    const B = BODY, snap = (p) => { const g = [0, 0, 0]; for (let i = 0; i < 6; i++) { const d = B.dist(p[0], p[1], p[2]); B.grad(p[0], p[1], p[2], 2e-3, g); p = [p[0] - g[0] * d, p[1] - g[1] * d, p[2] - g[2] * d]; } return p; }; // point ramené sur la peau
    const halfW = (y, z) => { for (let x = 0.4; x > 0; x -= 0.004) if (B.dist(x, y, z) <= 0) return x; return 0; }; // demi-largeur de la chair à (y, z)
    X.both((s) => {
      hoof(X, FX * s, FZ + 0.022, 'Knee' + (s > 0 ? 0 : 1));
      hoof(X, HX * s, HZ - 0.012, 'Knee' + (s > 0 ? 2 : 3));
      // oreille en feuille, dressée, ouverte vers l'avant et le dehors
      const e = hd(0.012, 0.05, 0.05 * s);
      X.tube([e, [e[0] + 0.012 * s, e[1] + 0.07, e[2] + 0.004], [e[0] + 0.022 * s, e[1] + 0.135, e[2] + 0.012], [e[0] + 0.024 * s, e[1] + 0.19, e[2] + 0.026]], [[0.022, 0.016], [0.031, 0.013], [0.023, 0.009], 0], { seg: 5, side: [0.75 * s, 0, 0.66], bone: 'Neck', tag: 'ear' });
      const y = snap(hd(EYE[0], EYE[1], 0.11 * s)); EYEX = Math.abs(y[0]);
      X.orb([y[0] - 0.007 * s, y[1], y[2]], [0.013, 0.019, 0.02], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
    });
    X.orb(hd(0.572, 0.058), [0.05, 0.046, 0.04], { seg: 6, bone: 'Neck', tag: 'nose', mat: 'nose_dark' }); // bout du nez, naseaux peints
    // toupet : mèche sur le front, entre les oreilles
    X.tube([hd(-0.03, 0.02), hd(0.04, -0.014), hd(0.13, -0.012), hd(0.215, 0.0)], [[0.03, 0.016], [0.04, 0.018], [0.03, 0.014], 0], { seg: 4, side: [1, 0, 0], bone: 'Neck', tag: 'forelock', mat: 'mane_hair' });
    // crinière : nappe de crins posée sur la crête de l'encolure, qui retombe des deux côtés en mèches inégales
    const G = [[2.0, 0.845], [1.95, 0.77], [1.824, 0.611], [1.67, 0.476], [1.615, 0.4]], N = 10, pos = [], tri = [];
    MANE.length = 0;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1) * (G.length - 1), j = Math.min(G.length - 2, Math.floor(u)), f = u - j, c = snap([0, G[j][0] + (G[j + 1][0] - G[j][0]) * f, G[j][1] + (G[j + 1][1] - G[j][1]) * f]);
      const g = B.grad(0, c[1], c[2], 2e-3), hang = (0.2 + 0.09 * Math.sin(Math.PI * i / (N - 1))) * (i % 2 ? 1.18 : 0.85) * (i > N - 4 ? 0.45 : 1), row = (dy, off, dz) => { const y = c[1] - dy, z = c[2] + dz; return [halfW(y, z) + off, y, z]; };
      const m = row(0.065, 0.02, 0), b = row(hang, 0.014, -0.012);
      MANE.push([c[1], c[2], hang]);
      pos.push(-b[0], b[1], b[2], -m[0], m[1], m[2], 0, c[1] + g[1] * 0.024, c[2] + g[2] * 0.024, m[0], m[1], m[2], b[0], b[1], b[2], 0, c[1] - hang * 0.75, c[2] + 0.02);
    }
    for (let i = 0; i + 1 < N; i++) for (let k = 0; k < 6; k++) { const a = i * 6 + k, a1 = i * 6 + (k + 1) % 6; tri.push(a, a1, a1 + 6, a, a1 + 6, a + 6); }
    for (let k = 1; k < 5; k++) tri.push(0, k + 1, k, (N - 1) * 6, (N - 1) * 6 + k, (N - 1) * 6 + k + 1);
    X.add(pos, tri, { bone: 'Neck', bone2: 'Spine', along: [[0, 1.74, 0.54], [0, 1.6, 0.38]], tag: 'mane', mat: 'mane_hair' });
    // queue : crins portés un peu décollés des fesses, jusqu'aux boulets ; le bout reste d'aplomb sous le dos quand le tronçon bouge
    X.tube([[0, 1.45, -0.83], [0, 1.38, -0.97], [0, 1.16, -1.045], [0, 0.82, -1.045], [0, 0.48, -0.99], [0, 0.24, -0.95]], [0.05, 0.075, 0.088, 0.08, 0.062, 0], { seg: 6, bone: 'Tail', bone2: 'Spine', tag: 'tailhair', mat: 'mane_hair' });
  },

  detail: (x, y, z) => (z > 0.72 && y > 1.38 ? 3 : y < 0.24 ? 2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) { // robe baie : dos plus sombre, ventre plus clair, bas des membres et crins noirs, liste blanche, nez charbonné
    const g = c.tag, x = Math.abs(c.x), { mix, sstep, hex } = K, n = K.fbm(c.x * 16, c.y * 16, c.z * 9, 3), k = 0.84 + 0.3 * n;
    const mul = (a, f) => [a[0] * f, a[1] * f, a[2] * f], black = hex(0x3a322e);
    if (g === 'hoof') return mul(hex(0x6a5c4e), 0.75 + 0.35 * K.noise(c.x * 30, c.y * 120, c.z * 30) - (c.y < 0.012 ? 0.2 : 0));
    if (g === 'mane' || g === 'forelock' || g === 'tailhair') { const st = K.fbm(c.x * 90, c.y * 7, c.z * 90, 2); return mul(mix(black, hex(0x5c4a3e), st * 0.8), 0.8 + 0.35 * st); }
    const dy = c.y - HO[0], dz = c.z - HO[1], t = -SN * dy + CS * dz, d = -CS * dy - SN * dz;
    if (g === 'eye') { const r = Math.hypot(t - EYE[0], (d - EYE[1]) * 1.25); return r < 0.008 ? [0.04, 0.03, 0.03] : r < 0.015 ? hex(0x6a3f1c) : [0.08, 0.06, 0.05]; }
    let col = mix(hex(0xa8683c), hex(0x8a4d2a), sstep(1.1, 1.5, c.y)); // flancs clairs, dos sombre
    col = mix(col, hex(0xc48a58), sstep(1.02, 0.86, c.y) * (x < 0.24 ? 0.7 : 0.3)); // ventre
    if (g === 'ear') return c.nz > 0.35 ? hex(0x6b4a3a) : mul(mix(col, black, sstep(2.08, 2.2, c.y)), k);
    const low = c.z > 0 ? sstep(0.66, 0.46, c.y) : sstep(0.78, 0.56, c.y); // balzanes noires jusqu'au genou et au jarret
    if (c.part === 'legF' || c.part === 'legH') col = mix(col, black, low * 0.95);
    if (c.part === 'body') col = mix(col, black, sstep(0.035, 0.008, x) * sstep(1.4, 1.48, c.y) * 0.25); // raie de mulet
    if (c.part === 'head' || g === 'nose') {
      col = mix(col, hex(0x4a3a34), sstep(0.42, 0.56, t)); // nez charbonné
      const w = 0.016 + 0.014 * sstep(0.1, 0.24, t) + 0.006 * (K.noise(c.y * 40, c.z * 40, 3) - 0.5); // liste blanche, du front au bout du nez
      if (d < 0.05) col = mix(col, hex(0xf2ece2), sstep(w + 0.006, w - 0.004, x) * sstep(0.085, 0.12, t) * sstep(0.53, 0.5, t));
      if (Math.hypot(t - 0.575, d - 0.052, (x - 0.03) * 1.3) < 0.013) return [0.1, 0.07, 0.07]; // naseau
      if (Math.abs(d - 0.108) < 0.0045 && t > 0.45) return mul(hex(0x3a2c28), 0.8); // bouche
      const r = Math.hypot(t - EYE[0], d - EYE[1]); if (r < 0.03 && x > 0.06) col = mix(col, hex(0x3a2a22), sstep(0.03, 0.02, r) * 0.8); // tour de l'œil
    }
    if (c.part === 'body' && c.ny > 0.35) { // garrot et croupe eclaircis
      const wth = Math.exp(-((c.z - 0.45) ** 2) / 0.05) + Math.exp(-((c.z + 0.55) ** 2) / 0.06);
      col = mix(col, hex(0xd8a070), Math.min(1, wth) * sstep(0.35, 0.75, c.ny) * 0.7);
    }
    return mul(col, k);
  }
};
