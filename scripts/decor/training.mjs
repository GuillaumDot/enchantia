// scripts/decor/training.mjs — De quoi s'exercer : le mannequin de paille (coups de près) et la cible sur chevalet (arcs, frondes).
// Construits par le héros et par les habitants (building.MOD « dummy », « target ») ; la place d'armes et les repaires en ont dès le départ.
// Façade vers +Z : c'est de là qu'on frappe et qu'on tire (sock_use). Le nœud « Pivot_Body » (mannequin) et « Pivot_Butt » (cible) balance
// sous le coup (train_fx.js). Compacts : 1 case. Les bras du mannequin sont une perche : on y grimpe, on ne tient pas debout dessus.
import { THREE, box, cyl, cone, lathe, limb } from './kit.mjs';

const H = Math.PI / 2, TAU = Math.PI * 2;
const OAK = 0x5e4430, DARK = 0x38281b, OLD = 0x6b5843, PALE = 0x86704a, HAY = 0x7d7040, HAY_D = 0x584e2a, HEMP = 0x6e6044, SACK = 0x7a6a50, SACK_D = 0x5c4f3a, IRON = 0x565a60, RED = 0x7a2420, IVORY = 0x9a917c;
const tint = (c, k) => (Math.min(255, Math.round(((c >> 16) & 255) * k)) << 16) | (Math.min(255, Math.round(((c >> 8) & 255) * k)) << 8) | Math.min(255, Math.round((c & 255) * k));
const B = (m, mat, col, s, at, o = {}) => m.put(box(s[0], s[1], s[2]), mat, col, { at, ...o });

// Une touffe de paille qui dépasse (manche, cou, taille) : brins courts en couronne autour d'un axe.
function tuft(m, at, r, len, n, dir) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + m.r(-0.2, 0.2), c = Math.cos(a) * r, s = Math.sin(a) * r, l = len * m.r(0.7, 1.15);
    const p = dir === 'x' ? [at[0], at[1] + c, at[2] + s] : [at[0] + c, at[1], at[2] + s], sg = dir === 'x' ? Math.sign(at[0]) : -1;
    m.put(cone(0.016, l, 3), 'straw_dummy', tint(HAY, m.r(0.75, 1.2)), { at: dir === 'x' ? [p[0] + sg * l / 2, p[1], p[2]] : [p[0], p[1] - l / 2, p[2]], rot: dir === 'x' ? [0, 0, -sg * H] : [Math.PI, 0, 0], ao: 0 });
  }
}

