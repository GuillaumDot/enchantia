// scripts/beings/species/troll.mjs — Troll des hauteurs adulte, à sa vraie taille : 1,95 m aux épaules en appui sur les phalanges,
// 1,35 m aux hanches, 2,3 m du nez à la croupe, 1,3 m de large aux épaules. Géant de pierre vivante qui marche à quatre pattes comme un
// gorille colossal : bras énormes plus longs que les jambes, poings larges comme des pelles posés sur les phalanges, épaules et dos en
// chaos de blocs, bosse de graisse sur la nuque, petite tête enfoncée entre les épaules (front bas, arcades épaisses, gros nez épaté,
// petits yeux de braise au fond des orbites), large mâchoire du bas avancée d'où montent deux défenses, oreilles pointues tombantes,
// ventre lourd, jambes courtes arquées, pas de queue. Peau gris ardoise fendillée et verruqueuse, mousse et lichen sur le dos.
// Os : Knee avant = coude (plié au repos, l'avant-bras part vers l'avant jusqu'au poing), Knee arrière = talon (cuisse et jambe d'un
// seul tenant sur la hanche, le pied seul tourne), Neck sous la tête (elle bascule devant le poitrail), Tail = coccyx.
// Les blocs du dos et des épaules sont de vrais volumes à arêtes vives posés à fleur de peau (CRAGS, crag) : la peinture les retrouve
// par leur étiquette « rock ». Les défenses sortent des coins de la gueule, en arrière du nez et de la galoche (de profil : un ogre, pas un sanglier).
import { quadBones } from '../build.mjs';

const FZ = 0.62, HZ = -0.6; // phalanges au sol / plantes des pieds (z)
const SH = [0.44, 1.6, 0.48], EL = [0.5, 0.9, 0.35], WR = [0.475, 0.27, 0.55], HX = 0.47; // épaule, coude, poignet (côté gauche) ; axe du poing (x)
const HP = [0.27, 1.0, -0.76], KN = [0.42, 0.62, -0.44], AN = [0.38, 0.2, -0.8], BA = [0.39, 0.07, HZ]; // hanche, genou, talon, plante
const NK = [0, 1.4, 0.6], OY = 1.52, OZ = 0.8, hd = (x, y, z) => [x, OY + y, OZ + z]; // pivot du cou ; centre du crâne : la tête est posée par rapport à lui
const EYE = [0.08, -0.005, 0.17]; // centre de l'orbite (repère du crâne)
const TUSK = [[0.155, -0.17, 0.1], [0.182, -0.06, 0.142], [0.21, 0.07, 0.152], [0.222, 0.2, 0.125]]; // défense gauche, du coin de la gueule à la pointe, évasée (repère du crâne)
const FING = [-0.135, -0.045, 0.045, 0.135], TOES = [-0.09, -0.03, 0.03, 0.09]; // doigts, orteils (x autour de l'axe du poing, du pied)
// Blocs du dos : [x, z, demi-largeur, demi-longueur, saillie (m), lacet, coin abattu (0..3)] ; posés sur la peau du tronc, du garrot à la
// croupe, chacun à sa hauteur et à sa pente : un chaos de dalles à arêtes vives, pas une crête.
const CRAGS = [[0.02, 0.11, 0.17, 0.16, 0.055, 0.25, 0], [-0.06, -0.2, 0.19, 0.15, 0.1, -0.3, 2], [0.07, -0.5, 0.16, 0.14, 0.07, 0.4, 1], [-0.03, -0.77, 0.13, 0.11, 0.055, -0.2, 3],
  [0.3, 0.15, 0.12, 0.17, 0.07, 0.5, 1], [-0.31, 0.19, 0.13, 0.16, 0.05, -0.45, 0], [0.3, -0.2, 0.11, 0.15, 0.065, 0.15, 3], [-0.3, -0.3, 0.12, 0.14, 0.085, 0.7, 2],
  [0.26, -0.53, 0.1, 0.12, 0.06, -0.5, 0], [-0.24, -0.61, 0.1, 0.11, 0.05, 0.3, 1]];
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
let BODY = null; // la chair (pour poser blocs et pièces nettes à fleur de peau)

// Point de la peau atteint en partant de p dans la direction d (marche dans le champ de chair), enfoncé de « sink » mètres.
function skin(p, d, sink = 0) {
  const l = Math.hypot(d[0], d[1], d[2]), u = [d[0] / l, d[1] / l, d[2] / l], q = p.slice();
  for (let i = 0; i < 90; i++) { const e = BODY.dist(q[0], q[1], q[2]); if (e < 2e-4) break; q[0] += u[0] * e; q[1] += u[1] * e; q[2] += u[2] * e; }
  return [q[0] + u[0] * sink, q[1] + u[1] * sink, q[2] + u[2] * sink];
}

