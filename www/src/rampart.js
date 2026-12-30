// www/src/rampart.js — Le haut des murs, lu sur les modèles tels qu'ils sont posés (pur, 0 DOM/Three/aléa). Une enceinte (bourg clos,
// fort, palissade, anneau du château) devient un parcours : une place juste par case (au milieu du dallage, à sa vraie hauteur, tournée
// vers les champs), reliée à la suivante. La ronde traverse les tours (ouvertes à l'étage du chemin de ronde) ; au portail, plus haut, on
// monte par l'échelle de la tour voisine et l'on passe au-dessus ; une poterne sans tours coupe le chemin : la ronde y fait demi-tour.
// On y accède par les pans à escalier (un tous les six pans environ), par les gradins de terre d'une palissade. Rien n'est gardé dans
// la partie : tout se calcule une fois par lieu, au premier usage. Lu par ward_posts, ward_wall, ward_fx, thing_at, gfx_town.
import { TC, townCell, SETTLEMENTS } from './settlement.js';
import { GATE_GROUPS, GATE_M, wallsOf } from './gate_frame.js';
import { shapeOf } from './shape.js';

const C = 2, TAU = Math.PI * 2, R2 = Math.hypot;
// Cotes des modèles (scripts/decor/walls.mjs, ramparts.mjs), en repère du jeu (+z : le bourg) : z du milieu du chemin par sorte de pièce ;
// demi-longueur du passage d'une tour ; échelle du dedans (z où monte le corps), échelle du dehors ; escalier d'un pan (x du pied et du
// palier avant étirement, z) ; ses marches (x du premier nez, x du bout, combien), les gradins d'une palissade (z) ; pas entre deux places d'une ronde (cases).
export const DECK = Object.freeze({ wall: -0.05, pal: -0.22, tower: 0, gate: 0.26, through: 1.15, hatch: 0.8, ladder: 1.86, stair: Object.freeze([0.95, -0.9, 0.64]), flight: Object.freeze([0.82, -0.8, 9]), bank: Object.freeze([0.62, -0.235, 3]), step: 0.8, every: 6 });
const STAIR = 'castle_wall_z5', PLAIN = 'castle_wall_walk';
const perch = (k, sy = 1) => ((shapeOf(k) || {}).perch || 0) * sy;
const K = (x, y) => (x + 4096) * 8192 + (y + 4096);

// Repère d'une pièce : point local (lx, lz) en mètres -> cases ; et l'inverse.
export function placeAt(p, lx, lz) { const c = Math.cos(p.rot), s = Math.sin(p.rot); return [p.x + (lx * c + lz * s) / C, p.y + (-lx * s + lz * c) / C]; }
const local = (p, x, y) => { const c = Math.cos(p.rot), s = Math.sin(p.rot), dx = (x - p.x) * C, dz = (y - p.y) * C; return [dx * c - dz * s, dx * s + dz * c]; };

