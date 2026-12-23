// www/src/gate_frame.js — Le cadre de chaque portail d'enceinte (pur : ni Three, ni page, ni aléa). Ce qui est dessiné et ce qui se
// passe sortent des mêmes nombres : le portail est posé dans l'axe du rempart (pas selon le rayon du bourg), centré sur la porte voulue
// (la rue ou la route), assez large pour ses cases de passage ; les tours le flanquent sur la ligne du mur (plus dans la rue) ; les pans
// voisins sont rognés ou prolongés jusqu'à lui (plus de trou entre un pan et son portail). Les cases de porte (TC.GATE) hors de
// l'ouverture, sous les piles ou les tours, sont fermées au pas (town_solid.js) : on ne contourne plus la herse.
// GATE_GROUPS : groupes de cases TC.GATE (8-voisinage, ordre d'interiors.js), chacun avec son cadre f ; gateShut(x, y) ; wallsOf(t).
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { footOf } from './foot.js';
import { slantOf } from './gate_slant.js';

// Mesures des modèles (m, repère du modèle, avant échelle), lues dans foot_data.js (tools/foot.mjs) sauf le passage de la voûte :
// half : demi-largeur du portail ; pass : demi-largeur du passage sous la voûte ; body : rayon d'un corps + marge ; tower : boîte de la
// tour ; R : son rayon ; len : longueur d'un pan (castle_wall_z5, wall_wood) ; near : écart au mur d'un pan qui compte (m) ; reach :
// portes voulues cherchées autour du groupe (cases) ; line : demi-largeur de l'ouverture voulue (m : 2 cases d'avenue) ; fill : cases
// fermées comblées au plus le long du mur (m) ; deep : demi-épaisseur du portail posé (m, 0,6 x 1,25).
const boxOf = (k) => { const f = footOf.any(k); return Object.freeze([f.x0, f.x1, f.z0, f.z1]); }, TW = boxOf('watchtower_z2');
export const GATE_M = Object.freeze({ half: 1.72, pass: 0.67, body: 0.4, sxMin: 1.9, tower: TW, R: (TW[1] - TW[0]) / 2 + 0.05, len: { wall: 2.04, pal: 2.04 }, near: 1.3, reach: 3.5, line: 1.3, fill: 16, deep: 0.75 });
const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0, SHUT = new Set();
export const GATE_GROUPS = [];

// Ligne du rempart autour du groupe : axe principal des cases de mur et de porte voisines (diagonales comprises).
function lineOf(t, cells, gx, gy) {
  const pts = cells.slice(), r = Math.ceil(GATE_M.reach);
  for (let y = Math.round(gy) - r; y <= Math.round(gy) + r; y++) for (let x = Math.round(gx) - r; x <= Math.round(gx) + r; x++) if (townCell(x, y) === TC.WALL && Math.hypot(x - gx, y - gy) <= GATE_M.reach) pts.push([x, y]);
  let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of pts) { sxx += (x - gx) ** 2; syy += (y - gy) ** 2; sxy += (x - gx) * (y - gy); }
  let tx, ty;
  if (pts.length < 2 || sxx + syy < 1e-6) { const a = Math.atan2(gy - t.y, gx - t.x); tx = -Math.sin(a); ty = Math.cos(a); } // seul : perpendiculaire au rayon
  else { const th = 0.5 * Math.atan2(2 * sxy, sxx - syy); tx = Math.cos(th); ty = Math.sin(th); }
  let nx = -ty, ny = tx; if (nx * (gx - t.x) + ny * (gy - t.y) < 0) { nx = -nx; ny = -ny; } // normale vers le dehors
  return [tx, ty, nx, ny];
}

