// scripts/decor/props.mjs — Objets de bourg : tonneaux, caisses, puits, étal, lanterne, brasero, torche, poteau, panneau d'affichage,
// corde à linge, meule, tas de bois. Chacun compact et centré (ce qui bloque un corps est la tranche 0,12-1,8 m, mesurée sur la forme),
// avec un dessus plat où poser deux pieds quand il est bas, et des prises lisibles (chevilles, traverses, cerclages, marches) quand il
// est haut. Matières nommées par leur surface (gfx_surface : wood, iron, stone, cloth, straw, glow), trois au plus par objet.
import { THREE, box, cyl, cone, ball, lathe, prism, wedge, limb, tris } from './kit.mjs';

const TAU = Math.PI * 2, H = Math.PI / 2, D = Math.PI / 180;
// Teintes (sRGB, avant le x 0,55 du jeu) calées sur les anciens modèles : bois brun sombre, fer gris bleu, pierre grise, toiles ternes.
const OAK = 0x5e4430, PLANK = 0x674b31, DARK = 0x38281b, OLD = 0x6b5843, PALE = 0x86704a, BARK = 0x3f3022, HEMP = 0x77684a;
const IRON = 0x565a60, IRON_D = 0x3e4044, STONE = 0x625e56, STONE_L = 0x78736a, STONE_D = 0x4d4a44;
const HAY = 0x6f6438, WICKER = 0x6a5535, SACK = 0x7a6a50, CRIMSON = 0x6e2222, IVORY = 0x8d8576;

const tint = (c, k) => (Math.min(255, Math.round(((c >> 16) & 255) * k)) << 16) | (Math.min(255, Math.round(((c >> 8) & 255) * k)) << 8) | Math.min(255, Math.round((c & 255) * k));
const B = (m, mat, col, s, at, o = {}) => m.put(box(s[0], s[1], s[2]), mat, col, { at, ...o });
const flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-H); // rectangle couché, face vers le haut
const face = (w, h) => new THREE.PlaneGeometry(w, h);             // rectangle debout, face vers +Z
// Surface de révolution à facettes plates : profil [rayon, y] parcouru de bas en haut par le dehors (un pas vers l'axe à hauteur
// constante = dessus ; un pas vers le bas = paroi intérieure). Facettes i0..i1 seulement : une teinte par douve ou par pierre.
function rev(prof, n, ph = 0, i0 = 0, i1 = n) {
  const Q = [];
  for (let i = i0; i < i1; i++) {
    const a0 = ph + (i * TAU) / n, a1 = ph + ((i + 1) * TAU) / n, s0 = Math.sin(a0), c0 = Math.cos(a0), s1 = Math.sin(a1), c1 = Math.cos(a1);
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], A = [s0 * r0, y0, c0 * r0], E = [s1 * r0, y0, c1 * r0], C = [s1 * r1, y1, c1 * r1], F = [s0 * r1, y1, c0 * r1];
      if (r0 > 1e-6) Q.push([A, E, C]);
      if (r1 > 1e-6) Q.push([A, C, F]);
    }
  }
  return tris(Q);
}
function fan(r, n) { const V = []; for (let i = 0; i < n; i++) V.push([Math.sin((i * TAU) / n) * r, 0, Math.cos((i * TAU) / n) * r]); const T = []; for (let i = 1; i < n - 1; i++) T.push([V[0], V[i], V[i + 1]]); return tris(T); } // disque à n côtés, face vers le haut
const radius = (prof, y) => { for (let k = 0; k < prof.length - 1; k++) if (y <= prof[k + 1][1]) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1]; return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0); } return prof.at(-1)[0]; };
// Douves (une teinte chacune) et cerclage de fer épousant le profil ; both : chanfrein des deux côtés (tonneau couché, vu des deux bouts).
function staves(m, prof, n, mat, col, o = {}, ph = 0) { for (let i = 0; i < n; i++) m.put(rev(prof, n, ph, i, i + 1), mat, tint(col, m.r(0.84, 1.14)), { jit: 0.025, ...o }); }
function hoop(m, prof, y, h, n, mat, col, o = {}, ph = 0, both = false, t = 0.014) {
  const a = radius(prof, y), b = radius(prof, y + h), P = [[a + t, y], [b + t, y + h], [b - 0.004, y + h + 0.003]];
  m.put(rev(both ? [[a - 0.004, y - 0.003], ...P] : P, n, ph), mat, col, { jit: 0.05, ao: 0.15, ...o });
}
// Pièce d'axe Y posée entre deux points (poutre de section w x d, ou perche ronde de rayon r0 au départ, r1 à l'arrivée).
const _y = new THREE.Vector3(0, 1, 0);
function aim(a, b) {
  const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = v.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_y, v.normalize()), 'ZYX');
  return { L, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: [e.x, e.y, e.z] };
}
const beam = (m, mat, col, a, b, w, d = w, o = {}) => { const p = aim(a, b); return m.put(box(w, p.L, d), mat, col, { at: p.at, rot: p.rot, ...o }); };
const rod = (m, mat, col, a, b, r0, r1 = r0, s = 6, o = {}) => { const p = aim(a, b); return m.put(cyl(r1, r0, p.L, s), mat, col, { at: p.at, rot: p.rot, smooth: true, ...o }); };
const rock = (m, mat, col, r, at, sy = 0.8) => m.put(new THREE.IcosahedronGeometry(r, 0), mat, tint(col, m.r(0.8, 1.18)), { at, rot: [m.r(0, 3), m.r(0, 3), m.r(0, 3)], sc: [1, sy, 1], jit: 0.12 });

const BARREL = [[0.275, 0], [0.32, 0.2], [0.345, 0.45], [0.32, 0.7], [0.275, 0.9]]; // douve : ventre à mi-hauteur

