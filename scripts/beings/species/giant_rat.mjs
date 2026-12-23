// scripts/beings/species/giant_rat.mjs — Rat géant (kind 'rat', modèle beast_rat.glb ; rat.mjs reste la fiche du petit rat d'ambiance)
// Rat géant, charognard des ruines, des mines et des marais, à sa taille de chien moyen : 0,36 m au
// garrot, dos voûté jusqu'à 0,42 m, 0,80 m du museau à la croupe, queue nue de 0,65 m. Arrière-train plus haut et plus large que les
// épaules, tête en coin au long museau, deux grandes incisives orange, oreilles rondes nues et déchirées, petits yeux noirs, pattes
// nues aux longs doigts griffus, queue annelée qui traîne puis se relève, pelage gris-brun pelé à plaques de gale, ventre gris sale.
// Os : le « genou » avant est le poignet (la main seule se replie), le « genou » arrière est le jarret (long pied posé à plat) ;
// la queue est un tube net fondu de l'os Tail (pied) vers Root (bout) : elle ploie au milieu et son bout reste près du sol au lieu
// de plonger dessous quand le pilote baisse la queue ou cabre le tronc. Les doigts de devant suivent à moitié le haut de la patte.
// Dents, doigts, oreilles, moustaches : pièces nettes peintes, dans la matière du corps (deux matières en tout : fur, eye_black).
import { quadBones } from '../build.mjs';

const FZ = 0.17, HZ = -0.2, FX = 0.058, HX = 0.078; // pieds avant / arrière (z), écart des pattes (x)
const HC = [0, 0.262, 0.277], HA = 0.22, CA = Math.cos(HA), SA = Math.sin(HA), HR = [HA, 0, 0]; // tête : centre du crâne, museau piqué de HA rad
const hp = (x, y, z) => [x, HC[1] + y * CA - z * SA, HC[2] + z * CA + y * SA]; // repère de la tête -> monde
const hd = (x, y, z) => [x, y * CA - z * SA, z * CA + y * SA]; // direction du repère de la tête -> monde
const hl = (x, y, z) => [x, (y - HC[1]) * CA + (z - HC[2]) * SA, (z - HC[2]) * CA - (y - HC[1]) * SA]; // monde -> repère de la tête
const nrm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cr = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
const dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
const EAR_R = [0.052, 0.047], TORN = { 1: [1, 1, 0.6, 0.97, 1, 1, 1, 1, 1, 1, 1, 1, 0.84, 1], [-1]: [1, 0.88, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.62, 0.93, 1] }; // pavillon : demi-hauteur, demi-largeur ; entailles du bord
const EYE_R = 0.0115;
// Queue : de la croupe au bout, elle descend, frôle le sol puis se relève en serpentant un peu ; rayons du tube à partir du 2e point.
const TAIL = [[0, 0.225, -0.335], [0, 0.19, -0.39], [0.003, 0.148, -0.447], [0.01, 0.108, -0.51], [0.02, 0.078, -0.583], [0.03, 0.062, -0.662], [0.036, 0.06, -0.742], [0.032, 0.07, -0.815], [0.02, 0.092, -0.878], [0.004, 0.124, -0.93], [-0.01, 0.158, -0.97], [-0.018, 0.18, -0.988]];
const TAIL_R = [0.027, 0.025, 0.0225, 0.02, 0.0175, 0.015, 0.0125, 0.01, 0.0075, 0.005, 0];
let BODY = null, EYE = null; const TOES = [];