// Le passage se franchit-il, du dedans au dehors, par les seules cases de porte retenues (8 voisins, pas de coin coupé : collide.js) ?
function crosses(cells, through, cx, cy, nx, ny) {
  const G = new Set(cells.map((c) => K(c[0], c[1]))), T = new Set(through.map((c) => K(c[0], c[1])));
  const free = (x, y) => { const c = townCell(x, y); return c !== TC.WALL && c !== TC.LOT && (!G.has(K(x, y)) || T.has(K(x, y))); };
  const end = (sg) => { for (let d = 1.5; d <= 4; d += 0.5) { const x = Math.round(cx + nx * sg * d), y = Math.round(cy + ny * sg * d); if (free(x, y)) return [x, y]; } return null; };
  const a = end(-1), b = end(1); if (!a || !b) return true; // rien à relier (eau, parcelle) : on ne force pas
  const seen = new Set([K(a[0], a[1])]), q = [a];
  while (q.length) {
    const [x, y] = q.shift(); if (x === b[0] && y === b[1]) return true;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const X = x + i, Y = y + j, k = K(X, Y);
      if ((!i && !j) || seen.has(k) || Math.hypot(X - cx, Y - cy) > 5 || !free(X, Y) || (i && j && (!free(x + i, y) || !free(x, y + j)))) continue;
      seen.add(k); q.push([X, Y]);
    }
  }
  return false;
}

function frameOf(t, cells) {
  const gx = cells.reduce((a, c) => a + c[0], 0) / cells.length, gy = cells.reduce((a, c) => a + c[1], 0) / cells.length;
  let want = t.walls.filter((w) => w.k === 'gate' && Math.hypot(w.x - gx, w.y - gy) < GATE_M.reach).sort((a, b) => Math.hypot(a.x - gx, a.y - gy) - Math.hypot(b.x - gx, b.y - gy))[0];
  let tx, ty, nx, ny, cx = gx, cy = gy;
  if (want) { const a = -want.rot - Math.PI / 2; nx = Math.cos(a); ny = Math.sin(a); tx = -ny; ty = nx; cx = want.x; cy = want.y; } // porte voulue : sa place et son cap, sur la ligne idéale du rempart
  else [tx, ty, nx, ny] = lineOf(t, cells, gx, gy);
  const SC = (x, y) => { const c = townCell(x, y); return c === TC.WALL || c === TC.LOT ? 0 : c >= TC.ROAD ? 2 : 1; }; // rue, route, place, porte : 2
  const best = cells.reduce((b, c) => { const k = Math.min(SC(Math.round(c[0] - nx), Math.round(c[1] - ny)), SC(Math.round(c[0] + nx), Math.round(c[1] + ny))) * 10 - Math.hypot(c[0] - cx, c[1] - cy); return k > b[1] ? [c, k] : b; }, [null, -1e9])[0];
  const bu = (best[0] - cx) * tx + (best[1] - cy) * ty, bv = (best[0] - cx) * nx + (best[1] - cy) * ny;
  if (Math.abs(bv) > 0.5) { want = null; [tx, ty, nx, ny] = lineOf(t, cells, best[0], best[1]); cx = best[0]; cy = best[1]; } // la rue passe à l'angle du rempart, hors de la ligne de la porte voulue : axe des murs voisins
  else { cx += tx * bu; cy += ty * bu; } // le long du mur, sur la case où la rue passe de part et d'autre (plusieurs poternes d'un groupe : la vraie)
  const uOf = (c) => ((c[0] - cx) * tx + (c[1] - cy) * ty) * 2, vOf = (c) => ((c[0] - cx) * nx + (c[1] - cy) * ny) * 2;
  const byU = cells.slice().sort((p, q) => Math.abs(uOf(p)) - Math.abs(uOf(q)));
  let through = cells.filter((c) => Math.abs(uOf(c)) <= GATE_M.line && Math.abs(vOf(c)) <= 1.6);
  if (!through.length) through = [byU[0]];
  for (const c of byU) { if (crosses(cells, through, cx, cy, nx, ny)) break; if (!through.includes(c)) through.push(c); } // mur en biais : l'escalier de la rue (pas de coin coupé)
  const us = through.map(uOf), mid = (Math.min(...us) + Math.max(...us)) / 2; cx += tx * mid / 2; cy += ty * mid / 2; // centré sur le passage réel
  const um = (Math.max(...us) - Math.min(...us)) / 2, sx = Math.max(GATE_M.sxMin, (um + GATE_M.body) / GATE_M.pass), hw = GATE_M.half * sx;
  const drop = want ? t.walls.filter((w) => { const u = (w.x - want.x) * tx + (w.y - want.y) * ty, v = (w.x - want.x) * nx + (w.y - want.y) * ny; return w.k === 'tower' && Math.abs(Math.abs(u) - 2.6) < 0.3 && Math.abs(v - 0.5) < 0.3; }) : [], flank = drop.length > 0; // les deux tours de la porte (settle_plan.walls : à 2,6 cases de côté, 0,5 dehors)
  const a = Math.atan2(ny, nx), rot = -a - Math.PI / 2, c = Math.cos(rot), s = Math.sin(rot), T = GATE_M.tower, mx = (T[0] + T[1]) / 2, mz = (T[2] + T[3]) / 2;
  const towers = flank ? [-1, 1].map((sd) => { const d = (hw + GATE_M.R) / 2 * sd; return { k: 'tower', x: cx + tx * d - (mx * c + mz * s) / 2, y: cy + ty * d - (-mx * s + mz * c) / 2, rot, a }; }) : [];
  const shut = cells.filter((q) => !through.includes(q));
  return { x: cx, y: cy, a, rot, sx, hw, E: hw + (flank ? 2 * GATE_M.R : 0), tx, ty, nx, ny, through, shut, towers, drop, want: want || null };
}

