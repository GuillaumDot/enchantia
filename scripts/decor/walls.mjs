// scripts/decor/walls.mjs — Fortifications et pièces bâties : courtine de pierre à escalier, porterie, palissade, mur et toit du
// bâtisseur, herse, battant de porte, tablier de pont, clôture, chevaux de frise, bannière, trône. Chaque pièce REMPLIT ce que la
// simulation ferme (une case de rempart = 2 m : mur, parapet, chemin de ronde, escalier ou banquette de terre) et dit par sa forme
// comment on l'aborde : côté des champs raide (une ligne de prises tous les 1,0 à 1,4 m), côté du bourg facile (escalier, échelle,
// gradins), perchoir (sock_perch) sur le chemin de ronde. Les fortifications sont écrites façade +Z vers les champs, puis tournées
// d'un demi-tour (FIELD) : gfx_town, gate_frame et gfx_gate posent le +Z du modèle vers le bourg (rot = -a - π/2).
import { THREE, box, cyl, ball, lathe, tris, quad, limb } from './kit.mjs';

const PI = Math.PI, FIELD = -1; // -1 : les champs sont du côté -Z du modèle dans le jeu (mettre 1 si le code retourne ses pièces)
const tone = (hex, k) => (Math.min(255, Math.round(((hex >> 16) & 255) * k)) << 16) | (Math.min(255, Math.round(((hex >> 8) & 255) * k)) << 8) | Math.min(255, Math.round((hex & 255) * k));
const pick = (m, a) => a[Math.min(a.length - 1, (m.rnd() * a.length) | 0)];
const B = (m, mat, col, x0, x1, y0, y1, z0, z1, o = {}) => m.put(box(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)), mat, col, { at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], ...o });
function solid(T) { // triangles d'un solide convexe, tous tournés vers le dehors (vus du centre de ses sommets)
  const c = [0, 0, 0]; let n = 0; for (const t of T) for (const p of t) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; n++; }
  return tris(T.map(([a, b, d]) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    return N[0] * (a[0] - c[0] / n) + N[1] * (a[1] - c[1] / n) + N[2] * (a[2] - c[2] / n) < 0 ? [a, d, b] : [a, b, d]; }));
}
function extrude(poly, a, b, mk) { const T = [], n = poly.length, A = poly.map((p) => mk(p, a)), C = poly.map((p) => mk(p, b)); // polygone convexe tiré de a à b
  for (let i = 1; i < n - 1; i++) T.push([A[0], A[i], A[i + 1]], [C[0], C[i], C[i + 1]]);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; T.push([A[i], A[j], C[j]], [A[i], C[j], C[i]]); }
  return solid(T); }
const xpoly = (poly, x0, x1) => extrude(poly, x0, x1, (p, x) => [x, p[1], p[0]]); // profil [z, y] tiré le long de X
const zpoly = (poly, z0, z1) => extrude(poly, z0, z1, (p, z) => [p[0], p[1], z]); // profil [x, y] tiré le long de Z
const spike = (r, h, s = 4) => new THREE.ConeGeometry(r, h, s, 1, true); // pointe ouverte (pas de fond)

// Parement : un carreau par pierre, teinte propre, en assises à joints croisés ; le fond (âme du mur) fait les joints.
// plan 'z' : face tournée vers dir·Z à la cote w, u = x ; plan 'x' : face tournée vers dir·X, u = z.
function facing(m, mat, cols, plan, w, dir, u0, u1, y0, y1, o = {}) {
  const { h = 0.3, len = 0.36, gap = 0.02, proud = 0.012, lift = 0.004, skip = null, ao = 0.16, lo = 0.86, hi = 1.1 } = o, rows = Math.max(1, Math.round((y1 - y0) / h)), rh = (y1 - y0) / rows;
  for (let r = 0; r < rows; r++) {
    const ya = y0 + r * rh + gap / 2, yb = y0 + (r + 1) * rh - gap / 2; let u = u0, first = true;
    while (u < u1 - 0.03) {
      let ue = u + len * m.r(0.72, 1.3) * (first && (r & 1) ? 0.55 : 1); first = false; if (u1 - ue < len * 0.45) ue = u1;
      const ua = u + gap / 2, ub = ue - gap / 2, d = w + dir * (lift + (m.rnd() < 0.22 ? proud : 0)), col = tone(pick(m, cols), m.r(lo, hi)); u = ue;
      if (skip && skip(ua, ub, ya, yb)) continue;
      const P = plan === 'z' ? [[ua, ya, d], [ub, ya, d], [ub, yb, d], [ua, yb, d]] : [[d, ya, ub], [d, ya, ua], [d, yb, ua], [d, yb, ub]];
      if (dir < 0) P.reverse(); m.put(quad(...P), mat, col, { jit: 0, ao });
    }
  }
}
// Parement de rempart pensé pour l'étirement x2,05 du jeu : pierres de 0,19 à 0,25 m en X, joints de 4 cm en Y et 2 cm en X.
// Pas de joint au bord (la pierre du bord continue celle du pan voisin), une assise affaissée de 5 cm, deux pierres saillantes,
// une pierre claire et une sombre toutes les huit environ, mousse 0x3e4a2f sur les dessus. ruin : pierres manquantes.
const MOSS = 0x3e4a2f;
function facingR(m, mat, cols, plan, w, dir, u0, u1, y0, y1, o = {}) {
  const { h = 0.3, len = 0.215, gx = 0.02, gy = 0.04, lift = 0.004, proud = 0.012, ao = 0.16, skip = null, ruin = 0, sagRow = -1, top = false, moss = 0.0 } = o;
  const rows = Math.max(1, Math.round((y1 - y0) / h)), rh = (y1 - y0) / rows; let k = 0;
  const quadP = (ua, ub, ya, yb, d) => plan === 'z' ? [[ua, ya, d], [ub, ya, d], [ub, yb, d], [ua, yb, d]] : [[d, ya, ub], [d, ya, ua], [d, yb, ua], [d, yb, ub]];
  for (let r = 0; r < rows; r++) {
    let ya = y0 + r * rh + gy / 2, yb = y0 + (r + 1) * rh - gy / 2;
    if (r === sagRow) { ya -= 0.05; yb -= 0.05; }
    // découpe : pierres de len, bords u0 et u1 au milieu d'une pierre
    const cuts = [u0]; let u = u0 + len * m.r(0.45, 0.6);
    while (u < u1 - len * 0.45) { cuts.push(u); u += len * m.r(0.9, 1.16); }
    cuts.push(u1);
    if ((r & 1) && cuts.length > 3) { const off = len * 0.5; for (let i = 1; i < cuts.length - 1; i++) cuts[i] = Math.min(u1 - 0.04, cuts[i] + off); }
    for (let i = 0; i < cuts.length - 1; i++) {
      const edge = i === 0 || i === cuts.length - 2;
      const ua = cuts[i] + (i === 0 ? 0 : gx / 2), ub = cuts[i + 1] - (i === cuts.length - 2 ? 0 : gx / 2);
      k++;
      let col = tone(pick(m, cols), m.r(0.9, 1.06));
      if (k % 8 === 3) col = tone(col, 1.22); else if (k % 8 === 6) col = tone(col, 0.78);
      const out = (k % 11 === 4 || k % 11 === 9) ? 0.035 : (m.rnd() < 0.2 ? proud : 0);
      const d = w + dir * (lift + out);
      if (skip && skip(ua, ub, ya, yb)) continue;
      if (ruin && !edge && m.rnd() < ruin) continue;
      const P = quadP(ua, ub, ya, yb, d); if (dir < 0) P.reverse(); m.put(quad(...P), mat, col, { jit: 0, ao });
      if (top && r === rows - 1 && m.rnd() < moss) { // mousse sur le dessus : bande posée sur la pierre, débordant vers l'intérieur
        const M = plan === 'z' ? [[ua, yb, d], [ub, yb, d], [ub, yb, d - dir * 0.12], [ua, yb, d - dir * 0.12]] : [[d, yb, ub], [d, yb, ua], [d - dir * 0.12, yb, ua], [d - dir * 0.12, yb, ub]];
        m.put(quad(...M), mat, MOSS, { jit: 0, ao: 0 });
      }
    }
  }
}
function paving(m, mat, cols, y, x0, x1, z0, z1, nx, nz, gap = 0.02) { // dallage : carreaux tournés vers le haut
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const xa = x0 + (x1 - x0) * i / nx + gap / 2, xb = x0 + (x1 - x0) * (i + 1) / nx - gap / 2, za = z0 + (z1 - z0) * j / nz + gap / 2, zb = z0 + (z1 - z0) * (j + 1) / nz - gap / 2;
    m.put(quad([xa, y, zb], [xb, y, zb], [xb, y, za], [xa, y, za]), mat, tone(pick(m, cols), m.r(0.9, 1.1)), { jit: 0, ao: 0 });
  }
}
function turn(m) { // demi-tour autour de Y : la façade écrite vers +Z regarde les champs du jeu (-Z)
  if (FIELD > 0) return;
  for (const [, nd] of m.nodes) { nd.at = [-nd.at[0], nd.at[1], -nd.at[2]]; for (const p of nd.parts) for (const A of [p.P, p.N]) for (let i = 0; i < A.length; i += 3) { A[i] = -A[i]; A[i + 2] = -A[i + 2]; } }
  for (const s of m.socks) { s.at = [-s.at[0], s.at[1], -s.at[2]]; s.yaw = ((s.yaw + 360) % 360) - 180; }
}

