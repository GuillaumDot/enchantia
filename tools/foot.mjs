#!/usr/bin/env node
// tools/foot.mjs — Emprise au sol de chaque modèle du jeu (www/models/*.glb), mesurée sur ses vrais triangles : ce qui occupe la
// tranche où passe un corps (de LOW à HI au-dessus du sol, ou du plancher d'une estrade ; plus bas, on enjambe), vue de dessus, en carreaux de 4 cm. Écrit www/src/foot_data.js (pur,
// généré : ne pas éditer à la main), lu par foot.js (cases bloquées, bosses de rendu) et obj_use.js (hauteur d'assise).
//   node tools/foot.mjs                 mesure tout et écrit www/src/foot_data.js
//   node tools/foot.mjs --show int_bench --map   une clé : boîte, hauteur, remplissage, et la carte vue de dessus (# plein)
//   node tools/foot.mjs --check         dit si foot_data.js et shape_data.js sont à jour (code de sortie 1 sinon)
//   node tools/foot.mjs --perch [--all]   chaque perchoir tient-il un corps accroupi (appui sous les pieds, rien dans le corps) ?
//   node tools/foot.mjs --show prop_well --climb   ce qui se grimpe : matière, prises par côté, plus grand écart, perchoir, abords
// Par clé : [x0, x1, z0, z1, top, fill, seat, mask, deck?] en m, repère du modèle (façade +Z, pied à Y = 0) : boîte de la tranche, hauteur
// du modèle, part de la boîte vraiment pleine (rond ≈ 0,78), dessus plat le plus large entre 0,3 et 1,1 m (assise ; 0 : aucun), et
// la carte de ce qui est plein en carreaux de MASK m (hexadécimal, ligne par ligne de z0 à z1, bit de poids faible = x0).
// Tout le décor y est : objets, meubles, bâtiments, murs, troncs (le feuillage et la toile n'arrêtent personne). shape_data.js, à côté :
// ce qui se grimpe et s'aborde (lu par shape.js).
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { ROOT, www } from './lib/repo.mjs';
import { glb, tris, socks } from './lib/glb.mjs';
import { clip, perchOf, roofOf } from '../scripts/decor/perch.mjs';

const LOW = 0.3, HI = 1.8, CELL = 0.04, argv = process.argv.slice(2), has = (k) => argv.includes(k), opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const DIR = path.join(www(), 'models'), OUT = path.join(ROOT, 'www', 'src', 'foot_data.js');
const SKIP = /^(beast_|human_|hm_|wpn_|armor_|prost_|gear_|ambient_|corpse_|crop_)/, MASK = 0.2; // êtres, pièces portées, cultures (on marche dedans)

function raster(poly, M, x0, z0, nx, nz) { // remplit les carreaux couverts par le polygone (vu de dessus) ; un trait fin compte aussi
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
  for (const p of poly) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[2]); d = Math.max(d, p[2]); }
  const i0 = Math.max(0, Math.floor((a - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((b - x0) / CELL)), j0 = Math.max(0, Math.floor((c - z0) / CELL)), j1 = Math.min(nz - 1, Math.floor((d - z0) / CELL));
  const inside = (x, z) => { let s = 0; for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length], cr = (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]); if (cr > 1e-12) s |= 1; else if (cr < -1e-12) s |= 2; if (s === 3) return false; } return true; };
  const thin = i1 - i0 < 2 || j1 - j0 < 2 || Math.abs(polyArea(poly)) < CELL * CELL * 2;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (thin || inside(x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL)) M[j * nx + i] = 1;
}
function fillHoles(M, nx, nz) { // le dedans d'une forme close (un mur, un muret de puits) est plein : aucun corps n'y tient
  const S = new Uint8Array(nx * nz), Q = []; const push = (i, j) => { const k = j * nx + i; if (!M[k] && !S[k]) { S[k] = 1; Q.push(k); } };
  for (let i = 0; i < nx; i++) { push(i, 0); push(i, nz - 1); } for (let j = 0; j < nz; j++) { push(0, j); push(nx - 1, j); }
  while (Q.length) { const k = Q.pop(), i = k % nx, j = (k - i) / nx; if (i > 0) push(i - 1, j); if (i < nx - 1) push(i + 1, j); if (j > 0) push(i, j - 1); if (j < nz - 1) push(i, j + 1); }
  for (let k = 0; k < M.length; k++) if (!S[k]) M[k] = 1;
}
const polyArea = (p) => { let s = 0; for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length]; s += a[0] * b[2] - b[0] * a[2]; } return s / 2; };