for (const t of SETTLEMENTS) { // même parcours qu'interiors.js avant ce module : les numéros de portail ne changent pas
  if (!t.walls.length) continue;
  const R = t.r + 3, seen = new Set();
  for (let y = Math.floor(t.y - R); y <= t.y + R; y++) for (let x = Math.floor(t.x - R); x <= t.x + R; x++) {
    if (townCell(x, y) !== TC.GATE || seen.has(K(x, y))) continue;
    const cells = [], q = [[x, y]]; seen.add(K(x, y));
    while (q.length) { const [cx, cy] = q.pop(); cells.push([cx, cy]); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = K(cx + i, cy + j); if (!seen.has(k) && townCell(cx + i, cy + j) === TC.GATE) { seen.add(k); q.push([cx + i, cy + j]); } } }
    const f = frameOf(t, cells); GATE_GROUPS.push({ town: t.id, cells, f });
  }
}
// Deux portails voisins : la tour de l'un ne se pose pas sur l'autre (son passage, ses piles) ; le cadre s'arrête alors à ses piles.
const UV = (f, x, y) => [((x - f.x) * f.tx + (y - f.y) * f.ty) * 2, ((x - f.x) * f.nx + (y - f.y) * f.ny) * 2];
for (const g of GATE_GROUPS) if (g.f.towers.length && GATE_GROUPS.some((q) => q !== g && q.town === g.town && g.f.towers.some((w) => { const [u, v] = UV(q.f, w.x, w.y); return Math.abs(v) < 2.5 && Math.abs(u) < q.f.hw + GATE_M.R + 0.5; }))) { g.f.towers = []; g.f.E = g.f.hw; }
// Château de la cité (settle_kits.castle) : sa porte, en biais sur la grille, s'élargit jusqu'à couvrir l'escalier de sa rue.
const CASTLE = new Map();
for (const t of SETTLEMENTS) {
  const p = t.props.find((q) => q.k === 'castle_gate_z5'); if (!p) continue;
  const a = -p.rot - Math.PI / 2, nx = Math.cos(a), ny = Math.sin(a), tx = -ny, ty = nx, through = [], near = [];
  const uOf = (c) => ((c[0] - p.x) * tx + (c[1] - p.y) * ty) * 2, vOf = (c) => ((c[0] - p.x) * nx + (c[1] - p.y) * ny) * 2;
  for (let y = Math.round(p.y) - 3; y <= Math.round(p.y) + 3; y++) for (let x = Math.round(p.x) - 3; x <= Math.round(p.x) + 3; x++) {
    const c = [x, y], tc = townCell(x, y); if (tc === TC.WALL || tc === TC.LOT) continue;
    if (tc >= TC.ROAD && Math.abs(vOf(c)) < 1.5 && Math.abs(uOf(c)) < 2.2) through.push(c); else near.push(c);
  }
  let sx = 1;
  for (let k = 0; k < 6; k++) { // la rue en escalier passe-t-elle entre les piles (pas de coin coupé) ? sinon la case de coin la plus proche s'ouvre
    sx = Math.max(p.sx || 1, (Math.max(0, ...through.map((c) => Math.abs(uOf(c)))) + GATE_M.body) / GATE_M.pass);
    const pier = near.filter((c) => Math.abs(vOf(c)) < 0.6 * sx + GATE_M.body && Math.abs(uOf(c)) < GATE_M.half * sx + GATE_M.body);
    if (!pier.length || crosses(pier, through, p.x, p.y, nx, ny)) break;
    const c = pier.sort((q, r) => Math.abs(uOf(q)) - Math.abs(uOf(r)))[0]; through.push(c); near.splice(near.indexOf(c), 1);
  }
  CASTLE.set(t.id, { x: p.x, y: p.y, a, rot: p.rot, sx, hw: GATE_M.half * sx, E: GATE_M.half * sx, deep: 0.6 * sx, tx, ty, nx, ny, through, shut: [], towers: [], drop: [], want: null });
}

