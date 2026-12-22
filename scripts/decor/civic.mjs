// scripts/decor/civic.mjs — Bâtiments publics des bourgs : taverne, taverne du port, auberge, temple, chapelle, caserne, geôle,
// étuves, maison commune, donjon. Chacun tient sa parcelle (3 x 3 cases) : boîte des murs de 5,76 x 5,76 m centrée, murs épais de
// 0,28 m, porte (1 x 2,05 m, vantail fermé) au milieu de la façade +Z, deux matières (les murs, puis le toit seul dans le nœud
// roof_detachable, d'origine au centre à hauteur de sablière). Rien ne dépasse de la boîte de plus de 0,12 m sous 1,8 m (seuil,
// banc : 0,5 m côté rue). Tout se grimpe par ce qu'on voit : soubassement saillant, appuis, lisses et cordons, linteaux, abouts de
// poutres, rive du toit ; sock_perch = où l'on se tient en haut. Temple, caserne et donjon sont voulus durs (prises tous les 1,1 m).
import { box, cyl, cone, lathe, tris } from './kit.mjs';

const W = 2.88, T = 0.28, DW = 0.5, DH = 2.05, ROOF = 'roof_detachable', PI = Math.PI; // demi-côté, épaisseur des murs, demi-porte, hauteur de porte
const STONE = 0x57544a, STONE_L = 0x6c685b, STONE_D = 0x413f38, STONE_K = 0x35353a, FAIR = 0x655f53, FAIR_L = 0x7a7364, BATH = 0x6f5f4d, BATH_L = 0x85735d, BATH_D = 0x54483b;
const PLASTER = 0x6e6353, PLASTER_L = 0x7d705b, TIMBER = 0x2b1e13, TIMBER_L = 0x3a2a1c, PLANK = 0x402e1d, TAR = 0x231d19, TAR_L = 0x30271f, DOOR = 0x38261a, IRON = 0x232326;
const GLASS = 0x111418, AMBER = 0x8a5a1e, HOT = 0xb5621c, BRONZE = 0x6a5526, GOLD = 0x8f7230, RED = 0x6e231d, BLUE = 0x253a58, VIOLET = 0x3e2c5a, ROPE = 0x6a5a3c, CORK = 0x7f7054, NET = 0x4d4d3c, CHALK = 0x9a927e;
const THATCH = 0x625230, THATCH_L = 0x6f5f3a, SLATE = 0x30373c, SLATE_D = 0x272c31, TILE = 0x5c382a, TILE_D = 0x4c2e23, SHINGLE = 0x3e3329, COPPER = 0x35604e, LEAD = 0x454a4d;