function earFrame(s) { // centre, axe (A), largeur (W), face ouverte (F) de l'oreille du côté s
  const A = nrm(hd(0.62 * s, 0.5, -0.6)), W = nrm(cr(A, hd(0.45 * s, 0.6, 0.66))), F = cr(W, A), b = hp(0.04 * s, 0.026, -0.03);
  return { A, W, F, c: [b[0] + A[0] * EAR_R[0] * 0.72, b[1] + A[1] * EAR_R[0] * 0.72, b[2] + A[2] * EAR_R[0] * 0.72] };
}
const EARS = { 1: earFrame(1), [-1]: earFrame(-1) };
// Oreille : pavillon rond couché vers l'arrière, ouvert vers l'avant et le haut (rond aussi vu de dessus), bord entaillé (14 points), dos bombé.
function ear(X, s) {
  const { A, W, F, c } = EARS[s], N = 14, pos = [], tri = [], put = (u, w, f) => pos.push(c[0] + A[0] * u + W[0] * w + F[0] * f, c[1] + A[1] * u + W[1] * w + F[1] * f, c[2] + A[2] * u + W[2] * w + F[2] * f);
  for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, q = TORN[s][k]; put(Math.cos(a) * EAR_R[0] * q, Math.sin(a) * EAR_R[1] * q, 0.008 * Math.sin(a) ** 2 * q - 0.003 * Math.cos(a)); }
  for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2; put(Math.cos(a) * EAR_R[0] * 0.55, Math.sin(a) * EAR_R[1] * 0.55, -0.009 + 0.004 * Math.sin(a) ** 2); }
  put(-0.004, 0, -0.013); put(0, 0, -0.024);
  for (let k = 0; k < N; k++) { const k1 = (k + 1) % N; tri.push(2 * N, N + k, N + k1, N + k, k, k1, N + k, k1, N + k1, 2 * N + 1, k1, k); }
  return X.add(pos, tri, { bone: 'Neck', tag: 'ear' });
}
// Lame à quatre pans de a (demi-largeur wa le long de U, demi-épaisseur ta) à b : une incisive en biseau.
function slab(X, a, b, U, wa, ta, wb, tb, o) {
  const V = nrm(cr(nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), U)), pos = [], tri = [];
  for (const [p, w, t] of [[a, wa, ta], [b, wb, tb]]) for (const [i, j] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) pos.push(p[0] + U[0] * w * i + V[0] * t * j, p[1] + U[1] * w * i + V[1] * t * j, p[2] + U[2] * w * i + V[2] * t * j);
  for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; tri.push(j, k, 4 + k, j, 4 + k, 4 + j); }
  tri.push(0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7);
  return X.add(pos, tri, o);
}
// Pose un point à la profondeur d sous la peau, en partant de p le long de la pente du champ.
function sink(p, d) { const g = [0, 0, 0], q = p.slice(); for (let i = 0; i < 12; i++) { const e = BODY.dist(...q) + d; BODY.grad(q[0], q[1], q[2], 1e-3, g); q[0] -= g[0] * e; q[1] -= g[1] * e; q[2] -= g[2] * e; } return q; }
// Abscisse (m) le long de la queue du point le plus proche du chemin : pour les anneaux.
function tailAt(x, y, z) {
  let best = 1e9, s = 0, acc = 0;
  for (let i = 0; i + 1 < TAIL.length; i++) { const a = TAIL[i], b = TAIL[i + 1], v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [x - a[0], y - a[1], z - a[2]], l = Math.hypot(...v), u = Math.max(0, Math.min(1, dot(w, v) / (l * l))), d = Math.hypot(w[0] - v[0] * u, w[1] - v[1] * u, w[2] - v[2] * u); if (d < best) { best = d; s = acc + u * l; } acc += l; }
  return s;
}