export function measure(file) {
  const LO = /^moot_stage/.test(path.basename(file)) ? 0.56 : LOW, leaf = /castle_gate/.test(path.basename(file)) ? /gate_wood|iron_band/ : /gate_wood/, T = tris(glb(file)).filter((t) => !t.soft && !leaf.test(t.mat)); if (!T.length) return null; // feuillage et toile ne retiennent personne ; battants de portail et leurs ferrures (oubliées, elles barraient la voûte) : posés à part, ouverts (gfx_gate.js)
  let top = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const t of T) for (const p of t) { top = Math.max(top, p[1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  const nx = Math.ceil((x1 - x0) / CELL) + 1, nz = Math.ceil((z1 - z0) / CELL) + 1, M = new Uint8Array(nx * nz), hi = Math.min(HI, top);
  for (const t of T) { const p = clip(clip(t, /ember|flame|coals|charred/.test(t.mat) ? 0.03 : LO, true), hi, false); // un feu ne s'enjambe pas
    if (p.length >= 3) raster(p, M, x0, z0, nx, nz); }
  fillHoles(M, nx, nz);
  let a = nx, b = -1, c = nz, d = -1, n = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (M[j * nx + i]) { n++; a = Math.min(a, i); b = Math.max(b, i); c = Math.min(c, j); d = Math.max(d, j); }
  if (b < 0) return { box: [0, 0, 0, 0], top, fill: 0, seat: 0, M, nx, nz, a: 0, c: 0, mask: '' }; // rien dans la tranche (tapis, bannière très haute)
  const box = [x0 + a * CELL, x0 + (b + 1) * CELL, z0 + c * CELL, z0 + (d + 1) * CELL], fill = n / ((b - a + 1) * (d - c + 1));
  // Assise : la plus grande face plate, tournée vers le haut, entre 0,3 et 1,1 m (dessus d'un banc, d'une caisse, d'un tonneau).
  const S = new Map(); for (const t of T) { const [p, q, r] = t, ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, L = Math.hypot(cx, cy, cz); if (!(L > 0) || Math.abs(cy) / L < 0.95) continue;
    const y = (p[1] + q[1] + r[1]) / 3; if (y < 0.3 || y > 1.1) continue; const k = Math.round(y * 20); S.set(k, (S.get(k) || 0) + L / 2); }
  let seat = 0, sa = 0.06; for (const [k, ar] of S) if (ar > sa) { sa = ar; seat = k / 20; }
  const cols = Math.max(1, Math.round((box[1] - box[0]) / MASK)), rows = Math.max(1, Math.round((box[3] - box[2]) / MASK)), bits = [];
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { // un carreau de la carte est plein si un carreau fin de 4 cm l'est
    let on = 0; const i0 = a + Math.floor(q * (b - a + 1) / cols), i1 = a + Math.floor((q + 1) * (b - a + 1) / cols), j0 = c + Math.floor(r * (d - c + 1) / rows), j1 = c + Math.floor((r + 1) * (d - c + 1) / rows);
    for (let j = j0; j < j1 && !on; j++) for (let i = i0; i < i1 && !on; i++) on = M[j * nx + i];
    bits.push(on);
  }
  let mask = ''; for (let i = 0; i < bits.length; i += 4) mask += (bits[i] | (bits[i + 1] << 1) | (bits[i + 2] << 2) | (bits[i + 3] << 3)).toString(16);
  // Tablier : dessus plat et large, assez bas pour y marcher (ponton) : [hauteur, x0, x1, z0, z1], sinon null.
  const K = new Map(); for (const t of T) { const ar = polyArea(t); if (!(ar < 0)) continue; const y = Math.max(t[0][1], t[1][1], t[2][1]), lo = Math.min(t[0][1], t[1][1], t[2][1]); if (y < 0.12 || y >= LO || y - lo > 0.04) continue; const k = Math.round(y * 20), e = K.get(k) || K.set(k, [0, 1e9, -1e9, 1e9, -1e9, 0]).get(k); e[0] -= ar; for (const p of t) { e[1] = Math.min(e[1], p[0]); e[2] = Math.max(e[2], p[0]); e[3] = Math.min(e[3], p[2]); e[4] = Math.max(e[4], p[2]); e[5] = Math.max(e[5], p[1]); } }
  let deck = null, da = 3; for (const e of K.values()) if (e[0] > da && !/^(bldg_(?!dock)|house|tavern)/.test(path.basename(file))) { da = e[0]; deck = [e[5], e[1], e[2], e[3], e[4]].map((v) => Math.round(v * 100) / 100); }
  return { box, top, fill, seat, M, nx, nz, a, c, mask, deck };
}

const r2 = (x) => Math.round(x * 100) / 100;
// Ce qui se grimpe, lu sur la forme : par côté (+X, -X, +Z, -Z) les hauteurs où poser la main ou le pied (un dessus, un rebord, un
// about de poutre : la silhouette recule d'au moins HOLD au-dessus), le plus grand écart entre deux prises du sol au perchoir, la
// matière dominante, le perchoir (sock_perch du modèle, sinon son dessus s'il est plat) et les points d'abord (sock_*).
const SIDES = [[0, 1], [0, -1], [2, 1], [2, -1]], STEP = 0.05, BAND = 0.4, HOLD = 0.04, SMP = 0.025, DECOR = /^(beast_|human_|hm_|wpn_|armor_|prost_|gear_|ambient_|corpse_)/;
const MATS = [['bark', /bark|trunk|root|branch/], ['straw', /straw|thatch|hay|reed/], ['tile', /tile|slate|shingle/], ['metal', /iron|steel|metal|brass|hoop|band|anvil/], ['cloth', /cloth|linen|sack|awning|banner|rope|sails|canvas/],
  ['stone', /stone|rock|rubble|pillar|castle|ruin|grave|ore|coal|statue|brick|plaster|daub|earth|clay/], ['wood', /./]];
// Parapet d'une pièce de rempart du côté s : au plus bas de ses créneaux, la hauteur à passer entre ce flanc et le chemin de ronde (0 : rien).
const RAMP = /^(castle_wall|wall_wood|watchtower)/;
function parapet(T, p, s) {
  const [ax, sg] = SIDES[s], pe = sg * p[ax], B = new Map();
  for (const t of T) for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24 - i; j++) {
    const q = i / 24, r = j / 24, P = [0, 1, 2].map((n) => t[0][n] + (t[1][n] - t[0][n]) * q + (t[2][n] - t[0][n]) * r); if (sg * P[ax] < pe + 0.25 || P[1] > p[1] + 1.3) continue; // le toit de la tour n'est pas son parapet
    const k = Math.floor(P[2 - ax] / 0.25); if (Math.abs(P[2 - ax]) < 1.2 && !(B.get(k) >= P[1])) B.set(k, P[1]);
  }
  return B.size ? Math.min(...B.values()) : 0;
}
export function climb(file) {
  const g = glb(file), T = tris(g).filter((t) => !t.soft); if (!T.length) return null;
  const E = SIDES.map(() => new Map()), area = new Map(); let top = 0, flat = 0;
  for (const t of T) {
    const [a, b, c] = t, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cx = u[1] * v[2] - u[2] * v[1], cy = u[2] * v[0] - u[0] * v[2], cz = u[0] * v[1] - u[1] * v[0], ar = Math.hypot(cx, cy, cz) / 2;
    if (!(ar > 0)) continue; if (!/roof_detachable/.test(t.node)) area.set(t.mat, (area.get(t.mat) || 0) + ar); t.up = cy / (ar * 2); t.ar = ar; // la matière grimpée est celle des parois, pas du toit
    const n = Math.max(1, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])) / SMP));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const q = i / n, r = j / n, p = [a[0] + u[0] * q + v[0] * r, a[1] + u[1] * q + v[1] * r, a[2] + u[2] * q + v[2] * r]; if (p[1] > top) top = p[1];
      const sl = Math.max(0, Math.floor(p[1] / STEP - 1e-6));
      for (let s = 0; s < 4; s++) { const ax = SIDES[s][0], k = Math.floor(p[2 - ax] / BAND), e = SIDES[s][1] * p[ax]; let m = E[s].get(k); if (!m) E[s].set(k, (m = [])); if (!(m[sl] >= e)) m[sl] = e; }
    }
  }
  for (const t of T) if (t.up > 0.7 && Math.min(t[0][1], t[1][1], t[2][1]) > top * 0.85 - 0.02) flat += t.ar; // dessus où tenir debout
  const so = socks(g), perch = so.perch ? so.perch[1] : flat >= 0.1 ? top : 0, roof = !RAMP.test(path.basename(file)) && T.some((q) => /roof_detachable/.test(q.node)) ? roofOf(T, so.perch) : null, mat = ([...area].sort((x, y) => y[1] - x[1])[0] || [T[0].mat])[0].toLowerCase();
  const sides = E.map((bands, s) => {
    const rim = so.perch && RAMP.test(path.basename(file)) ? parapet(T, so.perch, s) : 0, goal = Math.max(perch || top, rim, roof ? roof[[4, 3, 6, 1][s]][1] : 0), H = new Set(); // rempart : par-dessus le parapet, puis sur le chemin de ronde
    for (const [, m] of bands) for (let j = 0; j < m.length; j++) {
      if (m[j] === undefined) continue; const nx = m[j + 1] !== undefined ? m[j + 1] : m[j + 2] !== undefined ? m[j + 2] : -Infinity; // un trou d'une tranche n'est pas un rebord
      if (m[j] - nx >= HOLD) H.add(Math.round((j + 1) * STEP * 20) / 20);
    }
    const L = [...H].filter((y) => y <= goal + 0.051).sort((x, y) => x - y); let gap = 0, y0 = 0; for (const y of L) { gap = Math.max(gap, y - y0); y0 = y; }
    return { L, gap: Math.round(Math.max(gap, goal - y0) * 20) / 20, rim: rim > perch + 0.3 ? r2(rim) : 0 };
  });
  return { top, perch: r2(perch), mat: MATS.find((q) => q[1].test(mat))[0], sides, so, roof };
}
// Mesures gardées par contenu (dossier temporaire) : un modèle inchangé ne se remesure pas ; --fresh les refait toutes.
const SELF = crypto.createHash('md5').update(fs.readFileSync(new URL(import.meta.url))).digest('hex').slice(0, 8), CACHE = path.join(os.tmpdir(), `enchantia-foot-${SELF}.json`);
let KEPT = {}; try { if (!has('--fresh')) KEPT = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch { KEPT = {}; }
const kept = (what, k, fn) => { const f = path.join(DIR, k + '.glb'), h = what + crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex'); if (!(h in KEPT)) KEPT[h] = fn(f) ?? null; return KEPT[h]; };
function shapes() { // toutes les clés du décor, bâtiments, murs et arbres compris
  const S = {}; for (const k of fs.readdirSync(DIR).filter((f) => f.endsWith('.glb') && !/_lod1\.glb$/.test(f)).map((f) => f.slice(0, -4)).filter((k) => !DECOR.test(k)).sort()) { const c = kept('c', k, climb); if (c) S[k] = c; }
  return S;
}
function shapeText(S) {
  const L = Object.entries(S).map(([k, c]) => `  ${k}: ['${c.mat}', [${c.sides.map((q) => q.gap).join(', ')}], ${c.perch}, {${Object.entries(c.so).map(([n, v]) => ` ${n}: [${v.map(r2).join(', ')}]`).join(',')}${Object.keys(c.so).length ? ' ' : ''}}${c.sides.some((q) => q.rim) ? `, [${c.sides.map((q) => q.rim).join(', ')}]` : ''}]`);
  return `// www/src/shape_data.js — GÉNÉRÉ par tools/foot.mjs (ne pas éditer) : ce qui se grimpe et s'aborde, mesuré sur les modèles www/models/*.glb.\n`
    + `// Clé : [matière, plus grand écart entre deux prises par côté (+X, -X, +Z, -Z ; m, du sol au perchoir), hauteur du perchoir (0 : nulle part\n`
    + `// où se tenir en haut), points d'abord { nom: [x, y, z, lacet en degrés] } (nœuds sock_* du modèle : porte, perchoir, assise, usage),\n// et pour un rempart la hauteur du parapet à passer par côté (0 : rien au-dessus du perchoir)].\n`
    + `export const SHAPE_DATA = Object.freeze({\n${L.join(',\n')}\n});\n`
    + `// Toits : pour les 8 cases du tour d'un bâtiment (2 m de côté, de -Z à +Z puis de -X à +X, sans le milieu), où l'on se tient : x, y, z (y 0 : nulle part).\n`
    + `export const ROOF_DATA = Object.freeze({\n${Object.entries(S).filter(([, c]) => c.roof).map(([k, c]) => `  ${k}: [${c.roof.flat().join(', ')}]`).join(',\n')}\n});\n`;
}
function all() {
  const keys = fs.readdirSync(DIR).filter((f) => f.endsWith('.glb') && !/_lod1\.glb$/.test(f)).map((f) => f.slice(0, -4)).filter((k) => !SKIP.test(k)).sort(), F = {};
  for (const k of keys) { const m = kept('f', k, (f) => { const q = measure(f); return q && { box: q.box, top: q.top, fill: q.fill, seat: q.seat, mask: q.mask, deck: q.deck }; }); if (m) F[k] = [...[...m.box, m.top, m.fill, m.seat].map(r2), m.mask, ...(m.deck ? [m.deck] : [])]; }
  return F;
}
function text(F) {
  const L = Object.entries(F).map(([k, v]) => `  ${k}: [${v.slice(0, 7).join(', ')}, '${v[7]}'${v[8] ? `, [${v[8].join(', ')}]` : ''}]`), rows = [];
  for (let i = 0; i < L.length; i++) rows.push(L[i] + (i + 1 < L.length ? ',' : ''));
  return `// www/src/foot_data.js — GÉNÉRÉ par tools/foot.mjs (ne pas éditer) : emprise mesurée des modèles www/models/*.glb, tranche ${LOW}-${HI} m.\n`
    + `// Clé : [x0, x1, z0, z1, top, fill, seat, mask] (m, repère du modèle ; fill : part pleine de la boîte ; seat : hauteur d'assise, 0 sans ;\n`
    + `// mask : carreaux de ${MASK} m pleins, en hexadécimal, ligne par ligne de z0 à z1, bit faible = x0 ; puis, s'il y a\n`
    + `// un tablier bas où l'on marche, [hauteur, x0, x1, z0, z1]).\n`
    + `export const FOOT_MASK = ${MASK};\nexport const FOOT_DATA = Object.freeze({\n${rows.join('\n')}\n});\n`;
}

if (has('--perch')) { let n = 0, bad = 0; for (const f of fs.readdirSync(DIR).filter((q) => q.endsWith('.glb') && !/_lod1/.test(q) && !DECOR.test(q)).sort()) { const p = perchOf(path.join(DIR, f)); if (!p) continue; n++; if (p.best || has('--all')) { bad += p.best ? 1 : 0; console.log(`${p.best ? '✗' : '✓'} ${f.slice(0, -4).padEnd(22)} perchoir ${[p.x, p.y, p.z].map(r2).join(' ')} : pieds ${p.dy === null ? 'sur rien' : p.dy + ' m'}, dégagé ${p.free} m${p.best ? ` ; mieux : ${p.best.slice(0, 3).join(' ')} (dégagé ${p.best[3]}, plat ${p.best[4]}/4)` : ''}`); } } console.log(`${n - bad} / ${n} perchoirs tiennent un corps accroupi`);
} else if (opt('--show')) {
  const k = opt('--show'), m = measure(path.join(DIR, k + '.glb')); if (!m) { console.error('pas de triangles : ' + k); process.exit(1); }
  console.log(k, 'boîte', m.box.map(r2).join(' '), `(${r2(m.box[1] - m.box[0])} x ${r2(m.box[3] - m.box[2])} m)`, 'haut', r2(m.top), 'plein', r2(m.fill), 'assise', m.seat);
  if (has('--map')) for (let j = 0; j < m.nz; j += 2) { let l = ''; for (let i = 0; i < m.nx; i += 2) l += m.M[j * m.nx + i] ? '#' : '.'; console.log(l); }
  if (has('--climb')) { const c = climb(path.join(DIR, k + '.glb')); console.log(`  matière ${c.mat}, perchoir ${c.perch || 'aucun'}, abords ${JSON.stringify(c.so)}`); c.sides.forEach((q, i) => console.log(`  côté ${['+X', '-X', '+Z', '-Z'][i]} : écart max ${q.gap} m ; prises à ${q.L.join(' ')}`)); }
} else {
  const t = text(all()), OUT2 = path.join(ROOT, 'www', 'src', 'shape_data.js'), t2 = shapeText(shapes()); fs.writeFileSync(CACHE, JSON.stringify(KEPT));
  if (has('--check')) { const ok = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === t, ok2 = fs.existsSync(OUT2) && fs.readFileSync(OUT2, 'utf8') === t2; console.log(ok && ok2 ? 'foot_data.js et shape_data.js à jour' : `${ok ? 'shape_data.js' : 'foot_data.js'} à refaire : node tools/foot.mjs`); process.exit(ok && ok2 ? 0 : 1); }
  fs.writeFileSync(OUT, t); console.log(`${OUT} : ${t.split('\n').length - 1} lignes`);
  fs.writeFileSync(OUT2, t2); console.log(`${OUT2} : ${t2.split('\n').length - 1} lignes`);
}