// Pièces d'un lieu : { k, key, x, y, rot, sx, hl (demi-longueur du chemin), h (hauteur du dallage), z, q (0 : le tour du lieu, 1 : le château) }.
function piecesOf(t) {
  const L = [], pal = !!t.pal, deck = pal ? perch('wall_wood') : perch(STAIR);
  for (const w of wallsOf(t)) {
    if (w.k === 'tower') L.push({ k: 'tower', key: pal ? 'watchtower_wood' : 'watchtower_z2', x: w.x, y: w.y, rot: w.rot, sx: 1, hl: DECK.through, h: deck, z: DECK.tower, q: 0 });
    else { const sx = w.sx || (w.k === 'pal' ? 1.03 : 2.05); L.push({ k: w.k, key: w.k === 'pal' ? 'wall_wood' : PLAIN, x: w.x, y: w.y, rot: w.rot, sx, hl: GATE_M.len[w.k] * sx / 2, h: w.k === 'pal' ? perch('wall_wood') : perch(STAIR), z: DECK[w.k], q: 0 }); }
  }
  for (const g of GATE_GROUPS) if (g.town === t.id) L.push({ k: 'gate', key: 'castle_gate_z5', x: g.f.x, y: g.f.y, rot: g.f.rot, sx: g.f.sx, hl: g.f.hw, h: perch('castle_gate_z5', 1 + (g.f.sx - 1) * 0.45), z: DECK.gate, q: 0 });
  const cs = t.spots && t.spots.castle; // l'anneau du château : mêmes pièces, posées comme objets du bourg
  if (cs && cs.R) for (const p of t.props) if (R2(p.x - cs.x, p.y - cs.y) < cs.R + 2) {
    if (p.k === STAIR) L.push({ k: 'wall', key: STAIR, x: p.x, y: p.y, rot: p.rot, sx: p.sx || 1, hl: GATE_M.len.wall * (p.sx || 1) / 2, h: perch(STAIR), z: DECK.wall, q: 1 });
    else if (p.k === 'watchtower_z2') L.push({ k: 'tower', key: p.k, x: p.x, y: p.y, rot: p.rot, sx: 1, hl: DECK.through, h: perch(STAIR), z: DECK.tower, q: 1 });
  }
  return L;
}