export default {
  key: 'beast_rat', kind: 'rat', h: 0.0036, tris: 2000, tex: 512, mat: 'fur', mats: { eye_black: { rough: 0.12 } }, sigma: 0.02, ao: 0.035, aoK: 0.5,
  body: { k: 0.03, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 0.26, 0], neck: [0, 0.252, 0.195], tail: [0, 0.212, -0.35], front: { hip: [0.05, 0.21, FZ - 0.012], knee: [FX, 0.064, FZ - 0.004] }, hind: { hip: [0.065, 0.225, HZ + 0.02], knee: [HX, 0.057, HZ - 0.054] } }),

  flesh(B) {
    BODY = B;
    B.cone([0, 0.25, 0.105], [0, 0.272, -0.125], 0.098, 0.148, { s: [0.7, 1, 1] }); // tronc en poire : épaules étroites et basses, reins hauts et larges, panse basse
    B.ball([0, 0.3, -0.02], [0.07, 0.105, 0.13]); // voûte du dos, qui monte dès le garrot
    B.ball([0, 0.228, -0.248], [0.096, 0.112, 0.112]); // croupe ronde, qui tombe vers la queue
    B.ball([0, 0.215, 0.19], [0.056, 0.07, 0.05], { k: 0.04, tag: 'chest' }); // poitrail
    B.set({ bone: 'Neck', part: 'head' });
    B.cone([0, 0.252, 0.185], [0, 0.258, 0.262], 0.074, 0.058, { k: 0.045, s: [0.9, 1, 1], tag: 'ruff' }); // cou court et épais
    const hb = (c, r, o) => B.ball(hp(...c), r, { rot: HR, ...o }), hc = (a, b, ra, rb, o) => B.cone(hp(...a), hp(...b), ra, rb, o); // volumes de la tête, dans son repère
    hb([0, 0, 0], [0.05, 0.044, 0.062], { tag: 'skull' }); // crâne étroit et long
    hc([0, -0.004, 0.04], [0, -0.016, 0.14], 0.036, 0.0145, { k: 0.02, s: [0.95, 0.82, 1], rot: HR, tag: 'muzzle' }); // museau en coin
    hb([0, -0.014, 0.153], [0.0115, 0.0105, 0.0115], { k: 0.006, tag: 'nose' }); // nez nu
    hc([0, -0.034, -0.005], [0, -0.04, 0.09], 0.026, 0.0105, { k: 0.012, tag: 'jaw' }); // mâchoire courte, en retrait des incisives
    B.both((s) => {
      hb([0.03 * s, -0.014, 0.008], [0.026, 0.028, 0.04], { k: 0.025, tag: 'cheek' }); // joue
      hb([0.017 * s, -0.02, 0.112], [0.0135, 0.012, 0.02], { k: 0.01, tag: 'pad' }); // coussin des moustaches
      hb([0.038 * s, 0.024, -0.03], [0.016, 0.016, 0.018], { k: 0.02, tag: 'skull' }); // pied de l'oreille
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.042 * s, 0.275, FZ - 0.04], [0.054 * s, 0.2, FZ + 0.012], 0.042, 0.038, { s: [0.6, 1, 1], k: 0.04, tag: 'coat' }); // omoplate
      B.cone([0.054 * s, 0.2, FZ + 0.012], [FX * s, 0.13, FZ - 0.04], 0.038, 0.03, { s: [0.72, 1, 1], k: 0.035, tag: 'coat' }); // bras, coude en arrière contre la poitrine
      B.cone([FX * s, 0.13, FZ - 0.038], [FX * s, 0.064, FZ - 0.004], 0.028, 0.0175, { k: 0.02 }); // avant-bras court et fort
      B.set({ bone: 'Knee' + f, tag: 'paw' });
      B.cone([FX * s, 0.064, FZ - 0.004], [FX * s, 0.024, FZ + 0.006], 0.0165, 0.0145, { k: 0.015 }); // poignet
      B.ball([FX * s, 0.013, FZ + 0.014], [0.021, 0.013, 0.023], { k: 0.01 }); // paume, sous le poignet
      B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
      B.cone([0.06 * s, 0.245, HZ - 0.005], [0.085 * s, 0.14, HZ + 0.09], 0.09, 0.052, { s: [0.5, 1, 1], k: 0.04, tag: 'coat' }); // cuisse large et plate, contre le flanc
      B.ball([0.085 * s, 0.13, HZ + 0.098], [0.03, 0.036, 0.036], { k: 0.03, tag: 'coat' }); // grasset
      B.cone([0.085 * s, 0.128, HZ + 0.088], [HX * s, 0.058, HZ - 0.052], 0.04, 0.02, { s: [0.75, 1, 1], k: 0.025 }); // jambe, du grasset au jarret bas
      B.set({ bone: 'Knee' + h, tag: 'paw' });
      B.cone([HX * s, 0.055, HZ - 0.054], [HX * s, 0.02, HZ + 0.02], 0.019, 0.0155, { k: 0.015 }); // long pied presque à plat, talon à peine levé
      B.ball([HX * s, 0.013, HZ + 0.036], [0.023, 0.013, 0.03], { k: 0.01 }); // plante
    });
    B.set({ part: 'tail', bone: 'Tail', tag: 'tail' });
    B.cone(TAIL[0], [0, 0.17, -0.415], 0.042, 0.027, { k: 0.025 }); // pied de la queue, épais
  },

  parts(X) {
    EYE = sink(hp(0.036, 0.016, 0.04), 0.003); TOES.length = 0;
    const tail = X.tube(TAIL.slice(1), TAIL_R, { seg: 6, bone: 'Tail', bone2: 'Root', tag: 'tailp' }), A = TAIL[1], Z = TAIL[TAIL.length - 1];
    tail.along = [A, [A[0] + (Z[0] - A[0]) * 0.75, A[1] + (Z[1] - A[1]) * 0.75, A[2] + (Z[2] - A[2]) * 0.75]]; // la queue ploie sur ses trois premiers quarts, le dernier reste posé (os Root)
    X.both((s) => {
      ear(X, s);
      X.orb([EYE[0] * s, EYE[1], EYE[2]], EYE_R, { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_black' });
      slab(X, hp(0.0078 * s, -0.022, 0.128), hp(0.0074 * s, -0.069, 0.1165), [1, 0, 0], 0.0068, 0.0075, 0.006, 0.0032, { bone: 'Neck', tag: 'tooth' }); // incisive du haut, longue et large : elle se lit de loin
      for (const [ty, tz] of [[0.014, 0.074], [-0.018, 0.06], [-0.05, 0.072]]) X.tube([hp(0.024 * s, -0.02, 0.116), hp(0.108 * s, ty, tz)], [[0.003, 0.0013], 0], { seg: 3, side: [0, 0, 1], bone: 'Neck', tag: 'whisker' }); // moustaches
      for (const [leg, lx, z0, L] of [[s > 0 ? 0 : 1, FX, FZ + 0.027, 0.048], [s > 0 ? 2 : 3, HX, HZ + 0.052, 0.066]]) for (const dx of [-0.016, -0.0055, 0.0055, 0.016]) { // longs doigts écartés, griffe au bout
        const l = L - Math.abs(dx) * 0.7, tip = [(lx + dx * 1.9) * s, 0.003, z0 + l]; TOES.push(tip);
        const a = [(lx + dx) * s, 0.012, z0 - 0.006], toe = X.tube([a, [(lx + dx * 1.5) * s, 0.011, z0 + l * 0.6], tip], [0.0065, 0.0052, 0], { seg: 3, side: [0, 1, 0], bone: 'Knee' + leg, bone2: leg < 2 ? 'Hip' + leg : null, tag: 'toe' });
        toe.along = [a, [a[0] + (tip[0] - a[0]) * 2, a[1] + (tip[1] - a[1]) * 2, a[2] + (tip[2] - a[2]) * 2]]; // devant, le bout du doigt suit à moitié le haut de la patte : il plonge moins sous le sol quand la main se replie
      }
    });
  },

  detail: (x, y, z) => (z > 0.22 && y > 0.15 ? 5 : y < 0.05 ? 2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) {
    const t = c.tag, ax = Math.abs(c.x), sg = c.x < 0 ? -1 : 1, fr = (v) => v - Math.floor(v);
    const n = K.fbm(c.x * 30, c.y * 30, c.z * 12, 3), g = K.fbm(c.x * 115, c.y * 115, c.z * 48, 2), lum = 0.88 + 0.2 * n + 0.08 * (g - 0.5), sh = (v) => [v[0] * lum, v[1] * lum, v[2] * lum]; // mèches, grain fin
    const flesh = K.mix(K.hex(0xc79787), K.hex(0x8f6558), K.sstep(0.3, 0.8, n)); // chair sale des parties nues
    if (t === 'eye') return [0.03, 0.025, 0.025];
    if (t === 'tooth') return K.mix(K.hex(0xd9690e), K.hex(0xf3a629), K.sstep(-0.04, -0.069, hl(ax, c.y, c.z)[1])); // incisives orange vif, tranchant plus jaune
    if (t === 'whisker') return [0.5, 0.47, 0.43]; // gris moyen : une lame de 3 mm trop claire scintille de loin
    if (t === 'toe') { let d = 1; for (const p of TOES) d = Math.min(d, Math.hypot(c.x - p[0], c.y - p[1], c.z - p[2])); return sh(K.mix(K.hex(0xe6dcc6), flesh, K.sstep(0.012, 0.02, d))); } // doigts roses, griffes claires
    if (t === 'ear') { // pavillon rose au fond sombre, bord et dos plus sales
      const E = EARS[sg], rel = [c.x - E.c[0], c.y - E.c[1], c.z - E.c[2]], r = Math.hypot(dot(rel, E.A) / EAR_R[0], dot(rel, E.W) / EAR_R[1]);
      if (c.nx * E.F[0] + c.ny * E.F[1] + c.nz * E.F[2] > 0.1) return sh(K.mix(K.mix(K.hex(0x6f423e), K.hex(0xcf9a8e), K.sstep(0.1, 0.6, r)), K.hex(0x7a554c), K.sstep(0.8, 1, r) * 0.7));
      return sh(K.mix(K.hex(0xa87b6e), K.hex(0x6e5448), K.sstep(0.9, 0.2, r) * 0.6));
    }
    const up = c.ny + (n - 0.5) * 0.5;
    let col = K.mix(K.hex(0x6d6055), K.hex(0x342d29), K.sstep(0.05, 0.8, up)); // flancs gris-brun, dos sombre
    col = K.mix(col, K.hex(0x8a7f70), K.sstep(0.55, 0.8, g) * 0.18); // poils à pointe claire
    col = K.mix(col, K.hex(0x8f887c), K.sstep(-0.3, -0.75, up) * K.sstep(0.27, 0.2, c.y)); // ventre gris sale
    if (t === 'coat' || t === 'ruff') { // plaques de gale : peau claire, bord croûteux
      const reg = K.fbm(c.x * 5 + 9.1, c.y * 5 + 4.3, c.z * 4 + 6.7, 2), on = K.sstep(0.16, 0.22, c.y) * K.sstep(0.21, 0.14, c.z); // là où la gale a pris : dos, flancs, cuisses ; pas la nuque (les oreilles roses doivent se détacher sur du poil sombre)
      const m = K.fbm(c.x * 17 + 5.3, c.y * 17 + 1.1, c.z * 10 + 2.9, 2) + (reg - 0.5) * 0.55 + (g - 0.5) * 0.12; // bord rongé par le grain fin
      col = K.mix(col, K.hex(0x857668), K.sstep(0.5, 0.62, reg) * on * 0.45); // poil clairsemé autour
      col = K.mix(col, K.hex(0x4f322d), K.sstep(0.615, 0.65, m) * on * 0.7); // croûte
      col = K.mix(col, K.mix(K.hex(0xad9486), K.hex(0x876459), K.sstep(0.35, 0.7, g)), K.sstep(0.65, 0.68, m) * on); // peau à vif, moins blanche qu'une tache de robe
    }
    if (t === 'tail' || t === 'tailp') { // queue nue annelée, plus sombre vers le bout et dessous
      const s = tailAt(c.x, c.y, c.z), ring = K.sstep(0.3, 0.42, Math.abs(fr(s / 0.028) - 0.5));
      let sk = K.mix(K.mix(K.hex(0xc89a8a), K.hex(0x9b7163), K.sstep(0.1, 0.65, s)), K.hex(0x553a34), ring * 0.75);
      sk = K.mix(sk, K.hex(0x6c5246), K.sstep(-0.2, -0.85, c.ny) * 0.5);
      col = t === 'tail' ? K.mix(col, sk, K.sstep(0.035, 0.08, s + (n - 0.5) * 0.03)) : sk;
    }
    if (t === 'leg') col = K.mix(col, flesh, K.sstep(0.088, 0.06, c.y + (n - 0.5) * 0.02)); // le poil s'éclaircit vers le pied nu
    if (t === 'paw') col = K.mix(flesh, K.hex(0x6f5046), K.sstep(-0.3, -0.9, c.ny) * 0.6);
    if (t === 'skull' || t === 'muzzle' || t === 'jaw' || t === 'cheek' || t === 'pad' || t === 'nose') {
      const L = hl(ax, c.y, c.z);
      col = K.mix(col, K.hex(0x8e7c69), K.sstep(0.05, 0.13, L[2]) * 0.55); // museau plus clair
      if (t === 'jaw' || c.ny < -0.35) col = K.mix(col, K.hex(0xa1978a), 0.7); // menton gris sale
      if (t === 'pad') col = K.mix(K.mix(col, K.hex(0xab9783), 0.7), K.hex(0x3a2c28), K.sstep(0.3, 0.2, K.spots(c.x * 190, c.y * 190, c.z * 190)) * 0.7); // coussin clair, points des moustaches
      if (t === 'nose') col = Math.hypot(ax - 0.0045, L[1] + 0.014) < 0.0028 && L[2] > 0.155 ? [0.1, 0.06, 0.06] : K.mix(K.hex(0xb97a72), K.hex(0x8a5650), n); // nez rose, narines
      col = K.mix(col, K.hex(0x2c2321), K.sstep(0.021, 0.013, Math.hypot(ax - EYE[0], c.y - EYE[1], c.z - EYE[2])) * 0.85); // tour de l'œil nu et sombre
      col = K.mix(col, K.hex(0x2c2321), K.sstep(0.003, 0.0012, Math.abs(L[1] + 0.03 + L[2] * 0.02)) * K.sstep(0.03, 0.05, L[2]) * K.sstep(0.105, 0.095, L[2]) * 0.4); // lèvre
      col = K.mix(col, K.hex(0x2a1d1b), K.sstep(0.03, 0.015, Math.hypot(ax * 0.8, L[1] + 0.037, L[2] - 0.11)) * 0.8); // bouche sombre derrière les incisives : l'orange s'en détache
    }
    return sh(col);
  }
};