// Sous les piles du portail : les cases de porte hors de l'ouverture, et toute case où l'on passerait (rue au coin d'un rempart) dont le
// centre tombe sous une pile — le corps n'y entre plus ; les cases de passage, de parcelle et de rempart ne changent pas.
const FRAMES = GATE_GROUPS.map((g) => g.f).concat([...CASTLE.values()]);
for (const f of FRAMES) {
  for (const c of f.shut) SHUT.add(K(c[0], c[1]));
  const r = Math.ceil(f.hw / 2) + 1, pass = new Set(f.through.map((c) => K(c[0], c[1])));
  for (let y = Math.round(f.y) - r; y <= Math.round(f.y) + r; y++) for (let x = Math.round(f.x) - r; x <= Math.round(f.x) + r; x++) {
    const tc = townCell(x, y); if (tc === TC.WALL || tc === TC.LOT || pass.has(K(x, y)) || FRAMES.some((q) => q !== f && q.through.some((c) => c[0] === x && c[1] === y))) continue;
    const u = Math.abs(((x - f.x) * f.tx + (y - f.y) * f.ty) * 2), v = Math.abs(((x - f.x) * f.nx + (y - f.y) * f.ny) * 2);
    if (v < (f.deep || GATE_M.deep) + GATE_M.body && u < f.hw + GATE_M.body && u > GATE_M.pass * f.sx - GATE_M.body) { SHUT.add(K(x, y)); f.shut.push([x, y]); }
  }
}

export const gateShut = (x, y) => SHUT.has(K(x, y)); // case de porte sous une pile ou une tour : fermée au pas
gateShut.slant = slantOf(FRAMES); // pas droit dans l'axe d'un portail en biais : la voûte est là, les deux cases de coin ne le ferment pas (collide.js)
gateShut.cells = () => [...SHUT].map((k) => [(k >>> 16) << 16 >> 16, (k & 0xffff) << 16 >> 16]);