// Bloc de roche à arêtes vives : une boule coupée net par des plans (dessus, dessous, quatre flancs en talus inégaux, deux coins abattus).
// p : point de la peau sous le milieu du dessus ; n : normale du dessus ; a × b : demi-côtés du dessus ; out : saillie ; yaw : lacet.
function crag(B, p, n, a, b, out, yaw, cut = 0, o = {}) {
  const th = 0.17, R = (i) => { const v = Math.sin(p[0] * 37.1 + p[2] * 91.7 + i * 12.9898) * 43758.5453; return v - Math.floor(v); }; // épaisseur de la dalle ; tirage fixe, propre au bloc
  n = unit([n[0] + (R(7) - 0.5) * 0.24, n[1], n[2] + (R(8) - 0.5) * 0.24]); const top = add(p, n, out);
  let u = [Math.cos(yaw), 0, -Math.sin(yaw)]; u = unit(add(u, n, -dot(u, n))); const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const q = B.ball(add(top, n, -th / 2), Math.hypot(a + th * 0.66, b + th * 0.66, th / 2) * 1.02, { k: 0.015, tag: 'rock', ...o }), pl = (m, at) => { m = unit(m); q.clip.push([m[0], m[1], m[2], dot(m, at)]); };
  q.clip = []; pl(n, top); pl([-n[0], -n[1], -n[2]], add(top, n, -th)); let i = 0;
  for (const [w, e] of [[u, a], [v, b]]) for (const s of [1, -1]) pl(add([w[0] * s, w[1] * s, w[2] * s], n, 0.2 + 0.45 * R(i++)), add(top, w, s * e)); // un talus par flanc : un bloc, pas une caisse
  for (const [k, f] of [[1, 0.7], [-1, 0.86]]) { const su = (cut & 1 ? 1 : -1) * k, sv = (cut & 2 ? 1 : -1) * k; pl(add(add([u[0] * su, u[1] * su, u[2] * su], v, sv), n, 0.3 + 0.3 * R(i++)), add(add(top, u, su * a * f), v, sv * b * f)); } // coins abattus
  return q;
}