// La pièce qui porte la case (x, y) et la place qu'on y tient : le portail et la tour l'emportent sur le pan qui file dessous.
function bestOf(L, x, y, q) {
  let b = null, bd = 2.6;
  for (const p of L) {
    if (p.q !== q || Math.abs(p.x - x) > 4 || Math.abs(p.y - y) > 4) continue;
    const [lx, lz] = local(p, x, y), over = Math.max(0, Math.abs(lx) - p.hl), d = R2(over, lz - p.z) - (p.k === 'gate' && !over ? 1.2 : p.k === 'tower' && over < 0.35 ? 0.6 : 0);
    if (d < bd) { bd = d; b = [p, p.k === 'tower' ? 0 : Math.max(-p.hl, Math.min(p.hl, lx))]; } // une tour : au milieu, on y entre et on en sort par la baie la plus proche (joint)
  }
  return b;
}
// La passerelle d'un écart : posée au milieu, un peu plus longue que lui, le mantelet vers les champs. { x, y, rot, len, h, q }
function plank(J, h, q) { const [x0, y0] = J.g0, [x1, y1] = J.g1; return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, rot: Math.atan2(-(y1 - y0), x1 - x0), len: J.gap + 0.35, h, q }; }
const near = (a, b) => R2(a.x - b.x, a.y - b.y);
// D'une pièce à la suivante, à la même hauteur : les points de passage [[x, y]…] (cases) entre les places a et b, et l'écart à combler d'une
// passerelle (gap, m, de g0 à g1) ; null : on ne passe pas (le mur aborde la tour du côté des champs, ou trop loin). Une tour s'ouvre par cinq
// baies, une tous les 45°, des flancs jusqu'au bourg.
const BAY = 1.25, EDGE = 1.36, GAP = 1.7;
function joint(a, b) {
  const A = a.p, B = b.p; if (A === B) return { W: [], gap: 0 };
  if (A.k === 'tower' && B.k === 'tower') return near(a, b) * C < 2 ? { W: [], gap: 0 } : null;
  if (A.k === 'tower' || B.k === 'tower') {
    const T = A.k === 'tower' ? A : B, p = T === A ? B : A, o = T === A ? b : a, at = (lx) => placeAt(p, lx, p.z), e = R2(at(-p.hl)[0] - T.x, at(-p.hl)[1] - T.y) < R2(at(p.hl)[0] - T.x, at(p.hl)[1] - T.y) ? -p.hl : p.hl;
    let lx = local(p, o.x, o.y)[0], q = at(lx), L = local(T, q[0], q[1]); const st = Math.sign(e - lx) * 0.1; // le long du mur, de la place vers la tour, jusqu'à son seuil ou au bout du pan
    for (let n = 0; n < 60 && R2(L[0], L[1]) > EDGE + 0.4 && Math.abs(e - lx) > 0.1; n++) { lx += st; q = at(lx); L = local(T, q[0], q[1]); }
    const E1 = at(e), rE = R2(E1[0] - T.x, E1[1] - T.y) * C, r = R2(L[0], L[1]), w = Math.atan2(L[0], L[1]), k = Math.max(-2, Math.min(2, Math.round(w / (Math.PI / 4)))) * Math.PI / 4, z = k + Math.max(-0.16, Math.min(0.16, w - k)), d = [Math.sin(z), Math.cos(z)]; // dans la baie, du côté où part le mur
    if (r > 0.3 && (L[0] * d[0] + L[1] * d[1]) / r < 0.72 || rE - EDGE > GAP) return null;
    const inn = placeAt(T, d[0] * BAY, d[1] * BAY), g = placeAt(T, d[0] * EDGE, d[1] * EDGE), W = r < BAY ? [inn] : [inn, q];
    return { W: T === A ? W : W.reverse(), gap: rE < EDGE + 0.1 ? 0 : R2(E1[0] - g[0], E1[1] - g[1]) * C, g0: g, g1: E1 };
  }
  const E = (p, o) => [placeAt(p, -p.hl, p.z), placeAt(p, p.hl, p.z)].sort((u, v) => R2(u[0] - o.x, u[1] - o.y) - R2(v[0] - o.x, v[1] - o.y))[0], ea = E(A, b), eb = E(B, a), g = R2(ea[0] - eb[0], ea[1] - eb[1]) * C;
  const ca = Math.cos(A.rot), sa = Math.sin(A.rot), cb = Math.cos(B.rot), sb = Math.sin(B.rot), D = ca * -sb + sa * cb; // les deux chemins se croisent-ils ?
  if (Math.abs(D) > 0.1) { const dx = b.x - a.x, dy = b.y - a.y, u = (dx * -sb + dy * -cb) / D, P = [a.x + ca * u, a.y - sa * u]; if (Math.abs(local(A, P[0], P[1])[0]) < A.hl + 0.4 && Math.abs(local(B, P[0], P[1])[0]) < B.hl + 0.4) return { W: [P], gap: 0 }; }
  if (g < 0.35 || near(a, b) * C < 0.5) return { W: Math.abs(D) > 0.1 ? [ea, eb] : [], gap: 0 };
  const ux = (eb[0] - ea[0]) * C / g, uy = (eb[1] - ea[1]) * C / g; // des planches dans le prolongement du chemin, jamais en travers
  return g < GAP && Math.abs(ux * ca - uy * sa) > 0.8 && Math.abs(ux * cb - uy * sb) > 0.8 ? { W: [ea, eb], gap: g, g0: ea, g1: eb } : null;
}
// Passe-t-on de la place a à la place b ? Même hauteur et de plain-pied, ou tour contre portail (par l'échelle et la plate-forme).
const link = (a, b) => near(a, b) < 3.4 && (Math.abs(a.h - b.h) < 0.4 ? !!joint(a, b) : /^(tower gate|gate tower)$/.test(a.p.k + ' ' + b.p.k) && near(a.p, b.p) * C - Math.max(a.p.k === 'gate' ? a.p.hl : 0, b.p.k === 'gate' ? b.p.hl : 0) < 2.4);