const SX = { wall: 2.05, pal: 1.03 }; // étirement d'un pan sans sx (gfx_town WALL)
function spanOf(w, f) { // pan w vu depuis le cadre f : écart v à sa ligne, étendue [a, b] le long d'elle (m), d = cos de son biais ; null s'il n'y est pas
  const len = GATE_M.len[w.k]; if (!len) return null;
  const dx = Math.cos(w.rot), dy = -Math.sin(w.rot), d = dx * f.tx + dy * f.ty, v = ((w.x - f.x) * f.nx + (w.y - f.y) * f.ny) * 2, u = ((w.x - f.x) * f.tx + (w.y - f.y) * f.ty) * 2, hl = (len * (w.sx || SX[w.k])) / 2;
  return Math.abs(v) > GATE_M.near || Math.abs(d) < 0.6 ? null : { v, u, d, hl, dx, dy, a: u - hl * Math.abs(d), b: u + hl * Math.abs(d) };
}
// Pan w rogné hors de la boîte du cadre f (|u| < E le long du mur, |v| < near de part et d'autre), le long de son propre axe : un pan
// en corde d'un ovale ou en biais d'un octogone s'arrête au portail comme un pan droit ; 0, 1 ou 2 morceaux.
function clip(w, f, E = f.E, near = GATE_M.near) {
  const len = GATE_M.len[w.k]; if (!len) return [w];
  const dx = Math.cos(w.rot), dy = -Math.sin(w.rot), hl = (len * (w.sx || SX[w.k])) / 2, u0 = ((w.x - f.x) * f.tx + (w.y - f.y) * f.ty) * 2, v0 = ((w.x - f.x) * f.nx + (w.y - f.y) * f.ny) * 2;
  const seg = (o, d, h) => (Math.abs(d) < 1e-6 ? (Math.abs(o) < h ? [-1e9, 1e9] : [1, -1]) : [Math.min((-h - o) / d, (h - o) / d), Math.max((-h - o) / d, (h - o) / d)]);
  const U = seg(u0, dx * f.tx + dy * f.ty, E), V = seg(v0, dx * f.nx + dy * f.ny, near), a = Math.max(U[0], V[0], -hl), b = Math.min(U[1], V[1], hl);
  if (b <= a) return [w];
  return [[-hl, a], [b, hl]].filter(([p, q]) => q - p >= 0.3).map(([p, q]) => ({ ...w, x: w.x + dx * (p + q) / 4, y: w.y + dy * (p + q) / 4, sx: (q - p) / len }));
}
const clear = (w, f) => clip(w, f, GATE_M.pass * f.sx, 2.4); // rien devant ni derrière la voûte : ni bout de pan rogné, ni comble d'une case de coin
const towerAt = (w) => { const c = Math.cos(w.rot), s = Math.sin(w.rot), T = GATE_M.tower, mx = (T[0] + T[1]) / 2, mz = (T[2] + T[3]) / 2; return [w.x + (mx * c + mz * s) / 2, w.y + (-mx * s + mz * c) / 2]; }; // centre de son emprise (cases)

// Pans, palissades et tours du bourg t tels qu'on les dessine : rognés au bord du cadre de chaque portail, comblés jusqu'au bout des
// cases fermées, tours de porte remplacées par celles du cadre ; sans les entrées 'gate' (gfx_town pose le portail du cadre).
function framed(t) {
  const F = GATE_GROUPS.filter((g) => g.town === t.id).map((g) => g.f);
  let L = t.walls.filter((w) => w.k !== 'gate' && !F.some((f) => f.drop.includes(w))).map((w) => ({ k: w.k, x: w.x, y: w.y, rot: w.rot, sx: w.sx }));
  for (const f of F) {
    L = L.flatMap((w) => {
      if (w.k === 'tower') { const [ox, oy] = towerAt(w), u = ((ox - f.x) * f.tx + (oy - f.y) * f.ty) * 2, v = ((ox - f.x) * f.nx + (oy - f.y) * f.ny) * 2; return (Math.abs(v) < 2 && Math.abs(u) < f.hw + GATE_M.R) || f.through.some((q) => Math.hypot(q[0] - ox, q[1] - oy) * 2 < GATE_M.R + GATE_M.body) ? [] : [w]; } // tour d'angle sur le portail ou son passage : ôtée
      return clip(w, f).flatMap((q) => clear(q, f)); // rogné au bord du cadre, le long de son axe
    });
    for (const sg of [-1, 1]) { // le long du mur, de chaque côté : cases fermées (rempart, porte sous une pile) sans pan dessus -> pans de comble
      let far = f.E;
      for (let d = f.E + 0.25; d < f.E + GATE_M.fill; d += 0.25) { const x = Math.round(f.x + f.tx * sg * d / 2), y = Math.round(f.y + f.ty * sg * d / 2); if (townCell(x, y) !== TC.WALL && !SHUT.has(K(x, y))) break; far = d; }
      if (far <= f.E) continue;
      const end = far + 0.25, got = [], near = L.map((w) => [w, spanOf(w, f)]).filter((q) => q[1] && Math.abs(q[1].v) < 0.6);
      for (const [, S] of near) { const a = Math.max(f.E, Math.min(sg * S.a, sg * S.b)), b = Math.min(end, Math.max(sg * S.a, sg * S.b)); if (b > a) got.push([a, b]); }
      for (const w of L) if (w.k === 'tower') { const [ox, oy] = towerAt(w), d = sg * ((ox - f.x) * f.tx + (oy - f.y) * f.ty) * 2, v = ((ox - f.x) * f.nx + (oy - f.y) * f.ny) * 2; if (Math.abs(v) < 1 && d + GATE_M.R > f.E) got.push([Math.max(f.E, d - GATE_M.R), Math.min(end, d + GATE_M.R)]); }
      got.sort((p, q) => p[0] - q[0]);
      const k = near.length ? near[0][0].k : t.pal ? 'pal' : 'wall', len = GATE_M.len[k], unit = len * SX[k];
      let at = f.E;
      for (const [a, b] of [...got, [end, end]]) {
        const gap = Math.min(a, end) - at;
        if (gap > 0.1) { const n = Math.max(1, Math.round(gap / unit)), step = gap / n; for (let i = 0; i < n; i++) { const m = sg * (at + step * (i + 0.5)) / 2, x = f.x + f.tx * m, y = f.y + f.ty * m; if (!L.some((w) => w.k === k && under(w, x, y, 0))) L.push({ k, x, y, rot: f.rot, sx: (step + 0.04) / len }); } } // (déjà sous un pan qui tourne : rien à combler)
        at = Math.max(at, b);
      }
    }
    L = L.filter((w) => w.k !== 'tower' || !f.towers.some((q) => Math.hypot(q.x - w.x, q.y - w.y) < 1.3)); // deux tours l'une dans l'autre : celle de la porte reste
    L.push(...f.towers);
  }
  return L;
}