const rect = (a, b, y0, y1) => [[a, y0], [b, y0], [b, y1], [a, y1]];
const disc = (u, y, r, n = 10, a0 = 0) => Array.from({ length: n }, (_, i) => [u + r * Math.cos(a0 + (i * 2 * PI) / n), y + r * Math.sin(a0 + (i * 2 * PI) / n)]);
function archP(u, y0, w, h, kind = 1, n = 4) { // baie cintrée, haute de h jusqu'à la clé (1 : plein cintre, 2 : arc brisé) ; polygone convexe
  const r = w / 2, P = [[u - r, y0], [u + r, y0]];
  if (kind === 1) { const ys = y0 + h - r; for (let i = 0; i <= n; i++) P.push([u + r * Math.cos((PI * i) / n), ys + r * Math.sin((PI * i) / n)]); }
  else { const ys = y0 + h - w * 0.866; for (let i = 0; i <= n; i++) P.push([u - r + w * Math.cos((PI * i) / (3 * n)), ys + w * Math.sin((PI * i) / (3 * n))]); for (let i = n - 1; i >= 0; i--) P.push([u + r - w * Math.cos((PI * i) / (3 * n)), ys + w * Math.sin((PI * i) / (3 * n))]); }
  return P;
}
function bx(x0, x1, y0, y1, z0, z1, omit = 'y') { // boîte par ses bornes, sans les faces citées (x X y Y z Z : -X +X dessous dessus -Z +Z)
  const Q = [], f = (k, a, b, c, d) => { if (!omit.includes(k)) Q.push([a, b, c], [a, c, d]); };
  f('Z', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); f('z', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
  f('X', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); f('x', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  f('Y', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); f('y', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  return Q;
}
function slabT(pts, t, skip = '') { // dalle de toit : polygone du dessus (sens trigonométrique vu de dessus), épaisse de t vers le bas ; skip : arêtes sans chant
  pts = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-6; });
  const Q = [], n = pts.length, dn = (p) => [p[0], p[1] - t, p[2]];
  for (let i = 1; i < n - 1; i++) Q.push([pts[0], pts[i], pts[i + 1]], [dn(pts[0]), dn(pts[i + 1]), dn(pts[i])]);
  for (let i = 0; i < n; i++) if (!skip.includes(i)) { const a = pts[i], b = pts[(i + 1) % n]; Q.push([dn(a), dn(b), b], [dn(a), b, a]); }
  return Q;
}
const cut = (a, b, holes) => { let S = [[a, b]]; for (const [h0, h1] of holes) S = S.flatMap(([p, q]) => (h1 <= p || h0 >= q ? [[p, q]] : [[p, h0], [h1, q]])); return S.filter(([p, q]) => q - p > 0.03); };
const nz = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
// Les quatre côtés vus de dehors (0 façade +Z, 1 flanc +X, 2 fond -Z, 3 flanc -X) : u le long du mur (de gauche à droite), d vers dehors.
const SIDE = [(u0, u1, d0, d1) => [u0, u1, d0, d1, 'xXzZ'], (u0, u1, d0, d1) => [d0, d1, -u1, -u0, 'ZzxX'], (u0, u1, d0, d1) => [-u1, -u0, -d1, -d0, 'XxZz'], (u0, u1, d0, d1) => [-d1, -d0, u0, u1, 'zZXx']];
const P3 = [(u, y, d) => [u, y, d], (u, y, d) => [d, y, -u], (u, y, d) => [-u, y, -d], (u, y, d) => [-d, y, u]];
const AX = { x: (a, y, b) => [a, y, b], z: (a, y, b) => [b, y, -a] }; // toit : a le long du faîte, b vers la rive

// Atelier d'un bâtiment : pièces teintées une à une (pas d'aplat), rangées dans les murs (MAT) ou, sous roofed(), dans le toit (RMAT).
function atelier(m, MAT, RMAT, H) {
  let R = false; const K = {};
  const put = (Q, col, o = {}) => { if (!Q.length) return; const f = 1 + m.r(-1, 1) * (o.v ?? 0.05), n = o.n ?? 0.05; m.put(tris(Q), R ? RMAT : MAT, col, { jit: 0, shade: (x, y, z) => f * (1 + (nz(x, y, z) - 0.5) * 2 * n) }); };
  K.put = put;
  K.G = (g, col, at, o = {}) => m.put(g, R ? RMAT : MAT, col, { at, jit: 0, ...o }); // pièce tournée (fût, cône, dôme, jambe de force)
  const B = K.B = (col, x0, x1, y0, y1, z0, z1, omit = 'y', o) => put(bx(x0, x1, y0, y1, z0, z1, omit), col, o);
  const S = K.S = (s, col, u0, u1, y0, y1, d0, d1, omit = 'yd', o = {}) => { const w = o.w ?? W, [x0, x1, z0, z1, L] = SIDE[s](u0, u1, w + d0, w + d1); put(bx(x0, x1, y0, y1, z0, z1, omit.replace(/[uUdD]/g, (c) => L['uUdD'.indexOf(c)])), col, o); };
  const F = K.F = (s, col, pts, d = 0.015, o = {}) => { const w = (o.w ?? W) + d, p = pts.map(([u, y]) => P3[s](u, y, w)), Q = []; for (let i = 1; i < p.length - 1; i++) Q.push([p[0], p[i], p[i + 1]]); put(Q, col, o); }; // polygone plaqué sur un côté
  K.roofed = (fn) => m.in(ROOF, () => { R = true; fn(); R = false; }, [0, H, 0]);
  // Assise des quatre murs, de y0 à y1, face externe à W + out ; la porte est percée dans la façade ; strips : planches verticales.
  K.wall = (col, y0, y1, out = 0, o = {}) => {
    const a = W + out, b = W - T, om = 'y' + (o.top ? '' : 'Y') + (y0 < 1.8 ? '' : 'd') + (o.strips ? 'D' : ''), q = { v: o.v, n: o.n };
    const face = (s, u0, u1) => { if (!o.strips) return; const n = Math.max(1, Math.round((u1 - u0) / o.strips)); for (let i = 0; i < n; i++) F(s, col, rect(u0 + ((u1 - u0) * i) / n, u0 + ((u1 - u0) * (i + 1)) / n, y0, y1), out, { v: 0.14, n: 0.03 }); };
    const fr = (u0, u1) => { S(0, col, u0, u1, y0, y1, -T, out, om, q); face(0, u0, u1); };
    if (y0 < DH) { fr(-a, -DW); fr(DW, a); if (y1 > DH) { S(0, col, -DW, DW, DH, y1, -T, out, om + 'uU', q); face(0, -DW, DW); } } else fr(-a, a);
    S(2, col, -a, a, y0, y1, -T, out, om, q); face(2, -a, a);
    for (const s of [1, 3]) { S(s, col, -b, b, y0, y1, -T, out, om + 'uU', q); face(s, -b, b); }
  };
  // Bandeau qui fait le tour (lisse de bois, cordon de pierre) : saillie out = prise ; holes[côté] = [[u0, u1]…] ; la porte l'interrompt.
  K.belt = (col, y0, y1, out, o = {}) => { for (const s of o.sides || [0, 1, 2, 3]) {
    const w = o.w ?? W, e = s % 2 ? 0 : out, g = o.gap ?? DW + 0.16, holes = [...((o.holes || [])[s] || []), ...(s === 0 && y0 < DH && !o.full ? [[-g, g]] : [])];
    for (const [a, b] of cut(-w - e, w + e, holes)) S(s, col, a, b, y0, y1, 0, out, 'yd' + (s % 2 && a <= -w ? 'u' : '') + (s % 2 && b >= w ? 'U' : ''), { w, v: o.v });
  } };
  K.post = (s, u, y0, y1, w = 0.18, out = 0.04, col = TIMBER, o) => S(s, col, u - w / 2, u + w / 2, y0, y1, 0, out, 'ydY', o);
  K.corners = (col, y0, y1, w = 0.22, out = 0.04, o = {}) => { const a = (o.w ?? W) + out, b = (o.w ?? W) - w; for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) B(col, sx > 0 ? b : -a, sx > 0 ? a : -b, y0, y1, sz > 0 ? b : -a, sz > 0 ? a : -b, o.top ? 'y' : 'yY', o); };
  K.brace = (s, u0, y0, u1, y1, w = 0.13, col = TIMBER, d = 0.03, o) => { const L = Math.hypot(u1 - u0, y1 - y0), nx = (-(y1 - y0) / L) * w * 0.5, ny = ((u1 - u0) / L) * w * 0.5; F(s, col, [[u0 - nx, y0 - ny], [u1 - nx, y1 - ny], [u1 + nx, y1 + ny], [u0 + nx, y0 + ny]], d, o); };
  // Pierres d'angle harpées (plaquées, sans saillie : le regard lit la maçonnerie, la prise vient des cordons).
  K.quoins = (col, y0, y1, o = {}) => { let i = 0; for (let y = y0; y + 0.3 <= y1; y += 0.42, i++) for (const s of [0, 1, 2, 3]) for (const e of [-1, 1]) { const l = (i + s + (e > 0)) % 2 ? 0.52 : 0.3, w = o.w ?? W; F(s, col, e < 0 ? rect(-w, -w + l, y, y + 0.3) : rect(w - l, w, y, y + 0.3), 0.014, { w: o.w, v: 0.08 }); } };
  // Fenêtre posée sur le mur (pas de trou) : vitre sombre dans un cadre saillant, appui qui dépasse (prise), linteau, volets, barreaux.
  K.win = (s, u, y0, w, h, o = {}) => {
    const { glass = GLASS, frame = TIMBER, out = 0.05, sill = 0.11, lint = 0.08, shut = 0, bars = 0, cross = 1, arch = 0 } = o, a = u - w / 2, b = u + w / 2, y1 = y0 + h, q = { w: o.w };
    if (arch) { F(s, frame, archP(u, y0 - 0.02, w + 0.2, h + 0.1, arch), 0.012, q); F(s, glass, archP(u, y0, w, h, arch), 0.024, { ...q, v: 0.12 }); }
    else { F(s, glass, rect(a, b, y0, y1), 0.015, { ...q, v: 0.12 }); S(s, frame, a - 0.07, a, y0, y1, 0, out, 'ydY', q); S(s, frame, b, b + 0.07, y0, y1, 0, out, 'ydY', q); if (lint) S(s, frame, a - 0.1, b + 0.1, y1, y1 + 0.1, 0, lint, 'yd', q); }
    if (cross) { F(s, frame, rect(u - 0.025, u + 0.025, y0, y1 - (arch ? w * 0.25 : 0)), 0.034, q); if (cross > 1) F(s, frame, rect(a, b, y0 + h * 0.55, y0 + h * 0.55 + 0.045), 0.034, q); }
    for (let i = 0; i < bars; i++) { const x = a + ((i + 0.5) * w) / bars; F(s, IRON, rect(x - 0.022, x + 0.022, y0, y1), 0.036, q); }
    if (sill) S(s, o.sc ?? frame, a - 0.12, b + 0.12, y0 - 0.09, y0, 0, sill, 'yd', q);
    if (shut) for (const e of [-1, 1]) { const p = e < 0 ? a - 0.07 - shut : b + 0.07; S(s, PLANK, p, p + shut, y0, y1 + 0.02, 0, 0.085, 'yd', { ...q, v: 0.1 }); }
  };
  // Porte : vantail de planches fermé au fond de l'ouverture, pentures, anneau, cadre, seuil bas (sous 0,12 m : on le passe sans y penser).
  K.door = (o = {}) => {
    const { col = DOOR, frame = TIMBER, fo = 0.05, step = STONE_D, bands = 2 } = o;
    for (let i = 0; i < 4; i++) F(0, col, rect(-DW + i * 0.25, -DW + (i + 1) * 0.25, 0, DH), -0.1, { v: 0.1 });
    for (let i = 0; i < bands; i++) F(0, IRON, rect(-DW + 0.03, DW - 0.2, 0.36 + (i * 1.3) / Math.max(1, bands - 1), 0.44 + (i * 1.3) / Math.max(1, bands - 1)), -0.085, { v: 0 });
    F(0, IRON, rect(DW - 0.18, DW - 0.1, 0.98, 1.14), -0.08, { v: 0 });
    if (frame) { S(0, frame, -DW - 0.16, -DW, 0, DH, 0, fo, 'ydY'); S(0, frame, DW, DW + 0.16, 0, DH, 0, fo, 'ydY'); S(0, frame, -DW - 0.2, DW + 0.2, DH, DH + 0.15, 0, fo + 0.03, 'yd'); }
    B(step, -0.8, 0.8, 0, 0.11, W, W + 0.4, 'yz', { v: 0.03 });
    m.sock('door', [0, 0, W], 180);
  };
  // Toit à deux pans (Rr = L) ou à croupes (Rr < L, pyramide si 0) : faîte le long de ax, demi-longueur L, demi-portée D (débords
  // compris), rive à y0, faîte à y1, épaisseur t ; notch [g, b] ouvre le pan de façade au milieu, devant b (pignon de lucarne).
  K.roof = (ax, col, L, D, y0, y1, Rr, t, o = {}) => {
    const A = AX[ax], hip = Rr < L - 1e-6, e = hip ? '123' : '2', P = (a, b) => A(a, y0 + (y1 - y0) * (1 - Math.abs(b) / D), b), n = o.notch, sl = (pts, sk) => put(slabT(pts, t, sk), col, { v: o.v ?? 0.06, n: 0.04 });
    if (n) { sl([P(-L, D), P(-n[0], D), P(-n[0], 0), P(-Rr, 0)], hip ? '23' : '2'); sl([P(n[0], D), P(L, D), P(Rr, 0), P(n[0], 0)], hip ? '12' : '2'); sl([P(-n[0], n[1]), P(n[0], n[1]), P(n[0], 0), P(-n[0], 0)], '0123'); }
    else sl([P(-L, D), P(L, D), P(Rr, 0), P(-Rr, 0)], e);
    sl([P(L, -D), P(-L, -D), P(-Rr, 0), P(Rr, 0)], e);
    if (hip) { sl([P(L, D), P(L, -D), P(Rr, 0)], '12'); sl([P(-L, -D), P(-L, D), P(-Rr, 0)], '12'); }
  };
  // Lucarne sur le pan s (+1 façade du toit, -1 arrière), à a0 le long du faîte : façade à b = bf, large de w, haute de h, petit pignon.
  K.dormer = (ax, s, a0, bf, w, h, R0, o = {}) => { // R0 = { D, y0, tan } du grand toit
    const A = AX[ax], M = (a, y, b) => A(a0 + s * a, y, s * b), yb = o.yb ?? R0.y0 + (R0.D - bf) * R0.tan, ye = yb + h, tD = o.tan ?? 1, e = o.e ?? 0.12, f = o.f ?? 0.16, yR = ye + (w / 2) * tD, yv = ye - e * tD;
    const bk = (y) => R0.D - (y - R0.y0) / R0.tan, b1 = bk(yv), b2 = bk(yR), bb = bk(ye), wc = o.wall ?? PLASTER, hw = w / 2;
    put([[M(-hw, yb, bf), M(hw, yb, bf), M(hw, ye, bf)], [M(-hw, yb, bf), M(hw, ye, bf), M(-hw, ye, bf)], [M(-hw, ye, bf), M(hw, ye, bf), M(0, yR, bf)], [M(hw, yb, bf), M(hw, ye, bb), M(hw, ye, bf)], [M(-hw, yb, bf), M(-hw, ye, bf), M(-hw, ye, bb)]], wc);
    put(slabT([M(hw + e, yv, bf + f), M(hw + e, yv, b1), M(0, yR, b2), M(0, yR, bf + f)], 0.07, '12'), o.col); put(slabT([M(-hw - e, yv, b1), M(-hw - e, yv, bf + f), M(0, yR, bf + f), M(0, yR, b2)], 0.07, '23'), o.col);
    if (o.glass) { const g0 = hw - 0.12; put([[M(-g0, yb + 0.14, bf + 0.02), M(g0, yb + 0.14, bf + 0.02), M(g0, ye - 0.04, bf + 0.02)], [M(-g0, yb + 0.14, bf + 0.02), M(g0, ye - 0.04, bf + 0.02), M(-g0, ye - 0.04, bf + 0.02)]], o.glass, { v: 0.1 }); }
  };
  // Mur épais levé sur un côté (pignon débordant, clocher-mur) : polygone [u, y] vu de dehors, de d0 à d1 ; skip : arêtes sans chant.
  K.prismS = (s, col, pts, d0, d1, skip = '0', o = {}) => {
    const w = o.w ?? W, f = pts.map(([u, y]) => P3[s](u, y, w + d1)), k = pts.map(([u, y]) => P3[s](u, y, w + d0)), Q = [], n = pts.length;
    for (let i = 1; i < n - 1; i++) Q.push([f[0], f[i], f[i + 1]], [k[0], k[i + 1], k[i]]);
    for (let i = 0; i < n; i++) if (!skip.includes(i)) { const j = (i + 1) % n; Q.push([k[i], k[j], f[j]], [k[i], f[j], f[i]]); }
    put(Q, col, o);
  };
  return K;
}

