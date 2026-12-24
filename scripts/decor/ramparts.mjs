// scripts/decor/ramparts.mjs — Ce que le guet parcourt : la courtine à large chemin de ronde, la tour de pierre et la tour de bois, toutes
// deux OUVERTES à l'étage du chemin de ronde. On entre dans la tour par un flanc, on en sort par l'autre ; une échelle intérieure mène, par
// une trappe, à la plate-forme (5 m), d'où l'on passe de plain-pied au-dessus du portail voisin (castle_gate_z5, walls.mjs). Écrites façade
// +Z vers les champs puis tournées (turn) : dans le jeu, +Z regarde le bourg. Les cotes que le jeu lit (hauteur du dallage, trappe, échelles)
// sont dans www/src/rampart.js (DECK) ; un test compare les deux.
import { lathe, cyl, box, quad } from './kit.mjs';
import { KIT } from './walls.mjs';

const { PI, tone, pick, B, extrude, xpoly, spike, facing, facingR, MOSS, paving, turn, ASH, ASH_CORE, ASH_DARK, ASH_LIGHT, VOID, LOG, CUT, TIMBER, PLANK, EARTH } = KIT;
const B2 = (m, mat, col, at, size, yaw, o = {}) => m.put(box(size[0], size[1], size[2]), mat, col, { at, rot: [0, yaw, 0], ao: 0, jit: 0.04, ...o }); // boîte tournée autour de Y
const HX = 0.34, HZ = [-1.12, -0.42]; // trappe de la plate-forme (avant le demi-tour : -Z = côté du bourg)
// Dalle de plate-forme percée de sa trappe : le contour convexe [x, z] coupé en quatre morceaux autour du trou, tiré de y0 à y1.
function cut(P, ax, v, sg) { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = sg * (a[ax] - v), db = sg * (b[ax] - v); if (da >= 0) o.push(a); if ((da < 0) !== (db < 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; }
function hatched(m, mat, col, P, y0, y1, o) {
  const mid = cut(cut(P, 0, -HX, 1), 0, HX, -1);
  for (const q of [cut(P, 0, -HX, -1), cut(P, 0, HX, 1), cut(mid, 1, HZ[1], 1), cut(mid, 1, HZ[0], -1)]) if (q.length > 2) m.put(extrude(q, y0, y1, (p, y) => [p[0], y, p[1]]), mat, col, { ao: 0, jit: 0.04, ...o });
}
function ladder(m, mat, y0, y1, z, dir, step = 0.36) { // montants et barreaux ; dir : côté de l'échelle où l'on grimpe
  for (const d of [-1, 1]) B(m, mat, TIMBER, d * 0.25, d * 0.31, y0, y1, z - 0.03, z + 0.03, { ao: 0.1 });
  for (let y = y0 + step; y < y1 - 0.12; y += step) B(m, mat, tone(PLANK[2], 1.05), -0.33, 0.33, y - 0.045, y, z + dir * 0.02, z + dir * 0.075, { ao: 0 });
}

export const MODELS = {
  // Courtine à large chemin de ronde : même parement que castle_wall_z5, mais dallée sur 1,4 m, sans escalier : deux gardes s'y croisent.
  // Côté bourg, trois contreforts et un bandeau portent le bord du dallage, un rebord bas arrête le pied.
  castle_wall_walk: { spec: { fit: [2.06, 1.86], h: [3.4, 3.5], tris: 1500, socks: ['perch'] }, build(m) {
    const S = 'stone_castle', D = 'stone_castle_dark', L = 1.02, ZO = 0.72, ZB = -0.78, ZI = -0.92, WALK = 2.3, PI0 = 0.46, PO = 0.8;
    m.put(xpoly([[ZO, 0], [0.88, 0], [ZO, 0.5]], -L, L), D, ASH_DARK, { jit: 0.04 }); // talus
    B(m, D, ASH_CORE, -L, L, 0, WALK, ZB, ZO, { jit: 0.03 }); // âme du mur
    facingR(m, S, ASH, 'z', ZO, 1, -L, L, 0.5, 2.0, { h: 0.3, sagRow: 3 });
    for (const x of [-0.62, 0.05, 0.72]) B(m, S, ASH_LIGHT, x - 0.17, x + 0.17, 1.17, 1.3, ZO, ZO + 0.09, { ao: 0 }); // la ligne de prises
    m.put(quad([0.015, 1.34, ZO + 0.02], [0.085, 1.34, ZO + 0.02], [0.085, 1.96, ZO + 0.02], [0.015, 1.96, ZO + 0.02]), D, VOID, { jit: 0, ao: 0 }); // archère
    for (let i = 0; i < 6; i++) { const x = -0.85 + i * 0.34; m.put(xpoly([[ZO, 1.98], [PO, 2.12], [PO, 2.2], [ZO, 2.2]], x - 0.07, x + 0.07), D, ASH_DARK, { ao: 0 }); } // corbeaux sous le parapet
    B(m, D, ASH_DARK, -L, L, 2.2, WALK, PI0, PO + 0.02, { ao: 0 }); B(m, D, ASH_CORE, -L, L, WALK, 2.95, PI0, PO, { ao: 0 }); // bandeau, parapet
    facingR(m, S, ASH, 'z', PO, 1, -L, L, WALK, 2.95, { h: 0.33, ao: 0 }); facingR(m, S, ASH, 'z', PI0, -1, -L, L, WALK, 2.95, { h: 0.33, ao: 0 });
    [-0.765, -0.255, 0.255, 0.765].forEach((x, i) => { const hb = i === 1 ? 3.2 : 3.39; B(m, S, i === 1 ? tone(pick(m, ASH), 1.2) : pick(m, ASH), x - 0.115, x + 0.115, 2.95, hb, PI0, PO, { ao: 0, jit: 0.04 }); B(m, S, i === 1 ? ASH_LIGHT : MOSS, x - 0.125, x + 0.125, hb, hb + 0.06, PI0 - 0.02, PO + 0.02, { ao: 0, jit: 0.03 });  }); // 4 merlons de 0,23 m, un rompu, mousse sur les coiffes
    paving(m, S, ASH, 2.954, -L, L, PI0, PO, 5, 1); paving(m, S, [ASH_LIGHT, 0x4f5156, 0x5b5c5f], WALK + 0.004, -L, L, ZI + 0.12, PI0, 5, 3); // dessus du parapet, dalles
    facingR(m, S, ASH, 'z', ZB, -1, -L, L, 0, 1.86, { h: 0.31 }); // parement du bourg, entre les contreforts
    for (const x of [-0.68, 0, 0.68]) { B(m, D, ASH_CORE, x - 0.12, x + 0.12, 0, 1.86, ZI, ZB, { jit: 0.03 }); facing(m, S, ASH, 'z', ZI, -1, x - 0.12, x + 0.12, 0, 1.86, { h: 0.31, len: 0.5, proud: 0 }); m.put(xpoly([[ZB, 1.62], [ZI, 1.86], [ZB, 1.86]], x - 0.24, x + 0.24), D, ASH_DARK, { ao: 0 }); } // contreforts et leurs corbeaux
    B(m, D, ASH_DARK, -L, L, 1.86, WALK, ZI, ZB, { ao: 0, jit: 0.03 }); facing(m, S, [ASH_LIGHT, 0x505257], 'z', ZI, -1, -L, L, 1.86, 2.26, { h: 0.4, len: 0.42, ao: 0, proud: 0 }); // bandeau qui porte le dallage
    B(m, S, ASH_LIGHT, -L, L, WALK, WALK + 0.09, ZI - 0.02, ZI + 0.12, { ao: 0, jit: 0.04 }); // rebord
    m.sock('perch', [0, WALK, -0.1]); turn(m);
  } },

  // Tour de rempart : fût à huit pans plein jusqu'au chemin de ronde (2,3 m) ; à cet étage, un mur à archères vers les champs et des piliers
  // ailleurs : la ronde la traverse. Plate-forme en encorbellement à 5 m sous son toit de bardeaux, trappe et échelle intérieure ; parapet
  // ouvert sur les flancs (vers le portail) et devant l'échelle du dehors (côté bourg, barreaux tous les 0,4 m).
  watchtower_z2: { spec: { fit: [2.9, 3.3], h: [8.4, 8.5], tris: 1500, nodes: ['roof_detachable'], socks: ['perch'] }, build(m) {
    const S = 'tower_wall', R = 'tower_roof', RS = 1.385, RB = 1.537, RC = 1.62, b = 0.075, AP = Math.cos(PI / 8), STONE = 0x4c453f, WOODC = 0x3a2a1d, WALK = 2.3, TOP = 5, W8 = 2 * Math.sin(PI / 8);
    const oct = (r) => Array.from({ length: 8 }, (_, k) => { const a = (k + 0.5) * PI / 4; return [Math.sin(a) * r, Math.cos(a) * r]; });
    const st = (k) => tone(STONE, 0.93 + 0.14 * (k % 3) / 2);
    m.put(lathe([[RB, 0], [RS, 0.9], [RS, 1.3], [RS + b, 1.3], [RS + b, 1.4], [RS, 1.4], [RS, 2.2], [RS + b, 2.2], [RS + b, WALK], [0, WALK]], 8), S, STONE, { rot: [0, PI / 8, 0], jit: 0.035, ao: 0.22, shade: (x, y, z) => (0.9 + 0.2 * ((Math.round(Math.atan2(x, z) / (PI / 4)) + 8) % 3) / 2) * (y > 2.25 ? 0.95 : 1) }); // talus, fût, sol de l'étage
    for (const k of [7, 0, 1]) { const a = k * PI / 4, r = RS * AP - 0.14; B2(m, S, st(k), [Math.sin(a) * r, 3.45, Math.cos(a) * r], [RS * W8 + 0.02, 2.3, 0.28], a); for (const y of [2.75, 4.05]) B2(m, S, tone(STONE, 1.06), [Math.sin(a) * (r + 0.15), y, Math.cos(a) * (r + 0.15)], [RS * W8 + 0.07, 0.1, 0.13], a); } // mur à archères, deux bandeaux : les prises
    for (const k of [2, 3, 4, 5, 6]) { const a = k * PI / 4, r = RS * AP - 0.12; B2(m, S, st(k), [Math.sin(a) * r, 4.42, Math.cos(a) * r], [RS * W8, 0.36, 0.24], a); } // linteaux des baies
    for (const k of [2, 3, 4, 5]) { const a = (k + 0.5) * PI / 4, r = RS - 0.13; B2(m, S, tone(STONE, 1.04), [Math.sin(a) * r, 3.27, Math.cos(a) * r], [0.13, 1.94, 0.2], a); B2(m, S, tone(STONE, 1.14), [Math.sin(a) * r, 4.2, Math.cos(a) * r], [0.27, 0.1, 0.27], a); } // piliers et chapiteaux
    m.put(lathe([[RS, 4.55], [RC, 4.9], [RC, TOP]], 8), S, STONE, { rot: [0, PI / 8, 0], jit: 0.035, ao: 0 }); // encorbellement
    hatched(m, S, tone(STONE, 0.85), oct(RC), 4.72, TOP);
    for (const k of [7, 0, 1, 3, 5]) { const a = k * PI / 4, r = RC * AP - 0.1; B2(m, S, st(k), [Math.sin(a) * r, 5.375, Math.cos(a) * r], [RC * W8, 0.75, 0.2], a); } // parapet
    for (const d of [-1, 1]) { const x = RC * AP; B(m, S, st(1), d * (x - 0.2), d * x, TOP, 5.75, 0.14, 0.62, { ao: 0 }); } // flancs : un merlon, puis le passage vers le portail
    for (let k = 0; k < 8; k++) { const c = (k + 0.5) * PI / 4; B2(m, S, tone(WOODC, 1.1), [Math.sin(c) * (RC - 0.12), 6.12, Math.cos(c) * (RC - 0.12)], [0.13, 2.24, 0.13], c); } // poteaux du toit
    const slit = (a, y) => { const r = RS * AP + 0.012, t = [Math.cos(a), -Math.sin(a)], n = [Math.sin(a), Math.cos(a)], p = (u, v, q = r) => [n[0] * q + t[0] * u, v, n[1] * q + t[1] * u]; m.put(quad(p(-0.045, y), p(0.045, y), p(0.045, y + 0.6), p(-0.045, y + 0.6)), S, VOID, { jit: 0, ao: 0 });
      if (y > WALK) { const q = RS * AP - 0.29; m.put(quad(p(0.09, y, q), p(-0.09, y, q), p(-0.09, y + 0.6, q), p(0.09, y + 0.6, q)), S, 0x6f7a86, { jit: 0, ao: 0 }); } }; // archère : la nuit dehors, le jour dedans
    slit(0, 3.05); slit(PI / 4, 3.05); slit(-PI / 4, 3.05); slit(PI / 2, 1.55); slit(-PI / 2, 1.55); slit(0, 1.5);
    const ZL = -(RC * AP) - 0.035; // échelle du dehors : montants plaqués à l'encorbellement, barreaux en saillie
    for (const d of [-1, 1]) { B(m, S, WOODC, d * 0.25, d * 0.31, 0, 5.6, ZL - 0.03, ZL + 0.03, { ao: 0.2 }); B(m, S, tone(WOODC, 0.85), d * 0.25, d * 0.31, 1.6, 1.66, ZL, -(RS * AP) + 0.02, { ao: 0 }); }
    for (let k = 1; k <= 13; k++) B(m, S, tone(WOODC, 1.2), -0.34, 0.34, k * 0.4 - 0.05, k * 0.4, ZL - 0.085, ZL - 0.025, { ao: 0 });
    ladder(m, S, WALK, 5.55, HZ[0] - 0.02, 1); // échelle du dedans, au bord de la trappe
    m.in('roof_detachable', () => {
      m.put(lathe([[0, 7.17], [2.05, 7.0], [1.2, 7.45], [0, 8.3]], 8), R, 0x3e2b1c, { rot: [0, PI / 8, 0], jit: 0.06, ao: 0 });
      m.put(spike(0.06, 0.3, 4), R, 0x2a2420, { at: [0, 8.3, 0], ao: 0 }); // on tient debout, casqué, sous le toit (2 m)
    });
    m.sock('perch', [0, TOP, 0]); turn(m);
  } },

  // Tour des palissades : coffre de rondins et de terre jusqu'au pas de tir (1,36 m), quatre poteaux, bardage vers les champs, étage ouvert sur
  // les flancs et le bourg ; plate-forme de planches à 5 m, trappe, échelles et toit de bardeaux comme la tour de pierre.
  watchtower_wood: { spec: { fit: [2.9, 3.3], h: [8.05, 8.25], tris: 1900, nodes: ['roof_detachable'], socks: ['perch'] }, build(m) {
    const W = 'wood_log', P = 'wood_plank', E = 'earth_bank', R = 'tower_roof', X = 1.27, WALK = 1.36, TOP = 5;
    B(m, E, EARTH, -X + 0.06, X - 0.06, 0, WALK - 0.06, -X + 0.06, X - 0.06, { jit: 0.05 }); // terre du coffre
    for (let i = 0; i < 5; i++) for (const d of [-1, 1]) { const y = 0.13 + i * 0.26, r = 0.128; // rondins empilés, croisés aux angles
      m.put(cyl(r, r, 2 * X + 0.2, 6), W, tone(pick(m, LOG), m.r(0.9, 1.1)), { at: [0, y, d * (X - 0.05)], rot: [0, 0, PI / 2], smooth: true, ao: 0.2 }); m.put(cyl(r, r, 2 * X + 0.2, 6), W, tone(pick(m, LOG), m.r(0.86, 1.06)), { at: [d * (X - 0.05), y, 0], rot: [PI / 2, 0, 0], smooth: true, ao: 0.2 }); }
    for (let i = 0; i < 6; i++) B(m, P, tone(pick(m, PLANK), m.r(0.95, 1.12)), -X, X, WALK - 0.06, WALK, -X + i * 2 * X / 6 + 0.01, -X + (i + 1) * 2 * X / 6 - 0.01, { ao: 0 }); // plancher de l'étage
    const PX = 0.66; for (const d of [-1, 1]) for (const [x, z] of [[d * X, X], [d * PX, -X]]) m.put(cyl(0.1, 0.115, 7.1, 6), W, tone(TIMBER, 1.1), { at: [x, 3.55, z], smooth: true, ao: 0.15 }); // poteaux ; ceux du bourg rentrés de 60 cm : un rempart en biais entre par l'angle
    for (let i = 0; i < 8; i++) { const x = -X + (i + 0.5) * 2 * X / 8, h = m.r(2.85, 3.05), c = tone(pick(m, LOG), m.r(0.9, 1.1)); m.put(cyl(0.125, 0.135, h - 0.9, 6, true), W, c, { at: [x, 0.6 + h / 2 - 0.15, X + 0.02], smooth: true, ao: 0 }); m.put(spike(0.125, 0.3, 6), W, CUT, { at: [x, h + 0.15, X + 0.02], ao: 0 }); } // pieux appointés vers les champs
    for (const y of [1.28, 2.5]) m.put(cyl(0.05, 0.05, 2 * X + 0.1, 6), W, TIMBER, { at: [0, y, X + 0.17], rot: [0, 0, PI / 2], smooth: true, ao: 0 }); // lisses : les prises
    for (const d of [-1, 1]) { B(m, W, TIMBER, d * (X - 0.06), d * (X + 0.06), 4.6, 4.78, -X, X, { ao: 0 }); B(m, W, TIMBER, -X, X, 4.6, 4.78, d * X - 0.06, d * X + 0.06, { ao: 0 }); // sablières
      m.put(cyl(0.05, 0.05, 1.0, 5), W, TIMBER, { at: [d * X, 4.28, X - 0.34], rot: [-PI / 4, 0, 0], ao: 0 }); m.put(cyl(0.05, 0.05, 1.0, 5), W, TIMBER, { at: [d * (X - 0.34), 4.28, X], rot: [0, 0, d * PI / 4], ao: 0 }); m.put(cyl(0.05, 0.05, 0.9, 5), W, TIMBER, { at: [d * (PX + 0.31), 4.3, -X], rot: [0, 0, -d * PI / 4], ao: 0 }); } // liens d'angle, au-dessus des têtes
    hatched(m, P, PLANK[0], [[-1.45, -1.45], [-1.45, 1.45], [1.45, 1.45], [1.45, -1.45]], 4.78, TOP - 0.03); // plate-forme
    for (let i = 0; i < 7; i++) { const x0 = -1.45 + i * 2.9 / 7, x1 = x0 + 2.9 / 7 - 0.015; for (const [za, zb] of x1 > -HX && x0 < HX ? [[-1.45, HZ[0]], [HZ[1], 1.45]] : [[-1.45, 1.45]]) m.put(quad([x0, TOP, zb], [x1, TOP, zb], [x1, TOP, za], [x0, TOP, za]), P, tone(pick(m, PLANK), m.r(0.95, 1.15)), { jit: 0, ao: 0 }); }
    const rail = (x0, x1, z0, z1) => { for (let i = 0; i < 4; i++) B(m, P, tone(pick(m, PLANK), m.r(0.9, 1.1)), x0, x1, TOP - 0.05 + i * 0.2, TOP + 0.13 + i * 0.2, z0, z1, { ao: 0 }); }; // garde-corps de planches
    rail(-1.47, 1.47, 1.4, 1.47); for (const d of [-1, 1]) { rail(d * 1.4, d * 1.47, 0.16, 1.4); rail(d * 1.4, d * 1.47, -1.45, -0.6); rail(d * 0.45, d * 1.47, -1.47, -1.4); }
    const ZL = -1.51; for (const d of [-1, 1]) B(m, W, TIMBER, d * 0.25, d * 0.31, 0, 5.6, ZL - 0.03, ZL + 0.03, { ao: 0.2 });
    for (let k = 1; k <= 13; k++) B(m, W, tone(TIMBER, 1.25), -0.34, 0.34, k * 0.4 - 0.05, k * 0.4, ZL - 0.085, ZL - 0.025, { ao: 0 }); // échelle du dehors
    ladder(m, W, WALK, 5.55, HZ[0] - 0.02, 1);
    m.in('roof_detachable', () => {
      m.put(lathe([[0, 7.15], [2.5, 6.97], [1.3, 7.5], [0, 7.95]], 4), R, 0x40301f, { rot: [0, PI / 4, 0], jit: 0.06, ao: 0 });
      m.put(spike(0.06, 0.3, 4), R, 0x2a2420, { at: [0, 8.0, 0], ao: 0 });
    });
    m.sock('perch', [0, TOP, 0]); turn(m);
  } },

  // Passerelle de planches entre deux ouvrages que l'angle du mur écarte (rampart.js : planks) : 1 m de long, dessus à 1 m, étirée à la
  // longueur et à la hauteur voulues ; deux chevalets la portent, un mantelet de planches abrite du côté des champs.
  rampart_plank: { spec: { fit: [1.0, 1.15], h: [1.4, 1.5], tris: 400, socks: ['perch'] }, build(m) {
    const W = 'wood_log', P = 'wood_plank';
    for (let i = 0; i < 6; i++) B(m, P, tone(pick(m, PLANK), m.r(0.95, 1.12)), -0.5 + i / 6 + 0.004, -0.5 + (i + 1) / 6 - 0.004, 0.965, 1, -0.52, 0.5, { ao: 0 });
    for (const z of [-0.4, 0.38]) B(m, W, TIMBER, -0.5, 0.5, 0.915, 0.965, z - 0.05, z + 0.05, { ao: 0 }); // longerons
    for (const x of [-0.32, 0.32]) { for (const d of [-1, 1]) B(m, W, tone(TIMBER, 1.1), x - 0.04, x + 0.04, 0, 0.93, d * 0.42 - 0.045, d * 0.42 + 0.045, { ao: 0.15 }); B(m, W, TIMBER, x - 0.025, x + 0.025, 0.42, 0.47, -0.42, 0.42, { ao: 0.1 }); }
    for (let i = 0; i < 4; i++) B(m, P, tone(pick(m, PLANK), m.r(0.9, 1.1)), -0.5 + i / 4 + 0.006, -0.5 + (i + 1) / 4 - 0.006, 0.96, 1.4 + 0.03 * (i % 2), 0.5, 0.54, { ao: 0 }); // mantelet
    m.sock('perch', [0, 1, 0]); turn(m);
  } }
};