export const MODELS = {
  // Mannequin : poteau planté dans un pied en croix calé de deux jambes de force ; un corps de toile bourré de paille, ficelé à la taille et au
  // cou, une perche en guise de bras, un sac pour la tête, un vieux bouclier rond pendu au bras gauche. Des entailles rouges disent où frapper.
  prop_dummy: { spec: { fit: [1.42, 0.78], h: [1.82, 1.98], tris: 900, nodes: ['Pivot_Body'], socks: ['use'] }, build(m) {
    const W = 'wood_post', S = 'cloth_sack', Y = 'straw_dummy', R = 'rope_lash';
    B(m, W, DARK, [0.9, 0.09, 0.13], [0, 0.045, 0]); B(m, W, DARK, [0.13, 0.085, 0.74], [0, 0.047, 0]);                    // pied en croix
    for (const s of [-1, 1]) B(m, W, OLD, [0.06, 0.52, 0.06], [s * 0.2, 0.27, 0], { rot: [0, 0, s * 0.66], ao: 0.1 });     // jambes de force
    m.put(cyl(0.05, 0.06, 0.72, 7), W, OAK, { at: [0, 0.42, 0], smooth: true });
    m.in('Pivot_Body', () => {
      const at = (yy) => yy; // coordonnées du modèle ; le pivot du nœud est au bas du corps : il balance sur son poteau
      m.put(lathe([[0, at(0.74)], [0.13, at(0.76)], [0.185, at(0.86)], [0.165, at(0.98)], [0.205, at(1.14)], [0.225, at(1.3)], [0.18, at(1.42)], [0.075, at(1.48)], [0, at(1.485)]], 10), S, SACK, { smooth: true, jit: 0.07, ao: 0.3 });
      m.put(cyl(0.18, 0.176, 0.05, 10, true), R, HEMP, { at: [0, at(0.98), 0], smooth: true, ao: 0 });                     // la ficelle à la taille
      m.put(lathe([[0, at(1.47)], [0.075, at(1.49)], [0.125, at(1.58)], [0.13, at(1.68)], [0.09, at(1.78)], [0.03, at(1.815)], [0.045, at(1.87)], [0, at(1.875)]], 9), S, tint(SACK, 1.12), { smooth: true, jit: 0.07, ao: 0.2 }); // la tête, nouée en haut
      m.put(cyl(0.082, 0.082, 0.045, 9, true), R, HEMP, { at: [0, at(1.485), 0], smooth: true, ao: 0 });
      m.put(cyl(0.033, 0.04, 1.3, 6), W, OLD, { at: [0, at(1.33), 0], rot: [0, 0, H], smooth: true, ao: 0 });               // la perche des bras
      for (const s of [-1, 1]) { m.put(cyl(0.062, 0.088, 0.34, 8), S, tint(SACK, 0.93), { at: [s * 0.36, at(1.33), 0], rot: [0, 0, s * H], smooth: true, jit: 0.07, ao: 0.1 }); tuft(m, [s * 0.52, at(1.33), 0], 0.045, 0.12, 7, 'x'); }
      tuft(m, [0, at(0.77), 0], 0.12, 0.14, 11, 'y');
      // vieux bouclier rond pendu au bras gauche du mannequin (à droite pour qui le frappe)
      m.put(cyl(0.2, 0.2, 0.03, 12), W, tint(OAK, 1.1), { at: [-0.47, at(1.24), 0.075], rot: [H, 0, 0.08], ao: 0, jit: 0.1 });
      m.put(cyl(0.206, 0.206, 0.036, 12, true), 'iron_rim', IRON, { at: [-0.47, at(1.24), 0.075], rot: [H, 0, 0.08], ao: 0 });
      m.put(new THREE.SphereGeometry(0.052, 8, 4, 0, TAU, 0, H), 'iron_rim', IRON, { at: [-0.47, at(1.24), 0.09], rot: [H, 0, 0], smooth: true, ao: 0 });
      // la toile fendue par les coups, la paille dessous
      const cut = (x, yy, z, L, rz) => { B(m, Y, HAY, [L, 0.03, 0.02], [x, at(yy), z], { rot: [0, 0, rz], ao: 0, jit: 0.2 }); B(m, S, SACK_D, [L * 1.05, 0.012, 0.024], [x, at(yy) + 0.02, z], { rot: [0, 0, rz], ao: 0 }); };
      cut(0.02, 1.27, 0.219, 0.2, 0.55); cut(-0.04, 1.13, 0.202, 0.16, -0.4); cut(0.02, 1.66, 0.126, 0.1, 0.25);
      for (const [x, yy, z, r] of [[0, 1.345, 0.212, 0.026], [0.012, 0.9, 0.176, 0.024]]) m.put(new THREE.CircleGeometry(r, 7), S, RED, { at: [x, at(yy), z + 0.012], ao: 0, jit: 0.05 }); // cœur, ventre : marqués à l'ocre
    }, [0, 0.62, 0]);
    m.sock('use', [0, 0, 1.0], 180);
  } },

  // Cible : une galette de paille tressée (0,96 m) sur un chevalet à trois jambes, cercles peints à l'ocre, trois flèches oubliées dedans.
  prop_target: { spec: { fit: [1.14, 1.3], h: [1.72, 1.95], tris: 1000, nodes: ['Pivot_Butt'], socks: ['use'] }, build(m) {
    const W = 'wood_post', Y = 'straw_butt', P = 'cloth_paint', R = 'rope_lash';
    const leg = (a, b, r0, r1) => m.put(limb([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], r0, r1, 6), W, OAK, { smooth: true, ao: 0.2 });
    for (const s of [-1, 1]) leg([s * 0.46, 0, 0.1], [s * 0.06, 1.84, -0.07], 0.042, 0.032);                              // deux jambes devant, une derrière
    leg([0, 0, -0.52], [0, 1.78, -0.1], 0.042, 0.032);
    m.put(cyl(0.075, 0.075, 0.14, 7, true), R, HEMP, { at: [0, 1.74, -0.085], smooth: true, ao: 0 });
    m.put(cyl(0.03, 0.03, 0.9, 6), W, OLD, { at: [0, 0.52, 0.08], rot: [0, 0, H], smooth: true, ao: 0 });                 // la traverse où pose la galette
    m.in('Pivot_Butt', () => {
      const Y0 = 1.05, Z = 0.165;
      const ring = (r0, r1, z, col, mat = P) => m.put(new THREE.RingGeometry(r0, r1, 20), mat, col, { at: [0, Y0, z], ao: 0, jit: 0.05 });
      m.put(cyl(0.48, 0.46, 0.17, 20), Y, HAY, { at: [0, Y0, 0.08], rot: [H, 0, 0], jit: 0.12, ao: 0.1 });
      for (const r of [0.4, 0.27, 0.13]) m.put(new THREE.TorusGeometry(r, 0.018, 3, 16), Y, HAY_D, { at: [0, Y0, Z], ao: 0, jit: 0.1 });       // les tresses
      ring(0.29, 0.385, Z + 0.004, IVORY); ring(0.15, 0.25, Z + 0.004, RED); m.put(new THREE.CircleGeometry(0.115, 14), P, IVORY, { at: [0, Y0, Z + 0.004], ao: 0 }); m.put(new THREE.CircleGeometry(0.045, 10), P, RED, { at: [0, Y0, Z + 0.008], ao: 0 });
      for (let k = 0; k < 4; k++) { const a = k * H + 0.78; m.put(cyl(0.02, 0.02, 0.2, 5), R, HEMP, { at: [Math.cos(a) * 0.475, Y0 + Math.sin(a) * 0.475, 0.08], rot: [H, 0, 0], ao: 0 }); }
      const arrow = (x, y, rx, ry) => { const q = new THREE.Euler(rx, ry, 0), d = new THREE.Vector3(0, 0, 1).applyEuler(q), L = 0.42, p = (u) => [x + d.x * u, Y0 + y + d.y * u, Z + d.z * u];
        m.put(cyl(0.008, 0.008, L, 4), W, PALE, { at: p(L / 2 - 0.05), rot: [rx + H, 0, -ry], ao: 0 });
        for (const f of [0, H]) B(m, P, IVORY, [0.055, 0.004, 0.11], p(L - 0.12), { rot: [rx, ry, f], ao: 0 }); };
      arrow(0.07, 0.05, 0.08, 0.1); arrow(-0.2, -0.13, 0.05, -0.12); arrow(0.12, -0.26, 0.12, 0.05);
    }, [0, 0.6, 0.08]);
    m.sock('use', [0, 0, 1.3], 180);
  } }
};