export default {
  key: 'beast_troll', kind: 'troll', h: 0.0095, tris: 3420, tex: 512, mat: 'skin_troll', sigma: 0.08, ao: 0.08, aoK: 0.6,
  mats: { skin_troll: { rough: 0.92 }, eye_glow: { rough: 0.3, emissive: [0.62, 0.36, 0.08] }, teeth_bone: { rough: 0.5 } },
  body: { k: 0.08, bone: 'Spine', part: 'body', tag: 'skin' },
  bones: quadBones({ spine: [0, 1.3, 0], neck: NK, tail: [0, 1.05, -1.09], front: { hip: SH, knee: EL }, hind: { hip: HP, knee: AN } }),

  flesh(B) {
    BODY = B;
    // tronc : cage en tonneau, trapèzes en montagne, reins qui plongent vers un bassin bas, panse lourde
    B.ball([0, 1.42, 0.2], [0.45, 0.46, 0.48], { tag: 'chest' });
    B.ball([0, 1.64, 0.22], [0.4, 0.24, 0.36], { tag: 'back' });
    B.cone([0, 1.33, -0.05], [0, 0.99, -0.72], 0.35, 0.28, { tag: 'back' });
    B.ball([0, 0.98, -0.2], [0.42, 0.4, 0.46], { tag: 'belly' });
    B.ball([0, 1.02, -0.83], [0.35, 0.29, 0.33], { tag: 'rump' });
    B.both((s) => {
      B.ball([0.3 * s, 1.68, 0.3], [0.22, 0.2, 0.28], { tag: 'back' }); // omoplates (tiennent au tronc)
      B.ball([0.2 * s, 1.3, 0.48], [0.22, 0.2, 0.15], { k: 0.06, tag: 'chest' }); // pectoraux
    });
    B.ball([0, 1.83, 0.5], [0.21, 0.125, 0.19], { k: 0.05, tag: 'hump' }); // bosse de graisse de la nuque, nue entre les blocs des épaules
    CRAGS.map(([x, z]) => { const p = skin([x, 2.6, z], [0, -1, 0]); return [p, B.grad(p[0], p[1], p[2])]; }).forEach(([p, g], i) => { const [, , a, b, out, yaw, cut] = CRAGS[i]; crag(B, p, [g[0] * 0.75, g[1] * 0.75 + 0.25, g[2] * 0.75], a, b, out, yaw, cut); }); // blocs du dos (peau relevée d'abord : ils ne se montent pas dessus)
    B.ball([0, 1.03, -1.125], 0.05, { k: 0.05, bone: 'Tail', tag: 'rump' }); // coccyx : pas de queue
    // cou noyé dans les épaules, petite tête portée bas
    B.set({ bone: 'Neck', part: 'head', tag: 'neck', k: 0.05 });
    B.cone([0, 1.44, 0.54], hd(0, -0.06, -0.06), 0.205, 0.175, { k: 0.08 }); // cou bas : le crâne fait sa bosse au-dessus
    B.ball(hd(0, 0.02, -0.02), [0.165, 0.15, 0.175], { tag: 'skull' }); // crâne bas et large
    B.both((s) => {
      B.cone(hd(0.03 * s, 0.062, 0.182), hd(0.148 * s, 0.046, 0.136), 0.056, 0.06, { k: 0.02, tag: 'brow' }); // arcades épaisses, en visière
      B.ball(hd(0.125 * s, -0.06, 0.07), [0.055, 0.06, 0.075], { k: 0.03, tag: 'cheek' }); // pommettes
      B.ball(hd(0.145 * s, -0.14, 0.0), [0.065, 0.09, 0.09], { k: 0.03, tag: 'jaw' }); // angles de la mâchoire
      B.ball(hd(0.08 * s, -0.07, 0.186), [0.048, 0.042, 0.048], { k: 0.015, tag: 'nose' }); // ailes du nez
    });
    B.ball(hd(0, -0.042, 0.2), [0.09, 0.064, 0.07], { k: 0.025, tag: 'nose' }); // gros nez épaté
    B.ball(hd(0, -0.088, 0.1), [0.135, 0.056, 0.1], { k: 0.03, tag: 'muzzle' }); // lèvre du haut, en retrait
    B.ball(hd(0, -0.172, 0.135), [0.2, 0.07, 0.185], { k: 0.02, tag: 'jaw' }); // mâchoire du bas, large, avancée en galoche
    B.ball(hd(0, -0.215, 0.225), [0.115, 0.055, 0.08], { k: 0.03, tag: 'jaw' }); // menton
    B.both((s) => B.ball(hd(EYE[0] * s, EYE[1], EYE[2]), 0.038, { cut: true, k: 0.012 })); // orbites
    // membres
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3, X = (p) => [p[0] * s, p[1], p[2]];
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'arm', k: 0.06 });
      B.ball(X(SH), [0.215, 0.26, 0.27], { k: 0.09, tag: 'shoulder' }); // deltoïde, rond autour de l'articulation
      { const p = skin(X([0.47, 2.6, SH[2] - 0.02]), [0, -1, 0]), g = B.grad(p[0], p[1], p[2]); crag(B, p, [g[0] + 0.22 * s, g[1], g[2] + 0.1], 0.115, 0.16, 0.045, 0.3 * s, s > 0 ? 3 : 2); } // bloc de l'épaule (suit le bras)
      B.cone(X(SH), X(EL), 0.215, 0.19, { s: [0.78, 1, 1.15] }); // bras, épais d'avant en arrière
      B.ball(X([EL[0], EL[1], EL[2] - 0.1]), 0.14, { k: 0.04 }); // pointe du coude
      B.set({ bone: 'Knee' + f });
      B.chain([X(EL), X([0.485, 0.58, 0.45]), X(WR)], [0.185, 0.23, 0.165], { s: [0.76, 1, 1.12] }); // avant-bras en massue, plus gros que le bras
      B.ball(X([HX, 0.155, FZ - 0.04]), [0.195, 0.125, 0.15], { k: 0.04, rot: [0.5, 0, 0], tag: 'hand' }); // dos de la main, large comme une pelle
      for (const dx of FING) B.cone(X([HX + dx, 0.064, FZ + 0.08]), X([HX + dx, 0.056, FZ - 0.14]), 0.062, 0.052, { k: 0.015, tag: 'hand' }); // phalanges au sol
      B.ball(X([HX - 0.215, 0.1, FZ - 0.02]), [0.052, 0.052, 0.09], { k: 0.02, tag: 'hand' }); // pouce
      B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
      B.ball(X([0.27, 1.0, -0.8]), [0.2, 0.24, 0.24], { k: 0.08 }); // fesse
      B.cone(X(HP), X(KN), 0.19, 0.14, { s: [0.9, 1, 1] }); // cuisse courte
      B.ball(X([KN[0], KN[1], KN[2] + 0.03]), 0.125, { k: 0.04 }); // genou
      B.cone(X(KN), X(AN), 0.13, 0.095); // jambe
      B.set({ bone: 'Knee' + h, tag: 'foot' });
      B.ball(X([AN[0], AN[1] - 0.03, AN[2] - 0.01]), 0.105, { k: 0.04 }); // talon
      B.cone(X(AN), X(BA), 0.095, 0.075, { k: 0.04, s: [1.2, 1, 1] }); // pied
      B.ball(X([BA[0], 0.06, HZ + 0.1]), [0.13, 0.058, 0.12], { k: 0.03 }); // avant-pied large
      for (const dx of TOES) B.ball(X([BA[0] + dx, 0.045, HZ + 0.21]), [0.036, 0.04, 0.05], { k: 0.012 }); // orteils
    });
  },

  parts(X) {
    X.both((s) => {
      X.orb(skin(hd(EYE[0] * s, EYE[1], 0.5), [0, 0, -1], 0.004), 0.023, { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_glow' });
      X.tube(TUSK.map((p) => hd(p[0] * s, p[1], p[2])), [0.052, 0.047, 0.032, 0], { seg: 5, bone: 'Neck', tag: 'tusk', mat: 'teeth_bone' }); // défenses
      X.tube([hd(0.14 * s, 0.035, -0.02), hd(0.27 * s, 0.03, -0.05), hd(0.39 * s, -0.1, -0.09)], [[0.065, 0.022], [0.062, 0.016], 0], { seg: 5, side: [0, 1, 0], bone: 'Neck', tag: 'ear' }); // oreilles pointues, tombantes
    });
  },

  detail: (x, y, z) => (z > 0.66 && y > 1.24 && y < 1.75 ? 3.5 : y < 0.2 ? 2 : 1),

  paint(c, K) {
    const t = c.tag, x = c.x, y = c.y, z = c.z, ax = Math.abs(x), ly = y - OY, lz = z - OZ;
    if (t === 'eye') return K.hex(0xf2a43a);
    if (t === 'tusk') return K.mix(K.mix(K.hex(0x77643f), K.hex(0xe8ddb8), K.sstep(-0.15, 0.0, ly)), K.hex(0x9a8860), 0.35 * K.fbm(x * 50, y * 50, z * 50, 2)); // ivoire, pied sale
    const slate = K.hex(0x626c73), dark = K.hex(0x394045), pale = K.hex(0x9aa1a0), deep = K.hex(0x1d2023);
    const n1 = K.fbm(x * 2.6 + 3, y * 2.6, z * 2.6, 3), n2 = K.fbm(x * 9, y * 9, z * 9, 3), g = K.fbm(x * 38, y * 38, z * 38, 2);
    let col = K.mix(K.mix(slate, pale, K.sstep(0.48, 0.72, n2) * 0.5), dark, K.sstep(0.52, 0.32, n1) * 0.6); // ardoise, par grandes plages
    if (t === 'rock') col = K.mix(K.mix(K.mix(col, pale, 0.5), K.hex(0xa9ab86), K.sstep(0.52, 0.6, K.fbm(x * 5 + 31, y * 5, z * 5 + 17, 2)) * 0.5), dark, K.sstep(0.6, 0.15, c.ny) * 0.45); // blocs du dos : roche nue, plus claire, plaquée de lichen pâle ; flancs des blocs dans l'ombre
    if (t === 'belly' || t === 'chest') col = K.mix(col, K.hex(0x7f817a), K.sstep(0.25, -0.5, c.ny) * 0.55); // dessous plus pâle
    const pl = K.fbm(x * 4.2 + 7, y * 4.2, z * 4.2 + 2, 2) - 0.5, cr = Math.abs(pl), tone = 1 + 0.09 * Math.sign(pl) * K.sstep(0, 0.02, cr); // dalles : un ton de part et d'autre de chaque fissure
    col = K.mix([col[0] * tone, col[1] * tone, col[2] * tone], deep, K.sstep(0.02, 0.004, cr) * (0.2 + 0.4 * K.sstep(0.35, 0.55, K.noise(x * 6 + 1, y * 6, z * 6))) * (t === 'rock' || t === 'hump' ? 0.25 : 1)); // fissures, par endroits effacées (les blocs ont leurs arêtes)
    // verrues : par semis, grosses ou petites, en relief (éclairées du haut : on compare la bosse à celle d'un point voisin, plus haut sur la peau)
    const wd = 0.55 + 0.9 * K.noise(x * 4 + 9, y * 4, z * 4 + 4), wk = K.sstep(0.38, 0.55, K.noise(x * 6.5 + 2, y * 6.5 + 8, z * 6.5));
    let ux = -c.nx * c.ny, uy = 1 - c.ny * c.ny, uz = -c.nz * c.ny; if (uy < 0.2) { ux = -c.nx * c.nz; uy = -c.ny * c.nz; uz = 1 - c.nz * c.nz; }
    const ul = 0.012 / (Math.hypot(ux, uy, uz) || 1), bump = (dx, dy, dz) => K.sstep(0.3, 0.08, K.spots((x + dx) * 13, (y + dy) * 13, (z + dz) * 13) / wd), b0 = bump(0, 0, 0), sh = (b0 - bump(ux * ul, uy * ul, uz * ul)) * wk;
    col = K.mix(K.mix(col, pale, Math.min(1, Math.max(0, sh) * 0.8 + b0 * wk * 0.15)), deep, Math.min(1, Math.max(0, -sh) * 0.55));
    const head = c.part === 'head' || t === 'ear', limb = t === 'hand' || t === 'foot';
    if (t === 'hump') col = K.mix(K.mix(col, K.hex(0x8a8b85), 0.45), dark, K.sstep(0.55, 0.95, Math.sin((z - 0.5) * 50 + ax * 7 + 5 * K.noise(x * 4, y * 4, z * 4))) * 0.28); // bosse de graisse : peau nue, plus pâle, plissée en travers
    else if (!head && !limb) { // mousse sombre en plaques sur ce qui regarde le ciel (dessus des blocs, creux entre eux, croupe), lichen pâle autour
      const up = K.sstep(0.2, 0.62, c.ny) * K.sstep(1.08, 1.26, y), m = K.fbm(x * 3.3 + 11, y * 3.3 + 5, z * 3.3, 3) + (t === 'rock' ? 0.0 : 0.05) + 0.11 * K.sstep(0.2, 0.38, ax) * K.sstep(-0.12, 0.2, z); // les épaules en portent plus
      const li = K.spots(x * 8 + 3, y * 8, z * 8 + 5); col = K.mix(col, K.hex(0xa6aa7c), K.sstep(0.3, 0.2, li) * K.sstep(0.9, 1.3, y) * K.sstep(-0.2, 0.3, c.ny) * K.sstep(0.42, 0.58, K.noise(x * 1.9 + 20, y * 1.9, z * 1.9)) * 0.75);
      col = K.mix(col, K.mix(K.hex(0x24331a), K.hex(0x4f6529), K.sstep(0.3, 0.75, g)), K.sstep(0.47, 0.53, m) * up);
    }
    col = K.mix(col, deep, (limb ? 0.52 : 0) + K.sstep(0.5, 0.12, y) * (limb ? 0.2 : 0.45)); // mains et pieds sombres, bas des membres qui fonce
    if (t === 'foot' && z > HZ + 0.235 && y > 0.03) col = K.hex(0x857b60); // ongles des orteils
    if (head) {
      const de = Math.hypot(ax - EYE[0], ly - EYE[1], lz - EYE[2]); col = K.mix(col, deep, K.sstep(0.06, 0.03, de) * 0.9); // orbites noires
      col = K.mix(col, dark, (t === 'nose' ? 0.3 : 0) + (t === 'jaw' || t === 'muzzle' ? 0.1 : 0));
      if (lz > 0.02) col = K.mix(col, deep, (t === 'jaw' ? K.sstep(0.45, 0.8, c.ny) * K.sstep(-0.135, -0.115, ly) : K.sstep(-0.094, -0.112, ly) * K.sstep(-0.15, -0.13, ly)) * 0.85); // gueule : dessous de la lèvre, rebord de la mâchoire
      col = K.mix(col, deep, K.sstep(0.028, 0.014, Math.hypot(ax - 0.045, ly + 0.078, (lz - 0.262) * 0.6))); // naseaux
      if (t === 'ear') col = K.mix(col, K.hex(0x6a5754), K.sstep(0.2, 0.8, c.nz) * 0.6); // creux de l'oreille
    }
    const k = 0.84 + 0.32 * (g - 0.5) + 0.2 * (n2 - 0.5);
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