// Teintes (sRGB, avant le x0,55 du jeu) calées sur les anciens modèles : pierre de château froide, moellon chaud, bois sombre.
const ASH = [0x6f7279, 0x686b72, 0x787a80, 0x60646b, 0x6e7070], ASH_CORE = 0x34363b, ASH_DARK = 0x55585e, ASH_LIGHT = 0x84868b, VOID = 0x0b0c0e;
const RUB = [0x66614f, 0x57554a, 0x6d6857, 0x4c4d43, 0x5f584a, 0x545a48], RUB_CORE = 0x36342d, COPE = 0x6a675b;
const LOG = [0x614429, 0x563d25, 0x6b4a2e, 0x4d3620], CUT = 0x5e452b, TIMBER = 0x443223, PLANK = [0x5a4130, 0x513b2b, 0x644634, 0x4a3527], EARTH = 0x3a3027, ROPE = 0x5e5238, IRON = 0x8c8881, RUST = 0x6d5140;

export const MODELS = {
  // Courtine : pan de 2,04 m (étiré x 2,05 = deux cases) épais de 1,8 m. Champs : talus, parement lisse, une ligne de pierres
  // saillantes à 1,3 m (archère, boutisses), parapet en encorbellement. Bourg : escalier de 9 marches le long du mur jusqu'au
  // chemin de ronde (2,3 m), palier en contrefort au bout. On se tient sur le chemin de ronde (sock_perch).
  castle_wall_z5: { spec: { fit: [2.06, 1.86], h: [3.4, 3.5], tris: 1456, socks: ['perch'] }, build(m) {
    const S = 'stone_castle', D = 'stone_castle_dark', L = 1.02, ZO = 0.72, ZI = -0.36, ZS = -0.92, WALK = 2.3, PI0 = 0.46, PO = 0.8, N = 9, RUN = 0.18, RISE = WALK / N, X0 = -0.82;
    const stair = (x) => (x < X0 ? 0 : x >= X0 + N * RUN ? WALK : (Math.floor((x - X0) / RUN + 1e-6) + 1) * RISE);
    m.put(xpoly([[ZO, 0], [0.88, 0], [ZO, 0.5]], -L, L), D, ASH_DARK, { jit: 0.04 }); // talus
    B(m, D, ASH_CORE, -L, L, 0, WALK, ZI, ZO, { jit: 0.03 }); // âme du mur
    facingR(m, S, ASH, 'z', ZO, 1, -L, L, 0.5, 2.0, { h: 0.3, sagRow: 2, ruin: 0.06 });
    for (const x of [-0.62, 0.05, 0.72]) B(m, S, ASH_LIGHT, x - 0.17, x + 0.17, 1.17, 1.3, ZO, ZO + 0.09, { ao: 0 }); // boutisses usées et appui de l'archère : la ligne de prises
    m.put(quad([0.015, 1.34, ZO + 0.02], [0.085, 1.34, ZO + 0.02], [0.085, 1.96, ZO + 0.02], [0.015, 1.96, ZO + 0.02]), D, VOID, { jit: 0, ao: 0 }); // archère
    for (const [x, y] of [[-0.86, 0.86], [-0.3, 0.86], [0.44, 0.86], [0.92, 0.86], [-0.86, 1.76], [-0.3, 1.76], [0.44, 1.76], [0.92, 1.76]]) m.put(quad([x - 0.05, y, ZO + 0.02], [x + 0.05, y, ZO + 0.02], [x + 0.05, y + 0.1, ZO + 0.02], [x - 0.05, y + 0.1, ZO + 0.02]), D, VOID, { jit: 0, ao: 0 }); // trous de boulin
    for (let i = 0; i < 6; i++) { const x = -0.85 + i * 0.34; m.put(xpoly([[ZO, 1.98], [PO, 2.12], [PO, 2.2], [ZO, 2.2]], x - 0.07, x + 0.07), D, ASH_DARK, { ao: 0 }); } // corbeaux sous le parapet
    B(m, D, ASH_DARK, -L, L, 2.2, WALK, PI0, PO + 0.02, { ao: 0 }); // bandeau
    B(m, D, ASH_CORE, -L, L, WALK, 2.95, PI0, PO, { ao: 0 }); // parapet
    facingR(m, S, ASH, 'z', PO, 1, -L, L, WALK, 2.95, { h: 0.33, ao: 0, top: true, moss: 0.6, ruin: 0.05 }); facingR(m, S, ASH, 'z', PI0, -1, -L, L, WALK, 2.95, { h: 0.33, ao: 0, ruin: 0.05 });
    [-0.765, -0.255, 0.255, 0.765].forEach((x, i) => { const hb = i === 2 ? 3.2 : 3.39; B(m, S, i === 2 ? tone(pick(m, ASH), 1.2) : pick(m, ASH), x - 0.115, x + 0.115, 2.95, hb, PI0, PO, { ao: 0, jit: 0.04 }); B(m, S, ASH_LIGHT, x - 0.125, x + 0.125, hb, hb + 0.06, PI0 - 0.02, PO + 0.02, { ao: 0, jit: 0.03 }); if (i !== 2) B(m, S, MOSS, x - 0.1, x + 0.1, hb + 0.06, hb + 0.066, PI0 + 0.02, PO - 0.02, { ao: 0 }); }); // 4 merlons de 0,23 m, un rompu, mousse sur les coiffes
    paving(m, S, ASH, 2.954, -L, L, PI0, PO, 5, 1); paving(m, S, [ASH_LIGHT, 0x4f5156, 0x5b5c5f], WALK + 0.004, -L, L, ZI, PI0, 5, 2); // dessus du parapet, dalles du chemin de ronde
    B(m, D, ASH_DARK, -L, L, 2.2, WALK, ZI - 0.05, ZI + 0.06, { ao: 0 }); // rive du chemin de ronde
    facingR(m, S, ASH, 'z', ZI, -1, -L, L, 0, 2.2, { h: 0.275, skip: (ua, ub, ya, yb) => yb <= stair(ua) + 0.01, ruin: 0.05 });
    for (let i = 0; i < N; i++) { // escalier plein, contre le mur
      const x = X0 + i * RUN, h = (i + 1) * RISE; B(m, D, ASH_CORE, x, x + RUN, 0, h, ZS, ZI, { jit: 0.03 });
      facing(m, S, ASH, 'z', ZS, -1, x, x + RUN, 0, h, { h: RISE, len: 1 }); m.put(quad([x + 0.01, h + 0.004, ZI], [x + RUN - 0.01, h + 0.004, ZI], [x + RUN - 0.01, h + 0.004, ZS], [x + 0.01, h + 0.004, ZS]), S, tone(ASH_LIGHT, m.r(0.92, 1.08)), { jit: 0, ao: 0 });
    }
    B(m, D, ASH_CORE, X0 + N * RUN, L, 0, WALK, ZS, ZI, { jit: 0.03 }); // palier en contrefort
    facing(m, S, ASH, 'z', ZS, -1, X0 + N * RUN, L, 0, WALK, { h: RISE, len: 1 }); facing(m, S, ASH, 'x', L, 1, ZS, ZI, 0, WALK, { h: RISE, len: 0.3 }); facing(m, S, ASH, 'x', X0, -1, ZS, ZI, 0, RISE, { h: RISE, len: 0.3 });
    paving(m, S, [ASH_LIGHT], WALK + 0.004, X0 + N * RUN, L, ZS, ZI, 1, 1);
    m.sock('perch', [0, WALK, 0.05]); turn(m);
  } },

  // Palissade : rang de pieux appointés liés par deux lisses côté champs (la prise, à 1,3 m), banquette de terre à trois gradins
  // retenus par des rondins côté bourg, caillebotis de tir en haut (1,36 m) où l'on se tient. 1,6 m d'épaisseur au pied.
  wall_wood: { spec: { fit: [2.06, 1.68], h: [2.95, 3.05], tris: 730, socks: ['perch'] }, build(m) {
    const W = 'wood_log', E = 'earth_bank', R = 'rope_lash', L = 1.02, ZL = 0.6, n = 8;
    for (let i = 0; i < n; i++) {
      const x = -L + (2 * L / n) * (i + 0.5), r = m.r(0.128, 0.142), h = i === 2 ? 3 : m.r(2.7, 2.97), tip = m.r(0.32, 0.4), col = tone(pick(m, LOG), m.r(0.9, 1.1)), a = m.r(0, 1);
      m.put(cyl(r * 0.92, r * 1.06, h - tip, 6, true), W, col, { at: [x, (h - tip) / 2, ZL], rot: [0, a, 0], smooth: true, jit: 0.08, ao: 0.2 });
      m.put(spike(r * 0.92, tip, 6), W, tone(CUT, m.r(0.9, 1.1)), { at: [x, h - tip / 2, ZL], rot: [0, a, 0], jit: 0.08, ao: 0 });
    }
    for (const y of [1.25, 2.45]) { m.put(cyl(0.05, 0.05, 2 * L, 6, true), W, TIMBER, { at: [0, y, ZL + 0.175], rot: [0, 0, PI / 2], smooth: true, ao: 0 }); for (const x of [-0.765, -0.255, 0.255, 0.765]) B(m, R, ROPE, x - 0.03, x + 0.03, y - 0.065, y + 0.065, ZL + 0.1, ZL + 0.235, { ao: 0 }); } // lisses liées
    const T = [[-0.05, 0.5, 1.32], [-0.35, -0.05, 0.9], [-0.62, -0.35, 0.45]]; // gradins de terre [z0, z1, dessus]
    for (const [z0, z1, y] of T) {
      B(m, E, tone(EARTH, m.r(0.94, 1.06)), -L, L, 0, y, z0, z1, { jit: 0.07, ao: 0.2 });
      m.put(cyl(0.065, 0.065, 2 * L, 6, true), W, tone(pick(m, LOG), 0.92), { at: [0, y - 0.04, z0 - 0.025], rot: [0, 0, PI / 2], smooth: true, ao: 0.1 }); // rondin de retenue
      for (const x of [-0.6, 0.5]) B(m, W, TIMBER, x - 0.035, x + 0.035, 0, y + 0.06, z0 - 0.125, z0 - 0.06, { ao: 0.2 }); // piquets
    }
    m.put(xpoly([[-0.62, 0], [-0.78, 0], [-0.62, 0.2]], -L, L), E, EARTH, { jit: 0.07 }); // pied de la banquette
    for (const [z0, z1] of [[0.0, 0.2], [0.23, 0.44]]) B(m, W, pick(m, PLANK), -L, L, 1.32, 1.36, z0, z1, { ao: 0, jit: 0.05 }); // caillebotis du pas de tir
    m.sock('perch', [0, 1.36, 0.22]); turn(m);
  } },

  // Mur de moellons du bâtisseur : une case, 0,8 m d'épaisseur avec ses boutisses. Soubassement, quatre boutisses en escalier
  // sur chaque face (une prise tous les 0,6 m), chaperon de dalles plates où l'on tient debout (3 m).
  wall_stone: { spec: { fit: [2.08, 0.82], h: [2.97, 3.05], tris: 888, socks: ['perch'] }, build(m) {
    const S = 'stone_rubble', C = 'stone_coping', L = 1.03, Z = 0.3;
    B(m, S, RUB_CORE, -L, L, 0, 2.86, -Z, Z, { jit: 0.03 }); B(m, S, tone(RUB_CORE, 1.25), -L, L, 0, 0.3, -Z - 0.07, Z + 0.07, { jit: 0.05 }); // âme, soubassement
    for (const d of [1, -1]) {
      facing(m, S, RUB, 'z', d * (Z + 0.07), d, -L, L, 0, 0.3, { h: 0.3, len: 0.52, proud: 0.006 });
      facing(m, S, RUB, 'z', d * Z, d, -L, L, 0.3, 2.86, { h: 0.26, len: 0.3, proud: 0.022, lo: 0.8, hi: 1.14 });
      [0.65, 1.25, 1.85, 2.45].forEach((y, i) => { const x = d * (-0.75 + i * 0.5); B(m, C, tone(COPE, m.r(0.9, 1.05)), x - 0.19, x + 0.19, y - 0.12, y, d * (Z - 0.02), d * (Z + 0.1), { ao: 0, jit: 0.04 }); }); // boutisses : marches
    }
    for (const d of [1, -1]) facing(m, S, RUB, 'x', d * L, d, -Z, Z, 0.3, 2.86, { h: 0.26, len: 0.3, lift: 0.002, proud: 0 });
    for (let i = 0; i < 4; i++) { const x0 = -L + i * 0.515, t = m.r(-0.02, 0); B(m, C, tone(COPE, m.r(0.9, 1.08)), x0 + 0.008, x0 + 0.507, 2.86, (i === 1 ? 3 : 3 + t) - 0, -Z - 0.07 - m.r(0, 0.03), Z + 0.07 + m.r(0, 0.03), { ao: 0, jit: 0.04 }); } // chaperon
    m.sock('perch', [0, 3, 0]);
  } },

  // Toit du bâtisseur : un module d'appentis sur une case (égout à Y = 0 vers +Z, posé à 3 m). Deux fermes (entrait, poteau,
  // chevron), six rangs d'ardoises qui se recouvrent (chaque rive d'ardoise est une prise), faîtière. On s'y tient au-dessus de l'égout.
  roof: { spec: { fit: [2.02, 2.54], h: [1.3, 1.36], tris: 646, socks: ['perch'] }, build(m) {
    const W = 'wood_rafter', S = 'slate_roof', RUN = 2.44, RISE = 1.12, th = Math.atan2(RISE, RUN), SL = Math.hypot(RUN, RISE), E = [0.12, 1.22], c = Math.cos(th), s = Math.sin(th);
    const at = (x, u, n) => [x, E[0] + u * s + n * c, E[1] - u * c + n * s]; // u le long de la pente depuis l'égout, n hors du toit
    for (const x of [-0.85, 0, 0.85]) m.put(box(0.08, 0.1, SL), W, pick(m, PLANK), { at: at(x, SL / 2, -0.05), rot: [th, 0, 0], ao: 0 }); // chevrons
    for (const x of [-0.85, 0.85]) { B(m, W, TIMBER, x - 0.045, x + 0.045, 0, 1.1, -1.15, -1.06, { ao: 0 }); B(m, W, TIMBER, x - 0.04, x + 0.04, 0, 0.08, -1.1, 1.0, { ao: 0 }); } // poteaux, entraits
    B(m, W, TIMBER, -1, 1, 0, 0.1, 0.98, 1.1, { ao: 0 }); B(m, W, TIMBER, -1, 1, 1.0, 1.1, -1.17, -1.05, { ao: 0 }); // sablières
    const NC = 6, ex = SL / NC, t = 0.03, SLATE = [0x3b3d3a, 0x34373a, 0x43443f, 0x2f3230, 0x3a3f36, 0x45474a];
    for (let k = 0; k < NC; k++) {
      const u0 = k * ex, len = Math.min(ex + 0.11, SL - u0), nn = 4 + (k & 1), d = Math.atan2(t, len);
      for (let i = 0; i < nn; i++) { const w = 2 / nn, x = -1 + w * (i + 0.5); m.put(box(w - 0.014, t, len), S, tone(pick(m, SLATE), m.r(0.9, 1.1)), { at: at(x, u0 + len / 2, t * (k ? 1 : 0.6)), rot: [th - (k ? d : 0), 0, 0], ao: 0, jit: 0.04 }); }
    }
    B(m, S, 0x303335, -1, 1, 1.25, 1.34, -1.225, -1.07, { ao: 0, jit: 0.04 }); // faîtière
    m.sock('perch', [0, 0.46, 0.6]);
  } },

  // Herse : grille de fers plats (7 montants appointés, 5 traverses plus épaisses où l'on pose le pied tous les 0,53 m), tout
  // dans Pivot_Lift que le jeu hisse. Rivets aux croisements.
  prop_portcullis: { spec: { fit: [2.02, 0.16], h: [2.6, 2.65], tris: 1095, nodes: ['Pivot_Lift'] }, build(m) {
    const I = 'iron_portcullis';
    m.in('Pivot_Lift', () => {
      for (let i = 0; i < 7; i++) { const x = -0.9 + i * 0.3, col = tone(m.rnd() < 0.3 ? RUST : IRON, m.r(0.92, 1.1)); B(m, I, col, x - 0.035, x + 0.035, 0.2, 2.6, -0.018, 0.018, { ao: 0.1 }); m.put(spike(0.05, 0.2), I, tone(IRON, 1.15), { at: [x, 0.1, 0], rot: [PI, PI / 4, 0], ao: 0 }); }
      [0.5, 1.03, 1.56, 2.09, 2.62].forEach((y, k) => {
        B(m, I, tone(IRON, k === 4 ? 0.95 : 1.06), -1, 1, y - (k === 4 ? 0.12 : 0.07), y, -0.065, 0.065, { ao: 0, jit: 0.05 });
        for (let i = 0; i < 7; i++) for (const d of [1, -1]) m.put(spike(0.028, 0.022), I, 0x4a4640, { at: [-0.9 + i * 0.3, y - (k === 4 ? 0.06 : 0.035), d * 0.076], rot: [d * PI / 2, 0, 0], ao: 0, jit: 0.03 }); // rivets
      });
    });
  } },

  // Battant de porte : cinq planches de chêne, trois barres et deux écharpes au revers (prises tous les 0,58 m), pentures de fer
  // et anneau côté +Z. Tout dans Pivot_Hinge, dont l'origine est l'axe des gonds (x = -0,45).
  prop_door_wood: { spec: { fit: [0.92, 0.2], h: [1.88, 1.92], tris: 664, nodes: ['Pivot_Hinge'], socks: ['use'] }, build(m) {
    const W = 'wood_door', I = 'iron_hinge', OAK = [0x4c3624, 0x38271a, 0x583f2b, 0x402d1e, 0x4f3926];
    m.in('Pivot_Hinge', () => {
      for (let i = 0; i < 5; i++) { const x0 = -0.445 + i * 0.178; B(m, W, tone(OAK[i], m.r(0.92, 1.1)), x0 + 0.006, x0 + 0.172, 0, i === 2 ? 1.9 : 1.9 - m.r(0, 0.012), -0.03 - m.r(0, 0.004), 0.03, { ao: 0.16, jit: 0.08 }); }
      for (const y of [0.42, 1.0, 1.58]) B(m, W, 0x2c1f15, -0.41, 0.41, y - 0.11, y, -0.085, -0.03, { ao: 0 }); // barres du revers
      for (const [y, a] of [[0.655, 0.52], [1.235, 0.52]]) m.put(box(0.86, 0.09, 0.04), W, 0x322419, { at: [0, y, -0.055], rot: [0, 0, a], ao: 0 }); // écharpes
      for (const y of [0.37, 1.53]) { // pentures larges à bout pointu, gond et clous saillants
        B(m, I, tone(IRON, 1.35), -0.44, 0.22, y - 0.044, y + 0.044, 0.03, 0.048, { ao: 0 }); m.put(tris([[[0.22, y - 0.072, 0.048], [0.37, y, 0.048], [0.22, y + 0.072, 0.048]]]), I, tone(IRON, 1.35), { ao: 0 });
        m.put(cyl(0.032, 0.032, 0.14, 6), I, tone(IRON, 1.45), { at: [-0.437, y, 0.052], smooth: true, ao: 0 });
        for (const x of [-0.32, -0.14, 0.04, 0.18]) m.put(spike(0.02, 0.018), I, 0x6c6860, { at: [x, y, 0.055], rot: [PI / 2, 0, 0], ao: 0 });
      }
      B(m, I, tone(IRON, 1.35), 0.23, 0.37, 0.87, 1.11, 0.03, 0.046, { ao: 0 }); // platine du heurtoir
      m.put(new THREE.TorusGeometry(0.062, 0.015, 4, 8), I, tone(IRON, 1.55), { at: [0.3, 0.96, 0.06], smooth: true, ao: 0 }); // anneau heurtoir
      m.put(spike(0.022, 0.018), I, 0x6c6860, { at: [0.3, 0.89, 0.054], rot: [PI / 2, 0, 0], ao: 0 }); // clou de frappe
    }, [-0.45, 0, 0]);
    m.sock('use', [0, 0, 0.55], 180);
  } },

  // Tablier de pont (4 m le long de Z, étiré par gfx_bridge) : 36 lames en travers, pieux qui montent en poteaux de garde-corps,
  // deux lisses et un chasse-roue de chaque côté. Lames et pieux se répètent tous les 2,22 m : les travées qui se chevauchent se
  // superposent exactement. Du bord de l'eau : chapeau, tablier (0,36 m), chasse-roue, lisses.
  bridge_wood: { spec: { fit: [2.06, 4.02], h: [1.2, 1.3], tris: 1474, nodes: ['deck_a', 'deck_b'], socks: ['board', 'board2'] }, build(m) {
    const T = 'wood_timber', P = 'wood_plank', R = 'rope_lash', NP = 36, V = Array.from({ length: 20 }, () => [m.rnd(), m.rnd(), m.rnd()]);
    for (let i = 0; i < NP; i++) { // lames : même teinte et même cote tous les 20 rangs et par demi-tour (i <-> 35 - i)
      const j = i % 20, v = V[Math.min(j, (35 - j) % 20)], z0 = -2 + i * 4 / NP, top = 0.36 - v[0] * 0.012;
      m.in(i < NP / 2 ? 'deck_a' : 'deck_b', () => B(m, P, tone(PLANK[(v[1] * 4) | 0], 0.92 + v[2] * 0.2), -0.975 - v[2] * 0.04, 0.975 + v[2] * 0.04, top - 0.055, top, z0 + 0.006, z0 + 4 / NP - 0.006, { jit: 0, ao: 0 }));
    }
    for (const x of [-0.72, 0, 0.72]) B(m, T, TIMBER, x - 0.07, x + 0.07, 0.17, 0.3, -2, 2, { jit: 0, ao: 0 }); // longerons
    for (const z of [-1.6667, -0.5556, 0.5556, 1.6667]) {
      B(m, T, tone(TIMBER, 0.9), -1.02, 1.02, 0.04, 0.17, z - 0.07, z + 0.07, { jit: 0, ao: 0 }); // chapeau
      for (const d of [-1, 1]) {
        B(m, T, TIMBER, d * 0.9, d * 1.01, 0, 1.2, z - 0.055, z + 0.055, { jit: 0, ao: 0.2 }); m.put(spike(0.078, 0.05), T, tone(TIMBER, 1.2), { at: [d * 0.955, 1.225, z], rot: [0, PI / 4, 0], jit: 0, ao: 0 }); // pieu-poteau
        for (const y of [0.735, 1.11]) B(m, R, ROPE, d * 0.885, d * 1.025, y - 0.055, y + 0.055, z - 0.07, z + 0.07, { jit: 0, ao: 0 }); // ligatures
      }
    }
    for (const d of [-1, 1]) { B(m, T, tone(TIMBER, 1.15), d * 0.92, d * 0.99, 1.07, 1.15, -2, 2, { jit: 0, ao: 0 }); B(m, T, tone(TIMBER, 1.1), d * 0.925, d * 0.985, 0.7, 0.77, -2, 2, { jit: 0, ao: 0 }); B(m, T, tone(TIMBER, 1.05), d * 0.8, d * 0.9, 0.36, 0.45, -2, 2, { jit: 0, ao: 0 }); } // main courante, lisse, chasse-roue
    m.sock('board', [0, 0.36, 2], 180); m.sock('board2', [0, 0.36, -2], 0);
  } },

  // Clôture : une travée de 2,07 m, trois piquets appointés, deux lisses refendues liées à la corde (0,44 et 0,9 m) : on pose le
  // pied sur la lisse basse, la main sur la haute, et on enjambe. 16 cm d'épaisseur.
  fence_wood: { spec: { fit: [2.08, 0.2], h: [1.08, 1.12], tris: 752 }, build(m) {
    const W = 'wood_post', Q = 'wood_rail', R = 'rope_lash';
    for (const [x, h] of [[-0.9, 1.1], [0, 1.0], [0.9, 1.06]]) {
      const col = tone(pick(m, LOG), 0.85);
      m.put(cyl(0.048, 0.062, h - 0.1, 6, true), W, col, { at: [x, (h - 0.1) / 2, 0], rot: [0, m.r(0, 1), 0], smooth: true, ao: 0.2 }); m.put(spike(0.048, 0.1, 6), W, tone(CUT, 0.9), { at: [x, h - 0.05, 0], ao: 0 });
      for (const y of [0.4, 0.86]) B(m, R, ROPE, x - 0.025, x + 0.025, y - 0.06, y + 0.06, -0.066, 0.1, { ao: 0 });
    }
    m.put(limb([[-1.035, 0.395, 0.05], [-0.35, 0.41, 0.052], [0.4, 0.385, 0.048], [1.035, 0.395, 0.05]], 0.045, 0.045, 5), Q, 0x4d3a28, { smooth: true, ao: 0.1, jit: 0.08 });
    m.put(limb([[-1.035, 0.855, 0.05], [-0.3, 0.84, 0.048], [0.35, 0.87, 0.052], [1.035, 0.855, 0.05]], 0.045, 0.045, 5), Q, 0x553f2b, { smooth: true, ao: 0, jit: 0.08 });
  } },

  // Chevaux de frise : une poutre couchée (dessus à 0,65 m, la marche) traversée de cinq paires de pieux croisés et appointés,
  // liés à la corde. Compact (1,7 x 1 m), 1,3 m aux pointes : on passe par-dessus la poutre, entre deux paires.
  prop_barricade: { spec: { fit: [1.76, 1.12], minY: -0.03, h: [1.28, 1.38], tris: 477 }, build(m) {
    const W = 'wood_barricade', R = 'rope_lash', YB = 0.55;
    m.put(cyl(0.095, 0.1, 1.7, 7), W, 0x4a3524, { at: [0, YB, 0], rot: [0, 0, PI / 2], smooth: true, ao: 0.1 });
    for (let k = 0; k < 5; k++) {
      const x = -0.68 + k * 0.34;
      for (const d of [1, -1]) {
        const a = d * m.r(0.58, 0.68), H = k === 2 && d > 0 ? 1.3 : m.r(1.14, 1.27), len = H / Math.cos(a);
        m.put(cyl(0.012, 0.048, len, 5), W, tone(pick(m, LOG), m.r(0.95, 1.15)), { at: [x + d * 0.045, H / 2, (H / 2 - YB) * Math.tan(a)], rot: [a, 0, 0], smooth: true, ao: 0.2 });
      }
      m.put(cyl(0.112, 0.112, 0.13, 7, true), R, ROPE, { at: [x, YB, 0], rot: [0, 0, PI / 2], smooth: true, ao: 0 });
    }
  } },

  // Bannière : hampe de bois sur un pied en croix (nœud « pole », immobile), vergue et étoffe à queue d'aronde dans le nœud
  // « banner_cloth » que le vent remue ; rien de mou sous 1,9 m. On la prend par la hampe (sock_use).
  banner_z5: { spec: { fit: [0.5, 0.5], h: [3.2, 3.3], tris: 585, nodes: ['pole', 'banner_cloth'], socks: ['use'] }, build(m) {
    const W = 'wood_pole', I = 'iron_fitting', C = 'cloth_banner', CRIM = 0x4e1014, IVORY = 0x6e675b, GOLD = 0x5c4d28, ZC = 0.046;
    m.mat(C, { double: true, rough: 0.95 });
    m.in('pole', () => {
      B(m, W, TIMBER, -0.22, 0.22, 0, 0.07, -0.04, 0.04); B(m, W, TIMBER, -0.04, 0.04, 0, 0.07, -0.22, 0.22); // pied en croix
      for (let k = 0; k < 4; k++) { const a = k * PI / 2; m.put(box(0.035, 0.36, 0.035), W, tone(TIMBER, 1.15), { at: [Math.sin(a) * 0.1, 0.2, Math.cos(a) * 0.1], rot: [0.5 * Math.cos(a), 0, -0.5 * Math.sin(a)], ao: 0.1 }); } // jambes de force
      m.put(cyl(0.024, 0.034, 3.06, 6), W, 0x3b2b1d, { at: [0, 1.53, 0], smooth: true, ao: 0.15 });
      m.put(cyl(0.04, 0.04, 0.05, 6), I, IRON, { at: [0, 0.36, 0], smooth: true, ao: 0 }); m.put(cyl(0.036, 0.036, 0.06, 6), I, IRON, { at: [0, 2.98, 0], smooth: true, ao: 0 }); // viroles
      m.put(spike(0.04, 0.2, 4), I, tone(IRON, 1.3), { at: [0, 3.16, 0], ao: 0 }); m.put(spike(0.04, 0.06, 4), I, IRON, { at: [0, 3.03, 0], rot: [PI, 0, 0], ao: 0 }); // fer de lance
    });
    m.in('banner_cloth', () => {
      m.put(cyl(0.017, 0.017, 0.84, 5), W, TIMBER, { at: [0.39, 2.98, ZC], rot: [0, 0, PI / 2], smooth: true, ao: 0 }); // vergue
      const X = [0.07, 0.24, 0.41, 0.58, 0.75], Y = [2.965, 2.9, 2.69, 2.48, 2.27, 2.1], BOT = [1.93, 2.04, 2.16, 2.04, 1.93];
      const P = (i, j) => { const y = j === 6 ? BOT[i] : Y[j], k = (2.965 - y) / 1.04; return [X[i], y, ZC + 0.03 * k * Math.sin(X[i] * 11 + y * 3)]; };
      for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) {
        const a = P(i, j + 1), b = P(i + 1, j + 1), c = P(i + 1, j), d = P(i, j), base = j === 0 ? GOLD : j === 5 ? tone(CRIM, 0.72) : CRIM, sh = 0.9 + 0.2 * (((i * 7 + j * 3) % 5) / 4);
        const loz = (j === 2 || j === 3) && (i === 1 || i === 2), up = (j === 2) === (i === 1); // losange d'ivoire : les quatre triangles autour du centre
        const T2 = up ? [[a, b, d], [b, c, d]] : [[a, b, c], [a, c, d]], inner = !loz ? -1 : j === 2 ? (i === 1 ? 0 : 0) : i === 1 ? 1 : 1;
        T2.forEach((t, q) => m.put(tris([t]), C, tone(loz && q === (j === 2 ? 0 : 1) && inner >= 0 ? IVORY : base, sh), { jit: 0, ao: 0 }));
      }
      for (const x of [0.07, 0.75]) m.put(spike(0.022, 0.1, 5), C, GOLD, { at: [x, 1.89, ZC], rot: [PI, 0, 0], ao: 0 }); // glands
      for (const x of [-0.03, 0.81]) m.put(ball(0.028, 5, 4), I, tone(IRON, 1.2), { at: [x, 2.98, ZC], ao: 0 });
    }, [0.39, 2.75, 0]);
    m.sock('use', [0, 0, 0.45], 180);
  } },

  // Trône : estrade (0,2 m), socle à ressaut (0,5 m), assise au coussin (0,6 m, sock_sit), accoudoirs pleins (0,95 m) et haut dossier
  // de pierre à deux bandeaux (1,5 et 2,05 m) coiffé d'une tablette plate (2,35 m) hérissée de trois fers : on l'escalade par les côtés.
  throne_z5: { spec: { fit: [1.74, 1.44], h: [2.85, 2.95], tris: 591, socks: ['sit', 'perch'] }, build(m) {
    const S = 'stone_throne', C = 'cloth_cushion', I = 'iron_throne', DAIS = 0x4a4e51, STONE = 0x3d3436, CRIM = 0x7a2426;
    B(m, S, DAIS, -0.85, 0.85, 0, 0.2, -0.7, 0.7, { jit: 0.05 }); paving(m, S, [0x3b3e40, 0x33363a, 0x404245], 0.204, -0.85, 0.85, -0.7, 0.7, 4, 3); // estrade dallée
    B(m, S, tone(STONE, 1.12), -0.7, 0.7, 0.2, 0.5, -0.64, 0.42, { ao: 0.1 }); // socle
    B(m, S, STONE, -0.46, 0.46, 0.5, 0.54, -0.4, 0.36, { ao: 0 }); B(m, C, CRIM, -0.38, 0.38, 0.54, 0.6, -0.36, 0.3, { ao: 0, jit: 0.05 }); // assise, coussin
    for (const d of [-1, 1]) { B(m, S, tone(STONE, 1.06), d * 0.46, d * 0.64, 0.5, 0.95, -0.4, 0.36, { ao: 0 }); m.put(ball(0.1, 6, 4), S, tone(STONE, 1.3), { at: [d * 0.55, 0.96, 0.3], smooth: true, ao: 0 }); m.put(spike(0.03, 0.03), I, 0x4a4640, { at: [d * 0.55, 0.78, 0.365], rot: [PI / 2, 0, 0], ao: 0 }); }
    B(m, S, STONE, -0.64, 0.64, 0.5, 2.27, -0.62, -0.4, { ao: 0 }); // dossier
    for (const y of [1.5, 2.05]) B(m, S, tone(STONE, 1.25), -0.71, 0.71, y - 0.08, y, -0.69, -0.33, { ao: 0 }); // bandeaux : prises
    B(m, S, tone(STONE, 1.3), -0.72, 0.72, 2.27, 2.35, -0.7, -0.32, { ao: 0 }); // tablette
    m.put(quad([-0.34, 0.66, -0.394], [0.34, 0.66, -0.394], [0.34, 1.38, -0.394], [-0.34, 1.38, -0.394]), C, tone(CRIM, 0.85), { ao: 0, jit: 0.05 }); // drap du dossier
    B(m, I, IRON, -0.64, 0.64, 1.6, 1.66, -0.4, -0.385, { ao: 0 });
    for (const [x, h] of [[0, 0.55], [-0.5, 0.36], [0.5, 0.36]]) m.put(spike(0.045, h), I, tone(IRON, 1.15), { at: [x, 2.35 + h / 2, -0.58], rot: [0, PI / 4, 0], ao: 0 }); // fers de la couronne
    m.sock('sit', [0, 0.6, -0.03], 0); m.sock('perch', [0.25, 2.35, -0.47]);
  } },

  // Porterie : deux piles (x de 0,67 à 1,7 m) et une voûte en plein cintre (passage de 1,34 m, clé à 2,8 m), feuillure des vantaux
  // côté bourg (1,72 x 2,86 m), logis de la herse au-dessus (elle y remonte entière), plate-forme crénelée à 3,6 m. Champs : ressaut
  // du soubassement (1 m), impostes (2 m), larmier (2,95 m). Bourg : pierres en échelle sur une pile jusqu'à la plate-forme.
  castle_gate_z5: { spec: { fit: [3.42, 1.46], h: [5.3, 5.4], tris: 1476, socks: ['perch', 'door'] }, build(m) {
    const S = 'stone_castle', HW = 1.7, PASS = 0.67, DZ = 0.6, ZR = -0.4, RW = 0.86, RH = 2.86, SPR = 2.1, KEY = 2.8, TOP = 3.6, PO = DZ + 0.1, NA = 8;
    for (const d of [-1, 1]) { B(m, S, ASH_CORE, d * PASS, d * HW, 0, TOP, ZR, DZ, { jit: 0.03 }); B(m, S, ASH_CORE, d * RW, d * HW, 0, TOP, -DZ, ZR, { jit: 0.03 }); B(m, S, tone(ASH_CORE, 1.15), d * PASS, d * HW, 0, 1, DZ, DZ + 0.06, { jit: 0.03 }); } // piles, feuillure, soubassement
    B(m, S, ASH_CORE, -PASS, PASS, KEY, TOP, ZR, DZ, { ao: 0, jit: 0.03 }); B(m, S, ASH_CORE, -RW, RW, RH, TOP, -DZ, ZR, { ao: 0, jit: 0.03 }); // dessus de la voûte, linteau
    const arc = (k) => [PASS * Math.cos(PI * k / NA), SPR + PASS * Math.sin(PI * k / NA)];
    for (let k = 0; k < NA; k++) { const a = arc(k), b = arc(k + 1); m.put(zpoly([a, b, [b[0], KEY], [a[0], KEY]], ZR, DZ), S, tone(ASH_DARK, 0.85), { ao: 0, jit: 0.04 }); } // voûte
    const ring = (x, y) => Math.abs(x) < PASS + 0.2 && (y < SPR || Math.hypot(x, y - SPR) < PASS + 0.21);
    for (const d of [-1, 1]) { // parements des piles
      const a = d < 0 ? -HW : PASS, b = d < 0 ? -PASS : HW;
      facing(m, S, ASH, 'z', DZ + 0.06, 1, a, b, 0, 1, { len: 0.44, h: 0.33, }); facing(m, S, ASH, 'z', DZ, 1, d < 0 ? -HW : PASS + 0.2, d < 0 ? -PASS - 0.2 : HW, 1, 1.9, { len: 0.44, h: 0.3 });
      facing(m, S, [ASH_LIGHT, 0x505257], 'z', DZ, 1, d < 0 ? -PASS - 0.2 : PASS, d < 0 ? -PASS : PASS + 0.2, 1, SPR, { h: 0.275, len: 1, lift: 0.02, proud: 0 }); // piédroits
      B(m, S, ASH_LIGHT, d * (PASS - 0.02), d * HW, 1.9, 2, DZ, DZ + 0.07, { ao: 0, jit: 0.04 }); // imposte
      facing(m, S, ASH, 'z', -DZ, -1, d < 0 ? -HW : RW, d < 0 ? -RW : HW, 0, TOP, { len: 0.44, h: 0.3 }); facing(m, S, ASH, 'x', d * PASS, -d, ZR, DZ, 0, SPR, { len: 0.44, h: 0.3, });
      facing(m, S, ASH, 'x', d * HW, d, -DZ, DZ, 2.4, TOP, { len: 0.44, h: 0.3, });
    }
    facing(m, S, ASH, 'z', DZ, 1, -HW, HW, 2, 2.87, { len: 0.44, h: 0.29, skip: (ua, ub, ya, yb) => ring((ua + ub) / 2, (ya + yb) / 2) }); facing(m, S, ASH, 'z', DZ, 1, -HW, HW, 2.95, 3.3, { len: 0.44, h: 0.35, ao: 0 }); facing(m, S, ASH, 'z', -DZ, -1, -RW, RW, RH, TOP, { len: 0.44, h: 0.37, ao: 0 });
    for (let k = 0; k < 9; k++) { const t0 = PI * k / 9, t1 = PI * (k + 1) / 9, r0 = PASS, r1 = PASS + 0.2, z = DZ + 0.022, p = (r, t) => [r * Math.cos(t), SPR + r * Math.sin(t), z]; m.put(quad(p(r0, t0), p(r1, t0 + 0.012), p(r1, t1 - 0.012), p(r0, t1)), S, tone(k === 4 ? ASH_LIGHT : pick(m, ASH), k === 4 ? 1.12 : 1.06), { jit: 0, ao: 0 }); } // claveaux
    B(m, S, ASH_LIGHT, -HW, HW, 2.87, 2.95, DZ, DZ + 0.07, { ao: 0, jit: 0.04 }); // larmier
    for (let i = 0; i < 8; i++) { const x = -1.5 + i * 3 / 7; m.put(xpoly([[DZ, 3.28], [PO, 3.42], [PO, 3.5], [DZ, 3.5]], x - 0.08, x + 0.08), S, ASH_DARK, { ao: 0 }); } // corbeaux
    B(m, S, ASH_DARK, -HW, HW, 3.5, TOP, DZ - 0.2, PO + 0.02, { ao: 0 }); // bandeau
    paving(m, S, [ASH_LIGHT, 0x4f5156, 0x5b5c5f], TOP + 0.004, -HW, HW, -DZ, 0.14, 6, 2); paving(m, S, [ASH_LIGHT, 0x4f5156], TOP + 0.004, -HW, -1.08, 0.14, PO, 1, 1); paving(m, S, [ASH_LIGHT, 0x4f5156], TOP + 0.004, 1.08, HW, 0.14, PO, 1, 1);
    for (const d of [-1, 1]) { // créneaux des flancs
      B(m, S, ASH_DARK, d * 1.08, d * HW, TOP, 3.95, 0.4, PO, { ao: 0 }); B(m, S, ASH_DARK, d * (HW - 0.28), d * HW, TOP, 3.95, 0.14, 0.4, { ao: 0 }); // du côté du bourg le flanc est ouvert : le guet passe de la tour voisine au-dessus du portail (rampart.js)
      B(m, S, pick(m, ASH), d * 1.3, d * HW, 3.95, 4.35, 0.4, PO, { ao: 0, jit: 0.04 }); B(m, S, pick(m, ASH), d * (HW - 0.28), d * HW, 3.95, 4.35, 0.14, 0.4, { ao: 0, jit: 0.04 }); B(m, S, pick(m, ASH), d * (HW - 0.22), d * HW, TOP, 4.35, -DZ, -0.48, { ao: 0, jit: 0.04 });
    }
    B(m, S, ASH_CORE, -1.08, 1.08, TOP, 4.9, 0.14, PO, { ao: 0, jit: 0.03 }); // logis de la herse
    facing(m, S, ASH, 'z', PO, 1, -1.08, 1.08, TOP, 4.9, { len: 0.44, h: 0.325, ao: 0 }); facing(m, S, ASH, 'z', 0.14, -1, -1.08, 1.08, TOP, 4.9, { len: 0.44, h: 0.325, ao: 0, skip: (ua, ub, ya, yb) => Math.abs((ua + ub) / 2) < 0.3 && ya < 4.45 });
    for (const d of [-1, 1]) facing(m, S, ASH, 'x', d * 1.08, d, 0.14, PO, TOP, 4.9, { h: 0.325, len: 0.3, ao: 0 });
    m.put(quad([0.26, TOP, 0.135], [-0.26, TOP, 0.135], [-0.26, 4.45, 0.135], [0.26, 4.45, 0.135]), S, VOID, { jit: 0, ao: 0 }); // porte du logis
    for (const x of [-0.55, 0.55]) m.put(quad([x - 0.035, 3.95, PO + 0.02], [x + 0.035, 3.95, PO + 0.02], [x + 0.035, 4.55, PO + 0.02], [x - 0.035, 4.55, PO + 0.02]), S, VOID, { jit: 0, ao: 0 }); // archères
    m.put(xpoly([[0.06, 4.9], [PO + 0.08, 4.9], [(0.14 + PO) / 2, 5.35]], -1.15, 1.15), S, 0x2e3035, { ao: 0, jit: 0.06 }); // toit de lauzes
    for (let k = 1; k <= 8; k++) B(m, S, ASH_LIGHT, 1.12, 1.46, k * 0.4 - 0.1, k * 0.4, -DZ - 0.12, -DZ + 0.02, { ao: 0.1, jit: 0.04 }); // pierres en échelle
    for (const d of [-1, 1]) { // vantaux peints (fermés) : gfx_gate les masque et pose les siens
      for (let i = 0; i < 4; i++) B(m, 'gate_wood', tone(pick(m, [0x2b1f15, 0x241a11, 0x30231a]), m.r(0.92, 1.1)), d * (0.01 + i * 0.2025), d * (0.01 + (i + 1) * 0.2025 - 0.008), 0.02, KEY, -0.55, -0.45, { ao: 0.12, jit: 0.04 });
      for (const y of [0.45, 1.4, 2.35]) B(m, 'iron_band', IRON, d * 0.03, d * 0.82, y - 0.045, y + 0.045, -0.565, -0.435, { ao: 0 });
    }
    m.sock('perch', [0, TOP, -0.25]); m.sock('door', [0, 0, DZ], 180); turn(m);
  } }
};
export const KIT = { PI, tone, pick, B, extrude, xpoly, spike, facing, facingR, MOSS, paving, turn, ASH, ASH_CORE, ASH_DARK, ASH_LIGHT, VOID, LOG, CUT, TIMBER, PLANK, EARTH, ROPE }; // l'atelier des fortifications, partagé avec ramparts.mjs