// Emprise au sol d'une pièce p ({ k, x, y, rot, sx } en cases) : la case (x, y) a-t-elle son centre dessous, à pad mètres près ?
const BOX = { wall: boxOf('castle_wall_z5'), pal: boxOf('wall_wood'), castle_wall_z5: boxOf('castle_wall_z5') }; wallsOf.box = BOX;
function under(p, x, y, pad) {
  const c = Math.cos(p.rot), s = Math.sin(p.rot), dx = (x - p.x) * 2, dz = (y - p.y) * 2, lx = dx * c - dz * s, lz = dx * s + dz * c, T = GATE_M.tower;
  if (p.k === 'tower' || p.k === 'watchtower_z2') { const k = p.k === 'tower' ? 1 : p.sx || 1; return lx > T[0] * k - pad && lx < T[1] * k + pad && lz > T[2] * k - pad && lz < T[3] * k + pad && Math.hypot(lx - (T[0] + T[1]) * k / 2, lz - (T[2] + T[3]) * k / 2) < GATE_M.R * k + pad; }
  if (p.k === 'castle_gate_z5') { const sx = p.sx || 1, ax = Math.abs(lx); return Math.abs(lz) < 0.6 * sx + pad && ax < GATE_M.half * sx + pad && ax > GATE_M.pass * sx - pad; } // piles seules : la voûte se passe
  const B = BOX[p.k]; if (!B) return false; const sx = p.sx || SX[p.k] || 1;
  return lx > B[0] * sx - pad && lx < B[1] * sx + pad && lz > B[2] - pad && lz < B[3] + pad;
}
const lane = (f, x, y) => { const u = Math.abs(((x - f.x) * f.tx + (y - f.y) * f.ty) * 2), v = Math.abs(((x - f.x) * f.nx + (y - f.y) * f.ny) * 2); return v < 5 && u < GATE_M.pass * f.sx; }; // devant et derrière la voûte : jamais fermé
const inPier = (f, x, y, pad) => { const u = Math.abs(((x - f.x) * f.tx + (y - f.y) * f.ty) * 2), v = Math.abs(((x - f.x) * f.nx + (y - f.y) * f.ny) * 2); return v < (f.deep || GATE_M.deep) + pad && u < f.hw + pad && u > GATE_M.pass * f.sx - pad; };