// Le tour q d'un lieu, dans l'ordre des angles : places { cx, cy (case), x, y (cases, au milieu du dallage), h, p (pièce) } ajoutées à
// `out` ; nx / pv : la place suivante / précédente d'une ronde (-1 : le chemin s'arrête là).
function ring(t, L, q, cells, out) {
  const cs = q ? t.spots.castle : t, k0 = out.pos.length, S = [], used = new Set();
  for (const [x, y] of cells) { const b = bestOf(L, x, y, q); if (!b) continue; const at = placeAt(b[0], b[1], b[0].z); S.push({ cx: x, cy: y, x: at[0], y: at[1], h: b[0].h, p: b[0] }); used.add(b[0]); }
  for (const p of L) if (p.q === q && p.k === 'tower' && !used.has(p)) S.push({ cx: Math.round(p.x), cy: Math.round(p.y), x: p.x, y: p.y, h: p.h, p }); // une tour hors de toute case de mur : on la traverse quand même
  if (S.length < 8) return;
  for (const o of S) o.a = Math.atan2(o.y - cs.y, o.x - cs.x);
  S.sort((a, b) => a.a - b.a || a.cx - b.cx || a.cy - b.cy);
  out.pos.push(...S); const n = S.length, way = [];
  const T = new Set(); // une tour : toujours une place, une seule
  for (let i = 0; i < n; i++) { const p = S[i].p, l = way.length ? S[way[way.length - 1]] : null; if (p.k === 'tower' ? !T.has(p) : !l || near(l, S[i]) >= DECK.step || (p.k === 'gate') !== (l.p.k === 'gate')) { way.push(i); if (p.k === 'tower') T.add(p); } }
  while (way.length > 8 && near(S[way[0]], S[way[way.length - 1]]) < DECK.step) way.pop();
  const GP = L.filter((p) => p.k === 'gate' && p.q === q), cost = (i, j) => { // l'écart à enjamber entre deux places ; 9 : on ne passe pas (jamais au ras d'un portail, plus haut que le mur : il faut ses tours)
    const a = S[i], b = S[j]; if (!link(a, b)) return 9; const J = Math.abs(a.h - b.h) < 0.4 ? joint(a, b) : null, m = J && (J.W[0] || [(a.x + b.x) / 2, (a.y + b.y) / 2]);
    return !J ? 0 : a.p.k !== 'gate' && b.p.k !== 'gate' && GP.some((g) => { const [u, v] = local(g, m[0], m[1]); return Math.abs(u) < g.hl - 0.1 && Math.abs(v) < 1.2; }) ? 9 : J.gap;
  };
  for (let j = 0; j < way.length; j++) { // un pan court sauté par le pas de la ronde : il reprend sa place s'il fait le pont ; un bout de mur à l'écart en sort
    const a = way[j], b = way[(j + 1) % way.length], c = way[(j + 2) % way.length], c0 = cost(a, b); if (c0 <= 0.25) continue;
    if (way.length > 9 && S[b].p.k !== 'gate' && S[b].p.k !== 'tower' && c0 + cost(b, c) > cost(a, c) + 0.2) { way.splice((j + 1) % way.length, 1); j = Math.max(-1, j - 2); continue; }
    let bk = -1, bc = c0 - 0.2; for (let k = (a + 1) % n; k !== b; k = (k + 1) % n) { const v = cost(a, k) + cost(k, b); if (v < bc) { bc = v; bk = k; } }
    if (bk >= 0) { way.splice(j + 1, 0, bk); j--; }
  }
  const m = way.length; for (let i = 0; i < n; i++) { out.nx.push(-1); out.pv.push(-1); }
  for (let j = 0; j < m; j++) { const a = way[j], b = way[(j + 1) % m]; if (cost(a, b) < 9) { out.nx[k0 + a] = k0 + b; out.pv[k0 + b] = k0 + a; const J = Math.abs(S[a].h - S[b].h) < 0.4 ? joint(S[a], S[b]) : null; if (J && J.gap > 0.25) out.planks.push(plank(J, S[a].h, q)); } }
  for (let i = 0; i < n; i++) if (!way.includes(i)) { let bj = way[0]; for (const j of way) if (near(S[j], S[i]) < near(S[bj], S[i])) bj = j; out.to[k0 + i] = k0 + bj; } // place de passage : elle renvoie à la place de ronde la plus proche
  const seen = new Set();
  for (const w of way) { // tronçons d'un seul tenant (un tour complet, ou l'arc entre deux poternes)
    let k = k0 + w; if (seen.has(k)) continue; let first = k; while (out.pv[first] >= 0 && out.pv[first] !== k) first = out.pv[first];
    const arc = []; for (let j = first; j >= 0 && !seen.has(j); j = out.nx[j]) { seen.add(j); arc.push(j); }
    if (arc.length > 3) out.arcs.push({ ks: arc, loop: out.nx[arc[arc.length - 1]] === arc[0], q });
  }
}