export const MODELS = {
  // Tonneau debout : 12 douves, 4 cercles de fer, fond en retrait sous le jable. On s'y hisse d'un coup (0,9 m), on s'assoit sur le fond.
  prop_barrel: { spec: { fit: [0.8, 0.8], h: [0.86, 0.94], tris: 563, socks: ['sit'] }, build(m) {
    const W = 'wood_barrel', I = 'iron_hoop'; m.mat(I, { metal: 0.85, rough: 0.45 });
    staves(m, BARREL, 12, W, OAK);
    for (const y of [0.06, 0.25, 0.595, 0.785]) hoop(m, BARREL, y, 0.055, 12, I, IRON);
    m.put(rev([[0.275, 0.9], [0.25, 0.872]], 12), W, DARK, { ao: 0 });                       // jable : le rebord des douves
    m.put(rev([[0.25, 0.872], [0, 0.872]], 12), W, PLANK, { ao: 0, jit: 0.04 });             // fond du dessus, plat : 0,5 m de large
    for (const x of [-0.085, 0.085]) m.put(flat(0.012, 0.46), W, 0x1e150e, { at: [x, 0.874, 0], ao: 0, jit: 0 }); // joints des trois planches
    m.put(rev([[0, 0.012], [0.275, 0.012]], 12), W, DARK);                                   // fond du dessous (vu quand on le porte)
    m.put(cyl(0.03, 0.036, 0.03, 6), W, PALE, { at: [0, 0.45, 0.352], rot: [H, 0, 0] });     // bonde, côté façade
    m.sock('sit', [0, 0.872, 0], 0);
  } },

  // Gros tonneau couché sur son chantier (deux traverses à cales), robinet de bois en façade (+Z), bonde dessus. La douve du haut est
  // plate : on l'enfourche ou on y monte d'un pas (0,7 m) ; on tire au robinet depuis +Z.
  prop_barrel_02: { spec: { fit: [0.8, 1.16], h: [0.66, 0.74], tris: 888, socks: ['use', 'sit'] }, build(m) {
    const W = 'wood_barrel', I = 'iron_hoop', cy = 0.375, ph = TAU / 24, lay = { at: [0, cy, -0.45], rot: [H, 0, 0] }; m.mat(I, { metal: 0.85, rough: 0.45 });
    const P = [[0.27, 0], [0.315, 0.2], [0.335, 0.45], [0.315, 0.7], [0.27, 0.9]];
    staves(m, P, 12, W, OAK, lay, ph);
    for (const y of [0.05, 0.25, 0.595, 0.795]) hoop(m, P, y, 0.055, 12, I, IRON, lay, ph, true);
    m.put(rev([[0.27, 0.9], [0.245, 0.872], [0, 0.872]], 12, ph), W, PLANK, { ...lay, jit: 0.04 }); // fond de façade
    m.put(rev([[0, 0.028], [0.245, 0.028], [0.27, 0]], 12, ph), W, PLANK, { ...lay, jit: 0.04 });   // fond arrière
    m.put(face(0.012, 0.44), W, 0x1e150e, { at: [0.07, cy, 0.424], jit: 0 }); m.put(face(0.012, 0.44), W, 0x1e150e, { at: [-0.07, cy, 0.424], jit: 0 });
    for (const z of [-0.25, 0.25]) {                                                           // chantier : traverse et deux cales par appui
      B(m, W, DARK, [0.76, 0.06, 0.1], [0, 0.03, z]);
      m.put(wedge(0.1, 0.17, 0.25), W, DARK, { at: [-0.255, 0.06, z], rot: [0, H, 0] }); m.put(wedge(0.1, 0.17, 0.25), W, DARK, { at: [0.255, 0.06, z], rot: [0, -H, 0] });
    }
    for (const x of [-0.3, 0.3]) B(m, W, DARK, [0.07, 0.05, 0.62], [x, 0.025, 0]);             // longerons
    m.put(cyl(0.022, 0.03, 0.13, 6), W, PALE, { at: [0, 0.17, 0.5], rot: [H, 0, 0] }); B(m, W, DARK, [0.022, 0.08, 0.035], [0, 0.225, 0.535]); // robinet et sa clé
    m.put(cyl(0.03, 0.036, 0.024, 6), W, PALE, { at: [0, cy + 0.335, 0], ao: 0 });             // bonde
    m.sock('use', [0, 0, 1.05], 180).sock('sit', [0, 0.7, 0], 90);
  } },

  // Caisse à claire-voie : lattes ajourées sur un fond sombre, montants d'angle, couvercle de cinq planches, écharpes en diagonale,
  // tasseaux de prise aux deux bouts (±X, 0,48 m) : un pied sur le tasseau, puis le couvercle plat (0,8 m).
  prop_crate: { spec: { fit: [0.96, 0.94], h: [0.78, 0.82], tris: 1359, socks: ['sit'] }, build(m) {
    const W = 'wood_crate', v = (c) => tint(c, m.r(0.86, 1.13));
    for (const x of [-0.3, 0.3]) B(m, W, DARK, [0.08, 0.05, 0.84], [x, 0.025, 0]);             // patins
    B(m, W, 0x1b1410, [0.8, 0.68, 0.82], [0, 0.41, 0], { ao: 0, jit: 0.02 });                  // l'ombre du dedans, entre les lattes
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(m, W, DARK, [0.06, 0.73, 0.06], [sx * 0.395, 0.415, sz * 0.41]);
    for (let k = 0; k < 4; k++) { const y = 0.125 + k * 0.173;
      for (const s of [-1, 1]) { B(m, W, v(OAK), [0.85, 0.14, 0.022], [0, y, s * 0.429]); B(m, W, v(OAK), [0.022, 0.14, 0.84], [s * 0.414, y, 0]); } }
    for (let k = 0; k < 5; k++) B(m, W, v(PLANK), [0.17, 0.03, 0.88], [-0.344 + k * 0.172, 0.785, 0], { ao: 0 }); // couvercle
    for (const s of [-1, 1]) {
      B(m, W, DARK, [0.05, 0.08, 0.5], [s * 0.45, 0.44, 0]);                                   // tasseau de prise
      beam(m, W, DARK, [-0.36 * s, 0.1, s * 0.45], [0.36 * s, 0.7, s * 0.45], 0.07, 0.02);     // écharpe
    }
    m.sock('sit', [0, 0.8, 0], 0);
  } },

  // Grande caisse ferrée : planches debout sur un socle, cornières et deux bandes de fer rivées qui passent sur le couvercle, moraillon
  // et cadenas en façade, poignées de bois aux deux bouts (±X, 0,55 m) qui servent de marche vers le couvercle plat (1 m).
  prop_crate_02: { spec: { fit: [1.1, 1.0], h: [0.96, 1.04], tris: 1456, socks: ['sit'] }, build(m) {
    const W = 'wood_crate', I = 'iron_band', v = (c) => tint(c, m.r(0.88, 1.12)); m.mat(I, { metal: 0.85, rough: 0.5 });
    B(m, W, DARK, [1.0, 0.08, 0.96], [0, 0.04, 0]);                                           // socle
    B(m, W, tint(OAK, 0.8), [0.92, 0.82, 0.88], [0, 0.49, 0], { jit: 0.02 });                 // corps
    for (let k = 0; k < 5; k++) { const x = -0.368 + k * 0.184, z = -0.352 + k * 0.176;       // planches debout, une teinte chacune
      for (const s of [-1, 1]) { m.put(face(0.178, 0.8), W, v(OAK), { at: [x, 0.49, s * 0.442], rot: [0, s < 0 ? Math.PI : 0, 0] }); m.put(face(0.17, 0.8), W, v(OAK), { at: [s * 0.462, 0.49, z], rot: [0, s * H, 0] }); } }
    B(m, W, tint(PLANK, 0.92), [1.0, 0.09, 0.96], [0, 0.945, 0], { ao: 0 });                  // couvercle
    for (const x of [-0.17, 0.17]) m.put(flat(0.012, 0.94), W, 0x1e150e, { at: [x, 0.992, 0], ao: 0, jit: 0 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(m, I, IRON_D, [0.08, 0.82, 0.08], [sx * 0.43, 0.49, sz * 0.41]); // cornières
    for (const x of [-0.3, 0.3]) { for (const s of [-1, 1]) B(m, I, IRON, [0.07, 0.92, 0.012], [x, 0.53, s * 0.449]); B(m, I, IRON, [0.07, 0.012, 0.972], [x, 0.996, 0], { ao: 0 }); } // bandes
    B(m, I, IRON, [0.09, 0.13, 0.02], [0, 0.86, 0.455], { ao: 0 }); B(m, I, IRON_D, [0.085, 0.09, 0.04], [0, 0.76, 0.468], { ao: 0 }); // moraillon, cadenas
    for (const s of [-1, 1]) B(m, W, DARK, [0.08, 0.09, 0.5], [s * 0.5, 0.5, 0]);             // poignées : 7 cm de saillie
    m.sock('sit', [0, 0.99, 0], 0);
  } },

  // Puits : margelle ronde de pierre (socle, deux assises, dalles de couronnement à 0,72 m où l'on s'assoit), treuil entre deux poteaux,
  // manivelle côté +X, toit de bardeaux à deux pans. On grimpe par un pignon : socle, margelle, bout du treuil, cheville, rive du toit.
  prop_well: { spec: { fit: [1.9, 1.9], h: [2.8, 3.05], tris: 910, socks: ['use', 'sit', 'perch'] }, build(m) {
    const S = 'stone_well', W = 'wood_well', I = 'iron_crank', N = 12; m.mat(I, { metal: 0.85, rough: 0.5 });
    const ring = (prof, col, ph, o = {}) => { for (let i = 0; i < N; i++) m.put(rev(prof, N, ph, i, i + 1), S, tint(col, m.r(0.8, 1.16)), { jit: 0.04, ...o }); };
    ring([[0.88, 0], [0.88, 0.2], [0.82, 0.2]], STONE_D, 0);                                  // socle : première prise (0,2 m)
    ring([[0.82, 0.2], [0.815, 0.4]], STONE, 0.26); ring([[0.815, 0.4], [0.81, 0.6]], STONE, 0);
    ring([[0.88, 0.6], [0.88, 0.72], [0.56, 0.72], [0.56, 0.3]], STONE_L, 0.13, { shade: (x, y, z) => (Math.hypot(x, z) < 0.6 && y < 0.71 ? 0.25 + 0.75 * Math.max(0, (y - 0.3) / 0.42) : 1) });
    m.put(rev([[0.56, 0.3], [0, 0.3]], N, 0.13), S, 0x10171c, { ao: 0, jit: 0.03 });           // l'eau, au fond
    for (const s of [-1, 1]) {
      B(m, W, DARK, [0.13, 1.58, 0.13], [s * 0.7, 1.51, 0]);                                   // poteau, de la margelle à l'entrait
      B(m, W, DARK, [0.11, 0.1, 1.26], [s * 0.7, 2.35, 0]); B(m, W, DARK, [0.09, 0.4, 0.09], [s * 0.7, 2.6, 0]); // entrait, poinçon
      for (const z of [-1, 1]) beam(m, W, OLD, [s * 0.7, 1.98, z * 0.06], [s * 0.7, 2.31, z * 0.4], 0.07);       // aisseliers
      B(m, W, OLD, [0.11, 0.045, 0.045], [s * 0.815, 2.0, 0]);                                 // cheville : où pendre le seau, où poser le pied
      B(m, W, DARK, [1.88, 0.08, 0.08], [0, 2.43, s * 0.56]);                                  // sablière
      const th = Math.atan2(0.5, 0.72), L = Math.hypot(0.5, 0.72) / 3;
      for (let k = 0; k < 3; k++) for (let j = 0; j < 2; j++) {                                // trois rangs de bardeaux par pan, à recouvrement
        const t = (k + 0.5) / 3, w = j ? 0.95 - (k & 1) * 0.2 : 0.95 + (k & 1) * 0.2, x = j ? 0.95 - w / 2 : -0.95 + w / 2;
        B(m, W, tint(OLD, m.r(0.72, 1.05)), [w - 0.012, 0.035, L + 0.05], [x, 2.385 + 0.5 * t + 0.03 + k * 0.006, s * 0.72 * (1 - t)], { rot: [s * th, 0, 0], ao: 0 });
      }
    }
    B(m, W, DARK, [1.88, 0.09, 0.09], [0, 2.84, 0]); B(m, W, tint(OLD, 0.8), [1.92, 0.045, 0.15], [0, 2.957, 0], { ao: 0 }); // faîtière et son couvre-joint
    m.put(cyl(0.075, 0.075, 1.27, 8, true), W, OAK, { at: [0, 1.32, 0], rot: [0, 0, H], smooth: true, ao: 0 });  // tambour du treuil
    m.put(cyl(0.093, 0.093, 0.3, 8, true), W, HEMP, { at: [0, 1.32, 0], rot: [0, 0, H], smooth: true, ao: 0, jit: 0.12 }); // corde enroulée
    B(m, W, HEMP, [0.022, 0.22, 0.022], [0, 1.135, 0], { ao: 0 });
    const K = [[0.105, 0.8], [0.135, 1.0]];                                                    // seau pendu au-dessus de l'eau
    staves(m, K, 8, W, PLANK, { ao: 0 }); m.put(rev([[0, 0.8], [0.105, 0.8]], 8), W, DARK, { ao: 0 }); m.put(rev([[0.135, 1.0], [0.118, 0.985], [0, 0.985]], 8), W, 0x1a1612, { ao: 0, jit: 0.03 });
    hoop(m, K, 0.83, 0.03, 8, I, IRON, { ao: 0 }); hoop(m, K, 0.94, 0.03, 8, I, IRON, { ao: 0 });
    for (const s of [-1, 1]) beam(m, I, IRON_D, [s * 0.125, 1.0, 0], [0, 1.045, 0], 0.016);   // anse
    rod(m, I, IRON_D, [0.765, 1.32, 0], [0.845, 1.32, 0], 0.03); B(m, I, IRON_D, [0.03, 0.27, 0.05], [0.835, 1.215, 0], { ao: 0 }); // axe et bras de manivelle, au repos vers le bas
    rod(m, W, PALE, [0.83, 1.12, 0], [0.945, 1.12, 0], 0.024);                                 // poignée
    rod(m, W, OAK, [-0.765, 1.32, 0], [-0.86, 1.32, 0], 0.04);                                 // bout du treuil, côté -X
    m.sock('use', [1.3, 0, 0], 270).sock('sit', [0, 0.72, 0.72], 0).sock('perch', [0, 2.7, 0.34], 0);
  } },

  // Étal : comptoir de planches (0,9 m) fermé côté client par une jupe et un tasseau où poser le pied, ouvert côté marchand sur une
  // tablette de réserve ; paniers, pains, fromage, coupons ; herbes pendues à la poutre ; auvent rayé (nœud de toile, au-dessus des têtes).
  // Client devant (+Z), marchand derrière (-Z). On monte sur le bout libre du comptoir (+X) par le tasseau.
  market_stall: { spec: { fit: [3.3, 1.0], h: [2.35, 2.62], tris: 1485, nodes: ['awning_cloth'], socks: ['use', 'use2', 'perch'] }, build(m) {
    const W = 'wood_stall', G = 'straw_goods', C = 'cloth_awning', v = (c, a = 0.86, b = 1.13) => tint(c, m.r(a, b)); m.mat(C, { double: true, rough: 0.95 });
    for (const z of [-0.21, 0.21]) B(m, W, v(PLANK), [3.1, 0.06, 0.42], [0, 0.87, z], { ao: 0 }); // plateau : deux planches
    for (const s of [-1, 1]) { B(m, W, DARK, [0.09, 2.115, 0.09], [s * 1.46, 1.0575, 0.34]); B(m, W, DARK, [0.09, 2.36, 0.09], [s * 1.46, 1.18, -0.34]); // poteaux
      B(m, W, v(OAK), [0.025, 0.7, 0.7], [s * 1.5, 0.49, 0]); B(m, W, DARK, [0.075, 0.07, 0.84], [s * 1.55, 0.43, 0]); } // joues et leurs tasseaux
    for (let k = 0; k < 6; k++) B(m, W, v(OAK), [0.48, 0.7, 0.025], [-1.215 + k * 0.486, 0.49, 0.4]); // jupe, côté client
    B(m, W, DARK, [3.1, 0.07, 0.075], [0, 0.43, 0.45]);                                       // tasseau : la marche (0,47 m)
    B(m, W, OLD, [2.9, 0.035, 0.6], [0, 0.45, -0.07]);                                        // tablette de réserve, côté marchand
    B(m, W, v(PLANK), [0.5, 0.3, 0.4], [0.85, 0.15, -0.08]); B(m, W, DARK, [0.52, 0.03, 0.42], [0.85, 0.3, -0.08]); // caisse de réserve
    m.put(ball(0.2, 6, 4), G, SACK, { at: [-0.9, 0.21, -0.08], sc: [1, 1.1, 0.85], jit: 0.1 }); m.put(ball(0.15, 6, 4), G, tint(SACK, 0.9), { at: [-0.25, 0.6, -0.1], sc: [1.2, 0.9, 1], ao: 0, jit: 0.1 }); // sacs
    B(m, W, DARK, [3.1, 0.07, 0.07], [0, 2.08, 0.34]); B(m, W, DARK, [3.1, 0.07, 0.07], [0, 2.325, -0.34]); // poutres de l'auvent
    const yc = (z) => 2.115 - 0.36 * (z - 0.34);                                              // pente de l'auvent : 2,45 m derrière, 1,97 m devant
    for (const x of [-1.46, 0, 1.46]) beam(m, W, DARK, [x, yc(-0.58) + 0.03, -0.58], [x, yc(0.76) + 0.03, 0.76], 0.055); // chevrons
    const basket = (x, z, r, h, col) => {                                                     // panier d'osier et son tas
      for (let i = 0; i < 8; i++) m.put(rev([[r * 0.72, 0.9], [r, 0.9 + h]], 8, 0, i, i + 1), G, v(WICKER, 0.8, 1.15), { at: [x, 0, z], ao: 0 });
      m.put(rev([[r * 0.97, 0.9 + h * 0.8], [r * 0.6, 0.9 + h + 0.04], [0, 0.9 + h + 0.06]], 8, 0.3), G, col, { at: [x, 0, z], ao: 0, jit: 0.22 });
      for (let k = 0; k < 4; k++) { const a = k * 1.7 + x * 3; m.put(new THREE.OctahedronGeometry(r * 0.24, 0), G, v(col, 0.85, 1.25), { at: [x + Math.cos(a) * r * 0.42, 0.9 + h + 0.05, z + Math.sin(a) * r * 0.42], rot: [a, a * 2, 0], ao: 0 }); }
    };
    basket(-1.15, -0.04, 0.2, 0.15, 0x7a2a22); basket(-0.66, -0.08, 0.21, 0.14, 0x4f5c34); basket(-0.17, -0.03, 0.2, 0.15, 0x94692c); // pommes, choux, courges
    for (const [x, z, a] of [[0.25, 0.12, 0.3], [0.38, -0.1, -0.4], [0.2, -0.2, 1.2]]) m.put(ball(0.075, 5, 3), G, v(0x8a6436), { at: [x, 0.945, z], sc: [1.7, 0.75, 1], rot: [0, a, 0], ao: 0 }); // pains
    m.put(cyl(0.13, 0.13, 0.08, 8), G, 0x9a8448, { at: [0.6, 0.94, 0.08], ao: 0, smooth: true });  // meule de fromage
    for (const [x, y, c] of [[0.8, 0.95, 0x2f3a50], [0.91, 0.95, 0x7a5a2a], [0.855, 1.035, 0x6e2a26]]) m.put(cyl(0.052, 0.052, 0.52, 6), G, c, { at: [x, y, -0.1], rot: [H, 0, 0], smooth: true, ao: 0, jit: 0.1 }); // coupons de drap
    for (let k = 0; k < 6; k++) m.put(cone(0.045, 0.3, 5), G, v(k & 1 ? 0x5c5a34 : 0x6b5a36), { at: [-1.2 + k * 0.33, 1.885, 0.34], ao: 0, jit: 0.15 }); // herbes qui sèchent
    m.in('awning_cloth', () => {
      const X = 1.64, n = 8, w = (2 * X) / n, Z = [-0.62, -0.14, 0.34, 0.8], y = (x, z) => yc(z) + 0.062 - 0.035 * Math.sin((Math.PI * x) / 1.46) ** 2, p = (x, z) => [x, y(x, z), z];
      for (let i = 0; i < n; i++) { const x0 = -X + i * w, x1 = x0 + w, T = [], yb = Math.min(y(x0, 0.8), y(x1, 0.8));
        for (let j = 0; j < 3; j++) T.push([p(x0, Z[j + 1]), p(x1, Z[j + 1]), p(x1, Z[j])], [p(x0, Z[j + 1]), p(x1, Z[j]), p(x0, Z[j])]);
        T.push([[x0, yb - 0.07, 0.81], [x1, yb - 0.07, 0.81], p(x1, 0.8)], [[x0, yb - 0.07, 0.81], p(x1, 0.8), p(x0, 0.8)], [[x0, yb - 0.07, 0.81], [(x0 + x1) / 2, yb - 0.12, 0.81], [x1, yb - 0.07, 0.81]]); // lambrequin en pointe
        m.put(tris(T), C, i & 1 ? IVORY : CRIMSON, { ao: 0, jit: 0.05 }); }
    }, [0, 2.3, 0]);
    m.sock('use', [0, 0, 1.05], 180).sock('use2', [0, 0, -1.0], 0).sock('perch', [1.3, 0.9, 0], 0);
  } },

  // Lanterne à main : cage de fer à quatre montants, vitres qui luisent, toit en pyramide, cheminée, anneau où passer la main.
  prop_lantern: { spec: { fit: [0.3, 0.3], h: [0.46, 0.52], tris: 719 }, build(m) {
    const I = 'iron_lantern', G = 'glass_glow'; m.mat(I, { metal: 0.85, rough: 0.5 }).mat(G, { emissive: [0.69, 0.25, 0.045], rough: 0.4 });
    B(m, I, IRON_D, [0.2, 0.03, 0.2], [0, 0.015, 0], { ao: 0 }); B(m, I, IRON_D, [0.2, 0.02, 0.2], [0, 0.3, 0], { ao: 0 });
    B(m, G, 0x8a5520, [0.15, 0.26, 0.15], [0, 0.16, 0], { ao: 0, jit: 0.03 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(m, I, IRON_D, [0.022, 0.26, 0.022], [sx * 0.079, 0.16, sz * 0.079], { ao: 0 });
    for (const s of [-1, 1]) { B(m, I, IRON_D, [0.16, 0.014, 0.012], [0, 0.17, s * 0.079], { ao: 0 }); B(m, I, IRON_D, [0.012, 0.014, 0.16], [s * 0.079, 0.17, 0], { ao: 0 }); }
    m.put(cyl(0.05, 0.145, 0.08, 4), I, IRON, { at: [0, 0.35, 0], rot: [0, Math.PI / 4, 0], ao: 0 });
    m.put(cyl(0.028, 0.035, 0.04, 6), I, IRON_D, { at: [0, 0.41, 0], ao: 0 });
    m.put(new THREE.TorusGeometry(0.034, 0.007, 4, 8), I, IRON, { at: [0, 0.462, 0], ao: 0 });
  } },

  // Brasero : corbeille de fer à barreaux (les braises luisent entre les lames) sur un trépied à cerclage. On s'y chauffe par devant
  // (+Z), entre deux pieds ; on ne monte pas dessus.
  prop_brazier: { spec: { fit: [0.86, 0.86], h: [1.0, 1.12], tris: 737, socks: ['use'] }, build(m) {
    const I = 'iron_brazier', G = 'coals_glow'; m.mat(I, { metal: 0.85, rough: 0.5, double: true }).mat(G, { emissive: [0.254, 0.042, 0.004], rough: 0.9 });
    for (const a of [30, 150, 270]) { const c = Math.cos(a * D), s = Math.sin(a * D);
      rod(m, I, IRON_D, [c * 0.37, 0, s * 0.37], [c * 0.16, 0.64, s * 0.16], 0.026, 0.018, 4);
      B(m, I, IRON_D, [0.1, 0.02, 0.08], [c * 0.385, 0.01, s * 0.385], { rot: [0, -a * D, 0] }); }
    m.put(new THREE.TorusGeometry(0.285, 0.012, 3, 9).rotateX(H), I, IRON, { at: [0, 0.26, 0] });   // cerclage du trépied
    const P = [[0.15, 0.62], [0.26, 0.72], [0.325, 0.85], [0.34, 0.95]], Q = P.map(([r, y]) => [r - 0.016, y]);
    m.put(rev([[0, 0.62], [0.15, 0.62]], 18), I, IRON_D, { ao: 0 });
    for (let i = 0; i < 18; i++) i & 1 ? m.put(rev(Q, 18, 0, i, i + 1), G, tint(0x64200a, m.r(0.6, 1.5)), { ao: 0, jit: 0.25 }) : m.put(rev(P, 18, 0, i, i + 1), I, tint(IRON_D, m.r(0.9, 1.15)), { ao: 0 });
    m.put(rev([[0.34, 0.925], [0.356, 0.93], [0.356, 0.966], [0.336, 0.972]], 18), I, IRON, { ao: 0 });     // lèvre, étroite : on n'y tient pas
    m.put(rev([[0.262, 0.7], [0.278, 0.705], [0.278, 0.738], [0.262, 0.745]], 18), I, IRON, { ao: 0 });     // frette
    m.put(rev([[0.31, 0.86], [0.11, 1.0], [0, 1.03]], 9), G, 0x3a1408, { ao: 0, jit: 0.4 });                 // tas de braises
    for (let k = 0; k < 5; k++) { const a = k * 1.257 + 0.5, r = k ? 0.17 : 0; m.put(new THREE.IcosahedronGeometry(m.r(0.05, 0.065), 0), G, k & 1 ? 0x1c1512 : 0x7a2a0a, { at: [Math.cos(a) * r, k ? 0.94 : 1.05, Math.sin(a) * r], rot: [a, a * 2, 0], ao: 0, jit: 0.3 }); }
    m.sock('use', [0, 0, 0.85], 180);
  } },

  // Torche d'applique : platine clouée au mur (origine sur le plan du mur, Z = 0), deux bras de fer, hampe penchée vers la pièce, tête
  // d'étoupe poissée dont le bout est à (0, 0,66, 0,4) : là où le jeu pose la flamme.
  torch_wall: { spec: { fit: [0.2, 0.95], h: [0.62, 0.72], tris: 187 }, build(m) {
    const W = 'wood_torch', I = 'iron_bracket', d = [0, 0.909, 0.416], P0 = [0, 0.08, 0.135], at = (t) => [0, P0[1] + d[1] * t, P0[2] + d[2] * t]; m.mat(I, { metal: 0.85, rough: 0.5, double: true });
    B(m, I, IRON_D, [0.1, 0.46, 0.02], [0, 0.23, 0.01], { ao: 0 });
    B(m, I, IRON_D, [0.03, 0.03, 0.26], [0, 0.4, 0.145], { ao: 0 }); B(m, I, IRON_D, [0.03, 0.03, 0.13], [0, 0.085, 0.075], { ao: 0 });
    const r = aim(at(0.33), at(0.375)); m.put(cyl(0.037, 0.037, r.L, 6, true), I, IRON, { at: r.at, rot: r.rot, ao: 0 });             // collier
    const c = aim(at(-0.03), at(0.02)); m.put(cyl(0.034, 0.026, c.L, 6), I, IRON, { at: c.at, rot: c.rot, ao: 0 });                 // godet du pied
    rod(m, W, OAK, at(0), at(0.5), 0.024, 0.02, 6, { ao: 0 });
    const h = aim(at(0.47), at(0.65)); m.put(lathe([[0.028, -0.09], [0.05, -0.06], [0.054, 0.04], [0.034, 0.085], [0, 0.1]], 6), W, 0x2a1f16, { at: h.at, rot: h.rot, ao: 0, jit: 0.22 }); // étoupe
  } },

  // Poteau indicateur : poteau planté dans un collier de pierres (0,5 m), trois bras taillés en pointe au-dessus des têtes, chevilles
  // traversantes tous les 0,5 m en guise d'échelons, la dernière (2 m) assez longue pour s'y tenir debout en serrant le poteau.
  signpost: { spec: { fit: [0.5, 0.5], h: [2.45, 2.65], tris: 446, socks: ['use', 'perch'] }, build(m) {
    const W = 'wood_signpost', S = 'stone_base';
    for (let k = 0; k < 5; k++) { const a = k * 1.257 + 0.4; rock(m, S, STONE, m.r(0.075, 0.092), [Math.cos(a) * 0.15, 0.062, Math.sin(a) * 0.15]); }
    B(m, W, DARK, [0.15, 2.42, 0.15], [0, 1.21, 0]); m.put(cone(0.115, 0.15, 4), W, DARK, { at: [0, 2.495, 0], rot: [0, Math.PI / 4, 0], ao: 0 });
    for (const y of [0.52, 1.02, 1.52]) B(m, W, OLD, [0.36, 0.045, 0.045], [0, y, 0]);        // chevilles : échelons
    B(m, W, OLD, [0.46, 0.05, 0.06], [0, 1.965, 0], { ao: 0 });                               // la plus haute : où se tenir
    const arm = (y, ry, L, side, col) => { const c = Math.cos(ry), s = Math.sin(ry), P = (lx, lz, dy = 0) => [lx * c + lz * s, y + dy, -lx * s + lz * c], z = side * 0.094; // bras cloué sur une face, pointe vers ry
      m.put(box(L - 0.12, 0.17, 0.035), W, col, { at: P(L / 2 - 0.16, z), rot: [0, ry, 0], ao: 0 });
      m.put(prism(0.17, 0.12, 0.035).rotateZ(-H), W, col, { at: P(L - 0.22, z), rot: [0, ry, 0], ao: 0 });
      for (const f of [-1, 1]) for (const [dy, w] of [[0.03, 0.62], [-0.035, 0.48]]) m.put(face((L - 0.2) * w, 0.02), W, 0x1d140d, { at: P(L * 0.42 - 0.1, z + f * 0.0185, dy), rot: [0, ry + (f < 0 ? Math.PI : 0), 0], ao: 0, jit: 0 }); // deux lignes peintes par face
    };
    arm(2.13, 0, 0.92, 1, tint(PLANK, 1.05)); arm(2.31, Math.PI * 0.94, 0.8, 1, tint(OLD, 0.95)); arm(2.22, -H * 1.1, 0.72, -1, PLANK);
    m.sock('use', [0, 0, 0.75], 180).sock('perch', [0.15, 1.99, 0], 0);
  } },

  // Panneau d'affichage du bourg : deux poteaux calés de pierres et plantés (-0,1 m), trois planches entre deux lisses saillantes,
  // avis cloués côté place (+Z), petit toit de bardeaux à deux pans. On lit devant ; on grimpe par un bout ou par le dos : traverse
  // basse, lisse, liteau du dos, lisse haute, rive du toit ; on s'assoit à cheval sur le faîte.
  notice_board: { spec: { fit: [2.54, 0.72], h: [2.5, 2.68], tris: 1102, minY: -0.1, socks: ['use', 'perch'] }, build(m) {
    const W = 'wood_board', S = 'stone_footing', P = 'linen_paper', PAPER = 0xd8c8a0, PAPER2 = 0xc2ac7c, INK = 0x2a1a0c, WAX = 0x8a1a10;
    for (const sx of [-0.92, 0.92]) {
      for (let k = 0; k < 4; k++) { const a = k * 1.7 + sx; rock(m, S, STONE, m.r(0.11, 0.15), [sx + Math.cos(a) * 0.17, 0.07, Math.sin(a) * 0.17]); }
      B(m, W, DARK, [0.14, 2.52, 0.14], [sx, 1.16, 0]);
    }
    B(m, W, DARK, [2.12, 0.09, 0.09], [0, 0.55, 0]);                                          // traverse basse : première marche
    for (let k = 0; k < 3; k++) B(m, W, [PLANK, OLD, PLANK][k], [1.72, 0.34, 0.05], [0, 1.12 + k * 0.355, 0], { rot: [0, 0, m.r(-0.005, 0.005)], jit: 0.1, ao: 0 });
    B(m, W, DARK, [2.12, 0.08, 0.17], [0, 0.93, 0], { ao: 0 }); B(m, W, DARK, [2.12, 0.08, 0.17], [0, 2.02, 0], { ao: 0 }); // lisses, bouts saillants
    B(m, W, DARK, [2.12, 0.07, 0.07], [0, 1.47, -0.06], { ao: 0 });                           // liteau du dos
    B(m, W, DARK, [2.34, 0.07, 0.07], [0, 2.455, 0], { ao: 0 });                              // faîtière
    const pan = (z0, y0, z1, y1, n) => { const a = Math.atan2(y0 - y1, Math.abs(z1 - z0)) * Math.sign(z1 - z0), L = Math.hypot(z1 - z0, y0 - y1);
      B(m, W, DARK, [2.3, 0.03, L], [0, (y0 + y1) / 2, (z0 + z1) / 2], { rot: [a, 0, 0], ao: 0 });
      for (let k = 0; k < n; k++) B(m, W, tint(k & 1 ? OLD : PLANK, m.r(0.8, 1.05)), [2.3 / n - 0.012, 0.028, L + m.r(0, 0.03)], [-1.15 + (k + 0.5) * (2.3 / n), (y0 + y1) / 2 + 0.027, (z0 + z1) / 2], { rot: [a, 0, m.r(-0.03, 0.03)], ao: 0, jit: 0.1 }); };
    pan(0.02, 2.5, 0.46, 2.3, 7); pan(-0.02, 2.5, -0.37, 2.32, 7);
    const sheet = (w, h, x, y, rz, col) => { m.put(face(w, h), P, col, { at: [x, y, 0.031], rot: [0, 0, rz], ao: 0, jit: 0.03 }); m.put(face(0.03, 0.03), P, 0x2c2e31, { at: [x, y + h / 2 - 0.035, 0.034], ao: 0, jit: 0 }); };
    const ink = (w, h, x, y, rz) => m.put(face(w, h), P, INK, { at: [x, y, 0.033], rot: [0, 0, rz], ao: 0, jit: 0.02 });
    sheet(0.42, 0.56, -0.58, 1.55, 0.05, PAPER); ink(0.22, 0.26, -0.577, 1.6, 0.05);                    // avis de recherche : le portrait
    for (let k = 0; k < 3; k++) ink(0.3 - k * 0.05, 0.022, -0.59, 1.39 - k * 0.05, 0.05);
    sheet(0.36, 0.44, -0.08, 1.6, -0.07, PAPER2); m.put(new THREE.CircleGeometry(0.05, 8), P, WAX, { at: [-0.06, 1.45, 0.035], ao: 0 }); // prime au sceau rouge
    for (let k = 0; k < 4; k++) ink(0.26, 0.018, -0.085 + k * 0.004, 1.7 - k * 0.055, -0.07);
    sheet(0.52, 0.38, 0.52, 1.66, 0.03, PAPER); for (let c = 0; c < 2; c++) for (let k = 0; k < 6; k++) ink(0.2, 0.014, 0.4 + c * 0.24, 1.76 - k * 0.045, 0.03); // gazette en colonnes
    sheet(0.3, 0.26, 0.2, 1.2, -0.12, PAPER2); sheet(0.26, 0.3, 0.66, 1.22, 0.09, PAPER); sheet(0.22, 0.2, -0.5, 1.12, 0.15, PAPER2);
    m.mat(P, { double: true }); m.put(face(0.16, 0.2), P, PAPER2, { at: [-0.82, 1.18, 0.06], rot: [0.4, 0.3, 0.6], ao: 0 }); // un coin d'avis arraché qui pend
    m.sock('use', [0, 0, 0.95], 180).sock('perch', [0, 2.5, 0], 0);
  } },

  // Corde à linge haute : deux poteaux à traverse, deux cordes tendues au-dessus des têtes (on passe dessous sans rien toucher), linge
  // dans son nœud de toile. La drisse descend au taquet du poteau +X : c'est là qu'on amène la corde pour étendre. Chevilles
  // traversantes tous les 0,55 m : on grimpe aux poteaux par les bouts.
  laundry_line: { spec: { fit: [3.75, 0.5], h: [2.6, 2.85], tris: 473, nodes: ['cloth'], socks: ['use'] }, build(m) {
    const W = 'wood_post', C = 'cloth_laundry', X = 1.7, yl = (x) => 2.5 + 0.12 * (x / X) ** 2; m.mat(C, { double: true, rough: 0.95 });
    for (const s of [-1, 1]) {
      B(m, W, DARK, [0.11, 2.72, 0.11], [s * X, 1.36, 0]); m.put(cone(0.085, 0.08, 4), W, DARK, { at: [s * X, 2.76, 0], rot: [0, Math.PI / 4, 0], ao: 0 });
      B(m, W, OLD, [0.07, 0.07, 0.52], [s * X, 2.6, 0], { ao: 0 });                             // traverse : une corde à chaque bout
      for (const y of [0.55, 1.1, 1.65, 2.2]) B(m, W, OLD, [0.3, 0.045, 0.045], [s * X, y, 0]); // chevilles
    }
    for (const z of [-0.2, 0.2]) m.put(limb([[-X, 2.62, z], [0, 2.5, z], [X, 2.62, z]], 0.011, 0.011, 3), W, HEMP, { ao: 0, smooth: true });
    beam(m, W, HEMP, [X + 0.03, 2.6, 0.2], [X + 0.1, 1.13, 0.01], 0.02, 0.02, { ao: 0 });      // drisse jusqu'au taquet
    m.in('cloth', () => {
      const hang = (x, z, w, d, col) => { // un linge plié sur la corde : deux colonnes, deux rangs, le bas qui gondole ; jamais sous 1,86 m
        const xs = [x - w / 2, x, x + w / 2], R = [0, 0.5, 1].map((t) => xs.map((q, i) => [q + (t ? m.r(-0.015, 0.015) : 0), Math.max(1.86, yl(q) - d * t * (t === 1 ? m.r(0.9, 1) : 1)), z + (t ? (i - 1) * m.r(-0.03, 0.03) + m.r(-0.02, 0.02) : 0)])), T = [];
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) T.push([R[j + 1][i], R[j + 1][i + 1], R[j][i + 1]], [R[j + 1][i], R[j][i + 1], R[j][i]]);
        m.put(tris(T), C, tint(col, m.r(0.9, 1.1)), { ao: 0, jit: 0.07 });
      };
      hang(-1.08, 0.2, 0.72, 0.62, 0xa39a84); hang(-0.28, 0.2, 0.4, 0.52, 0x7a2f28); hang(0.3, 0.2, 0.17, 0.6, 0x8c8270); hang(0.5, 0.2, 0.17, 0.58, 0x8c8270); hang(1.06, 0.2, 0.46, 0.5, 0x34435c); // drap, cotte, chausses, toile bleue
      hang(-1.28, -0.2, 0.3, 0.4, 0x8a6a30); hang(-0.66, -0.2, 0.52, 0.58, 0x9a917c); hang(0.06, -0.2, 0.36, 0.46, 0x5c6648); hang(0.78, -0.2, 0.74, 0.6, 0xa8a08a);
    }, [0, 2.0, 0]);
    m.sock('use', [X, 0, 0.6], 180);
  } },

  // Meule de foin : tas en ruche serré par trois liens de paille tordue (prises à 0,55, 1,1 et 1,6 m sur tout le tour), perche au
  // centre, échelle de perches appuyée en façade (+Z, un barreau tous les 0,3 m). On se tient au sommet, la main à la perche.
  haystack: { spec: { fit: [1.9, 1.9], h: [2.1, 2.45], tris: 475, socks: ['perch'] }, build(m) {
    const Y = 'straw_hay', W = 'wood_ladder', zc = -0.09, P = [[0.78, 0], [0.8, 0.25], [0.77, 0.6], [0.69, 1.1], [0.55, 1.55], [0.37, 1.9], [0.24, 2.08], [0, 2.14]];
    m.put(lathe(P, 12), Y, HAY, { at: [0, 0, zc], smooth: true, jit: 0.13, ao: 0.4 });
    for (const y of [0.55, 1.1, 1.6]) { const r = radius(P, y); m.put(lathe([[r - 0.01, y - 0.06], [r + 0.065, y], [r - 0.02, y + 0.055]], 12), Y, tint(HAY, 0.66), { at: [0, 0, zc], smooth: true, jit: 0.1, ao: 0.2 }); } // liens
    rod(m, W, DARK, [0, 1.9, zc], [0, 2.36, zc], 0.03, 0.022, 5, { ao: 0 });                    // perche de la meule
    const zl = (y) => 0.915 - 0.23 * y;                                                       // échelle : pied à 0,93 m, appuyée sur les liens
    for (const x of [-0.19, 0.19]) rod(m, W, OAK, [x, 0, zl(0)], [x, 2.02, zl(2.02)], 0.03, 0.024, 5);
    for (let k = 1; k <= 6; k++) B(m, W, PALE, [0.44, 0.04, 0.04], [0, k * 0.3, zl(k * 0.3)], { rot: [-0.23, 0, 0] });
    m.sock('perch', [0.12, 2.13, zc + 0.08], 0);
  } },

  // Tas de bois : bûches empilées en travers sur deux lambourdes, entre quatre piquets ; côté +X le tas est entamé : une marche à
  // 0,66 m (on s'y assoit), puis le dessus à 1,03 m.
  woodpile: { spec: { fit: [1.9, 0.9], h: [1.05, 1.3], tris: 643, socks: ['perch', 'sit'] }, build(m) {
    const W = 'wood_log', px = 0.215, py = 0.186, y0 = 0.185, Lz = 0.4;
    for (const z of [-0.24, 0.24]) m.put(cyl(0.04, 0.045, 1.76, 6, true), W, BARK, { at: [0, 0.042, z], rot: [0, 0, H], smooth: true });
    B(m, W, 0x1d1610, [0.84, 0.8, 0.74], [-0.43, 0.49, 0], { ao: 0, jit: 0.02 }); B(m, W, 0x1d1610, [0.84, 0.44, 0.74], [0.43, 0.31, 0], { ao: 0, jit: 0.02 }); // le cœur du tas, dans l'ombre
    const row = (r) => (r > 2 ? (r & 1 ? [-0.645, -0.43, -0.215, 0] : [-0.7525, -0.5375, -0.3225, -0.1075]) : r & 1 ? [-0.645, -0.43, -0.215, 0, 0.215, 0.43, 0.645] : [-0.7525, -0.5375, -0.3225, -0.1075, 0.1075, 0.3225, 0.5375, 0.7525]);
    for (let r = 0; r < 5; r++) { const X = row(r);
      X.forEach((x, i) => {
        const rr = m.r(0.094, 0.107), y = y0 + r * py + m.r(-0.006, 0.006), zf = Lz + m.r(-0.03, 0.02), zb = Lz + m.r(-0.03, 0.02), bark = tint(BARK, m.r(0.8, 1.25)), top = r >= 3 || (x > 0.05 && r >= 1);
        for (const [z, a] of [[zf, H], [-zb, -H]]) m.put(fan(rr, 6), W, tint(PALE, m.r(0.78, 1.15)), { at: [x, y, z], rot: [a, 0, 0], jit: 0.08, ao: 0.2 }); // les bouts sciés
        if (top || i === 0 || i === X.length - 1) m.put(cyl(rr, rr, zf + zb, 6, true), W, bark, { at: [x, y, (zf - zb) / 2], rot: [H, 0, 0], smooth: true, jit: 0.1 });
      }); }
    for (const z of [-0.3, 0.3]) { B(m, W, DARK, [0.07, 1.12, 0.07], [-0.915, 0.56, z]); B(m, W, DARK, [0.07, 0.7, 0.07], [0.915, 0.35, z]); } // piquets
    m.sock('perch', [-0.43, 1.03, 0], 0).sock('sit', [0.43, 0.66, 0.1], 0);
  } }
};