// Rempart (cases du tour du bourg, enceinte ronde du château) : une case fermée sans pièce dessus reçoit un pan posé dans l'axe de ses
// voisines (plus de mur invisible) ; une case où l'on passe, sous une pièce (tour d'angle, pan en corde d'un ovale), est fermée au pas
// (on ne traverse plus ce qu'on voit), sauf route ou passage d'un portail (rien n'y est fermé : la pièce s'y voit, c'est noté dans BAD).
const WALLS = new Map(), BAD = [];
for (const t of SETTLEMENTS) {
  const C = CASTLE.get(t.id), F = GATE_GROUPS.filter((g) => g.town === t.id).map((g) => g.f).concat(C ? [C] : []), cs = t.spots && t.spots.castle;
  const P = t.props.filter((p) => /^(castle_wall_z5|watchtower_z2|castle_gate_z5)$/.test(p.k)).map((p) => (p.k === 'castle_gate_z5' && C ? { ...p, sx: C.sx } : p));
  if (!t.walls.length && !(cs && cs.R)) continue;
  const L = [...(t.walls.length ? framed(t) : []), ...((cs && cs.pans) || [])], Q = new Map(), bin = (p) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = K(Math.floor(p.x / 4) + i, Math.floor(p.y / 4) + j); if (!Q.has(k)) Q.set(k, []); Q.get(k).push(p); } }; // pièces rangées par carrés de 4 cases
  L.forEach(bin); P.forEach(bin);
  const hit = (x, y, pad) => (Q.get(K(Math.floor(x / 4), Math.floor(y / 4))) || []).some((p) => under(p, x, y, pad)), pass = new Set(F.flatMap((f) => f.through.map((c) => K(c[0], c[1]))));
  const zones = []; if (t.walls.length) zones.push([t.x, t.y, t.r + 4]); if (cs && cs.R) zones.push([cs.x, cs.y, cs.R + 1.5]);
  for (const [zx, zy, zr] of zones) for (let y = Math.floor(zy - zr); y <= zy + zr; y++) for (let x = Math.floor(zx - zr); x <= zx + zr; x++) {
    if (Math.hypot(x - zx, y - zy) > zr) continue;
    const tc = townCell(x, y), shut = tc === TC.WALL || SHUT.has(K(x, y));
    if (shut) {
      if (hit(x, y, 0.35) || F.some((f) => inPier(f, x, y, 0.35))) continue;
      let sxx = 0, syy = 0, sxy = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && (townCell(x + i, y + j) === TC.WALL || SHUT.has(K(x + i, y + j)))) { sxx += i * i; syy += j * j; sxy += i * j; }
      let th = sxx + syy ? 0.5 * Math.atan2(2 * sxy, sxx - syy) : Math.atan2(y - zy, x - zx) + Math.PI / 2; th = Math.round(th / (Math.PI / 4)) * (Math.PI / 4); // dans l'axe des voisines, à 45° près (la grille)
      const k = zx === t.x && zy === t.y && t.pal ? 'pal' : 'wall', len = 2 / Math.max(Math.abs(Math.cos(th)), Math.abs(Math.sin(th)));
      const w0 = { k, x, y, rot: Math.atan2(-Math.sin(th), Math.cos(th)), sx: (len + 0.04) / GATE_M.len[k] }, W = F.reduce((l, f) => l.flatMap((q) => clear(q, f)), [w0]); for (const w of W.some((q) => under(q, x, y, 0.35)) ? W : [w0]) { L.push(w); bin(w); }
    } else if (tc !== TC.LOT && tc !== TC.NONE && hit(x, y, 0.2)) {
      if (tc === TC.ROAD || pass.has(K(x, y)) || F.some((f) => lane(f, x, y))) BAD.push([t.id, x, y]); else SHUT.add(K(x, y));
    }
  }
  WALLS.set(t.id, L);
}

// Pans, palissades, tours et pans de comble du bourg t tels qu'on les dessine (liste neuve de { k, x, y, rot, sx }) ; wallsOf.bad :
// cases de route ou de passage encore sous une pièce (vérif, tests).
export function wallsOf(t) { return (WALLS.get(t.id) || []).map((w) => ({ ...w })); }
wallsOf.bad = () => BAD.slice(); wallsOf.castle = (t) => CASTLE.get(t.id) || null; // porte du château de la cité : son cadre (sx élargi), dessiné par gfx_town