// Accès d'un tronçon : pans à escalier répartis (le modèle change : wallKey), gradins d'une palissade. { k (place d'arrivée), x, y (case
// du pied, à vérifier libre par ward_posts), foot, land : points du chemin en cases, p }.
function stairs(t, arc, out) {
  const P = [], got = new Set(); // pièces du tronçon, dans l'ordre
  for (const k of arc.ks) { const o = out.pos[k]; if ((o.p.k === 'wall' || o.p.k === 'pal') && !got.has(o.p)) { got.add(o.p); P.push(o.p); } }
  const every = P[0] && P[0].k === 'pal' ? DECK.every * 2 : DECK.every, long = P.filter((p) => p.k === 'pal' || p.sx >= 1.5), Q = long.length ? long : P.slice().sort((a, b) => b.sx - a.sx).slice(0, 1), n = Math.max(1, Math.round(Q.length / every));
  for (let j = 0; j < n && Q.length; j++) {
    const i0 = Math.floor(((j + 0.5) * Q.length) / n); let best = null;
    for (const o of [0, 1, -1, 2, -2, 3, -3]) { // le pied de l'escalier donne sur du libre : ni maison, ni rempart, ni portail ; ses marches ne montent pas dans une tour
      const p = Q[i0 + o]; if (!p || out.acc.some((a) => a.p === p)) continue;
      const st = p.k === 'pal' ? [0, 0, 1.1] : [DECK.stair[0] * p.sx, DECK.stair[1] * p.sx, DECK.stair[2]], b = placeAt(p, st[0], 2.3), x = Math.round(b[0]), y = Math.round(b[1]), c = townCell(x, y);
      const a = { p, x, y, foot: placeAt(p, st[0], p.k === 'pal' ? 1.1 : st[2]), land: placeAt(p, st[1], p.k === 'pal' ? p.z : st[2]), h: p.h };
      a.bad = (c === TC.LOT || c === TC.WALL || c === TC.GATE ? 1 : 0) + (p.k !== 'pal' && out.L.some((T) => (T.k === 'tower' || T.k === 'gate') && [a.foot, a.land].some((q) => R2(q[0] - T.x, q[1] - T.y) * C < (T.k === 'gate' ? T.hl + 0.5 : 2.1))) ? 2 : 0);
      if (!best || a.bad < best.bad) best = a; if (!a.bad) break;
    }
    if (!best || best.bad & 1 || (best.bad && n > 1)) continue;
    const top = { x: placeAt(best.p, best.p.k === 'pal' ? 0 : DECK.stair[1] * best.p.sx, best.p.z) }; let k = -1, bd = 9;
    for (const q of arc.ks) { const d = R2(out.pos[q].x - top.x[0], out.pos[q].y - top.x[1]) + (out.pos[q].p === best.p ? 0 : 0.6); if (d < bd) { bd = d; k = q; } }
    best.k = k; if (best.p.k === 'wall') best.p.key = STAIR; out.acc.push(best);
  }
}

const MADE = new Map();
// Le haut des murs du lieu t : { pos, nx, pv, to, arcs, acc, planks (passerelles), L (pièces) } ; null sans enceinte où marcher.
export function rampartOf(t) {
  if (!t || !t.walls) return null; if (MADE.has(t)) return MADE.get(t);
  const cs = t.spots && t.spots.castle, castle = !!(cs && cs.R && t.props), out = { pos: [], nx: [], pv: [], to: {}, arcs: [], acc: [], planks: [], L: [] }; MADE.set(t, null);
  if (!t.walls.some((w) => w.k === 'wall' || w.k === 'pal') || !SETTLEMENTS.includes(t)) return null;
  out.L = piecesOf(t); const R = (t.plan ? t.plan.W * 1.45 : t.r + 1) + 2, A = [[], []];
  for (let y = Math.floor(t.y - R); y <= t.y + R; y++) for (let x = Math.floor(t.x - R); x <= t.x + R; x++) { const c = townCell(x, y); if (c === TC.WALL || c === TC.GATE) A[castle && R2(x - cs.x, y - cs.y) < cs.R + 1.5 ? 1 : 0].push([x, y]); }
  for (const q of castle ? [0, 1] : [0]) ring(t, out.L, q, A[q], out);
  if (!out.arcs.length) return null;
  for (const a of out.arcs) stairs(t, a, out);
  MADE.set(t, out); return out;
}