export const MODELS = {
  // Taverne : pan de bois sur soubassement, chaume à deux pans, grosse souche au pignon, enseigne et lanterne en potence, banc sous
  // la fenêtre. On monte par le soubassement, la lisse d'appui, la lisse haute, puis la rive du chaume (ou la souche, côté -X).
  tavern_z1: { spec: { fit: [6, 6.7], h: [5.6, 6.9], tris: 1408, nodes: [ROOF], socks: ['door', 'perch', 'sit'] }, build(m) {
    const H = 3.2, K = atelier(m, 'wall_plaster', 'roof_thatch', H), { B, S, F } = K, WIN = [[-1.72, 1.72], [0.95], [-1.5, 1.5], []], holes = WIN.map((L) => L.map((u) => [u - 0.47, u + 0.47]));
    K.wall(STONE, 0, 0.55, 0.06, { top: 1 }); K.wall(PLASTER, 0.55, H, 0, { top: 1 });
    K.belt(TIMBER, 0.55, 0.67, 0.05); K.belt(TIMBER, 1.03, 1.15, 0.07); K.belt(TIMBER, 1.68, 1.8, 0.07, { holes }); K.belt(TIMBER, 2.38, 2.5, 0.07); K.belt(TIMBER, 3.06, H, 0.08, { sides: [1, 3] });
    K.corners(TIMBER, 0.55, H);
    WIN.forEach((L, s) => L.forEach((u) => K.win(s, u, 1.17, 0.8, 0.83, { glass: AMBER, shut: s ? 0 : 0.36, cross: 2 })));
    for (const [s, u] of [[1, -0.75], [1, -1.75], [2, 0], [2, -2.25], [2, 2.25], [3, -1.7], [3, 1.7], [0, -2.6], [0, 2.6]]) K.post(s, u, 0.67, s % 2 ? 3.06 : 2.38);
    for (const [s, u0, u1] of [[1, -2.6, -1.85], [1, -0.85, -1.65], [1, 2.6, 1.9], [2, -0.9, -0.1], [2, 0.9, 0.1], [3, -2.6, -1.8], [3, 2.6, 1.8]]) K.brace(s, u0, 1.15, u1, 1.68);
    for (const [s, u] of [[0, -1.2], [0, 1.2], [0, 0], [2, -1.5], [2, 1.5], [2, 0]]) K.post(s, u, 2.5, 2.86, 0.14, 0.03);
    S(3, STONE, -0.62, 0.62, 0, 2.5, 0, 0.1, 'yd'); S(3, STONE, -0.4, 0.4, 2.5, H, 0, 0.1, 'ydY'); // souche de pierre au pignon : épaulement à 2,5 m
    K.door();
    B(TIMBER_L, -2.4, -1.04, 0.38, 0.45, W + 0.07, W + 0.44, ''); B(TIMBER, -2.32, -2.22, 0, 0.38, W + 0.1, W + 0.42, 'yY'); B(TIMBER, -1.22, -1.12, 0, 0.38, W + 0.1, W + 0.42, 'yY'); // banc
    B(IRON, 0.75, 0.81, 2.68, 2.74, W, W + 0.92, ''); K.G(box(0.04, 0.52, 0.04), IRON, [0.78, 2.5, W + 0.2], { rot: [0.8, 0, 0] }); // potence de l'enseigne
    B(PLANK, 0.74, 0.82, 2.1, 2.6, W + 0.28, W + 0.86, '', { v: 0.02 }); B(GOLD, 0.725, 0.835, 2.2, 2.48, W + 0.45, W + 0.69, 'yYzZ', { v: 0 }); B(CHALK, 0.72, 0.84, 2.4, 2.5, W + 0.43, W + 0.71, 'yYzZ', { v: 0 });
    for (const z of [0.34, 0.8]) B(IRON, 0.765, 0.795, 2.6, 2.68, W + z - 0.015, W + z + 0.015, 'yY');
    B(IRON, -0.81, -0.75, 2.52, 2.58, W, W + 0.44, ''); B(AMBER, -0.87, -0.69, 2.2, 2.44, W + 0.26, W + 0.44, 'yY', { v: 0 }); B(IRON, -0.9, -0.66, 2.44, 2.5, W + 0.23, W + 0.47, ''); // lanterne
    const tan = 0.8, ov = 0.42, D = W + ov, L = W + 0.3, y0 = H + 0.2 - ov * tan, y1 = y0 + D * tan;
    K.roofed(() => {
      for (const s of [1, 3]) { F(s, PLASTER, [[-W, H], [W, H], [0, H + W * tan + 0.1]], 0); K.brace(s, -1.5, H, -0.75, H + 1.1, 0.14); K.brace(s, 1.5, H, 0.75, H + 1.1, 0.14); K.belt(TIMBER, H + 1.1, H + 1.22, 0.05, { sides: [s], holes: [, [[-W - 1, -1.45], [1.45, W + 1]], , [[-W - 1, -1.45], [1.45, W + 1]]] }); }
      K.post(1, 0, H, H + 1.1, 0.16, 0.04); K.win(1, 0, H + 1.34, 0.5, 0.5, { glass: AMBER, sill: 0.09, lint: 0, cross: 1 });
      K.roof('x', THATCH, L, D, y0, y1, L, 0.26); K.roof('x', THATCH_L, L + 0.04, 1.05, y1 - 1.05 * tan + 0.07, y1 + 0.07, L + 0.04, 0.12, { v: 0.03 }); // chaume, puis le faîtage en seconde couche
      S(3, STONE, -0.4, 0.4, H, 6.4, -0.55, 0.1, 'y'); S(3, STONE_D, -0.48, 0.48, 6.4, 6.52, -0.63, 0.18, ''); S(3, STONE_K, -0.2, 0.2, 6.52, 6.6, -0.4, -0.05, 'y');
    });
    m.sock('perch', [-1.5, y0 + (ov - 0.12) * tan, W + 0.12]); m.sock('sit', [-1.72, 0.45, W + 0.25]);
  } },
};