// Modèle d'une pièce de l'enceinte, pour l'œil (gfx_town) et pour la grimpe (thing_at) : [clé, étirement par défaut].
export function wallKey(t, w) {
  if (w.k === 'tower') return [t.pal ? 'watchtower_wood' : 'watchtower_z2', 1];
  if (w.k === 'pal') return ['wall_wood', 1.03];
  const M = rampartOf(t), p = M && M.L.find((q) => q.k === 'wall' && q.q === 0 && q.x === w.x && q.y === w.y);
  return [p ? p.key : PLAIN, 2.05];
}

wallKey.planks = (t) => { const M = rampartOf(t); return M ? M.planks : []; };

// Vers les champs, depuis la place o : direction unité (cases).
export function outward(o) { return [-Math.sin(o.p.rot), -Math.cos(o.p.rot)]; }
// Le chemin que suit un corps de la place a à la place b : [[x, y, h, 'climb' | '']…] en cases et mètres, b compris. Entre tour et portail, on
// passe par l'échelle du dedans et la plate-forme.
export function routeTo(a, b, hiA = 0, hiB = 0) {
  const T = a.p.k === 'tower' && (hiA || b.p.k === 'gate') ? a.p : b.p.k === 'tower' && (hiB || a.p.k === 'gate') ? b.p : null, top = perch('watchtower_z2');
  if (!T) { const J = joint(a, b); return (J ? J.W : []).map((w) => [w[0], w[1], b.h, '']).concat([[b.x, b.y, b.h, '']]); }
  const inn = placeAt(T, 0, DECK.hatch), mid = placeAt(T, 0, 0), up = [[inn[0], inn[1], T.h, ''], [inn[0], inn[1], top, 'climb'], [mid[0], mid[1], top, '']];
  if (a === b) return hiB ? up : [[inn[0], inn[1], top, ''], [inn[0], inn[1], T.h, 'climb'], [b.x, b.y, b.h, '']]; // monter guetter sur la plate-forme, en redescendre
  if (T === a.p) return (hiA ? [] : up).concat([[b.x, b.y, b.h, '']]);
  return [[mid[0], mid[1], top, '']].concat(hiB ? [] : [[inn[0], inn[1], top, ''], [inn[0], inn[1], T.h, 'climb'], [b.x, b.y, b.h, '']]);
}
// Durée d'un chemin, en pas de simulation : 1,25 m/s à pied, 0,9 m/s à l'échelle.
export function routeTicks(from, R) { let n = 0, p = from; for (const q of R) { n += R2(q[0] - p[0], q[1] - p[1]) * C / 1.25 + Math.abs(q[2] - p[2]) / 0.9 * (q[3] ? 1 : 0.4); p = q; } return Math.max(6, Math.round(n * 10)); }
rampartOf.key = K; rampartOf.top = () => perch('watchtower_z2'); rampartOf.TAU = TAU;
// La volée d'un accès, lue sur le modèle : les marches d'un pan, les gradins de terre d'une palissade (stair_walk.js, rampart_fx.js).
rampartOf.steps = (A) => { const p = A.p, pal = p.k === 'pal', [a, b, n] = pal ? DECK.bank : DECK.flight, at = (v) => (pal ? placeAt(p, 0, v) : placeAt(p, v * p.sx, DECK.stair[2])).map((c) => c * C); return A.st || (A.st = { a: at(a), b: at(b), n, w: pal ? 1.05 : 0.34 }); };
