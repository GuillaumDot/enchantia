#!/usr/bin/env node
// tools/foot.mjs — Emprise au sol de chaque modèle du jeu (www/models/*.glb), mesurée sur ses vrais triangles : ce qui occupe la
// tranche où passe un corps (de LO à HI au-dessus du sol), vue de dessus, en carreaux de 4 cm. Écrit www/src/foot_data.js (pur,
// généré : ne pas éditer à la main), lu par foot.js (cases bloquées, bosses de rendu) et obj_use.js (hauteur d'assise).
//   node tools/foot.mjs                 mesure tout et écrit www/src/foot_data.js
//   node tools/foot.mjs --show int_bench --map   une clé : boîte, hauteur, remplissage, et la carte vue de dessus (# plein)
//   node tools/foot.mjs --check         dit si foot_data.js est à jour (code de sortie 1 sinon)
// Par clé : [x0, x1, z0, z1, top, fill, seat, mask] en m, repère du modèle (façade +Z, pied à Y = 0) : boîte de la tranche, hauteur
// du modèle, part de la boîte vraiment pleine (rond ≈ 0,78), dessus plat le plus large entre 0,3 et 1,1 m (assise ; 0 : aucun), et
// la carte de ce qui est plein en carreaux de MASK m (hexadécimal, ligne par ligne de z0 à z1, bit de poids faible = x0).
// Bâtiments, murs et remparts n'y sont pas : ils restent posés par cases entières (town_solid.js).
import fs from 'fs';
import path from 'path';
import { ROOT, www } from './lib/repo.mjs';

const LO = 0.12, HI = 1.8, CELL = 0.04, argv = process.argv.slice(2), has = (k) => argv.includes(k), opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const DIR = path.join(www(), 'models'), OUT = path.join(ROOT, 'www', 'src', 'foot_data.js');
const SKIP = /^(beast_|human_|hm_|wpn_|armor_|prost_|ambient_|crop_|corpse_|tree_|bush_|fern_|grass_|reeds_|bldg_|house_|tavern_|stilt_|castle_|watchtower|palisade|wall_|roof|cave_|archway|bridge_|throne|prop_door|prop_portcullis|prop_reeds_|prop_wetland_|prop_water_lil|prop_field_)/, MASK = 0.2; // êtres, pièces portées, végétation (gfx_flora a ses bosses)

function glb(file) { // { json, bin } d'un .glb
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const o = 20 + jl, bl = b.readUInt32LE(o); return { json, bin: b.subarray(o + 8, o + 8 + bl) };
}
const N = { 5126: [4, (d, o) => d.readFloatLE(o), 1], 5122: [2, (d, o) => d.readInt16LE(o), 32767], 5123: [2, (d, o) => d.readUInt16LE(o), 65535], 5120: [1, (d, o) => d.readInt8(o), 127], 5121: [1, (d, o) => d.readUInt8(o), 255], 5125: [4, (d, o) => d.readUInt32LE(o), 1] };
function read(g, ai, comps) { // accesseur -> tableau de nombres (normalisé si besoin)
  const a = g.json.accessors[ai], v = g.json.bufferViews[a.bufferView], [sz, rd, mx] = N[a.componentType];
  const stride = v.byteStride || sz * comps, base = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * comps);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < comps; c++) { const x = rd(g.bin, base + i * stride + c * sz); out[i * comps + c] = a.normalized ? Math.max(-1, x / mx) : x; }
  return out;
}
const mul = (A, B) => { const C = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) C[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k]; return C; };
function local(n) { // matrice (colonnes) d'un nœud
  if (n.matrix) return n.matrix.slice();
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}
function tris(g) { // tous les triangles du modèle, en repère du modèle : [[x,y,z] x3]
  const T = [], J = g.json, walk = (ni, M) => {
    const n = J.nodes[ni], W = mul(M, local(n));
    if (n.mesh !== undefined) for (const p of J.meshes[n.mesh].primitives) {
      if (p.mode !== undefined && p.mode !== 4) continue;
      const P = read(g, p.attributes.POSITION, 3), cnt = P.length / 3, I = p.indices !== undefined ? read(g, p.indices, 1) : Float64Array.from({ length: cnt }, (_, i) => i);
      const V = (i) => [W[0] * P[i * 3] + W[4] * P[i * 3 + 1] + W[8] * P[i * 3 + 2] + W[12], W[1] * P[i * 3] + W[5] * P[i * 3 + 1] + W[9] * P[i * 3 + 2] + W[13], W[2] * P[i * 3] + W[6] * P[i * 3 + 1] + W[10] * P[i * 3 + 2] + W[14]];
      for (let i = 0; i + 2 < I.length; i += 3) T.push([V(I[i]), V(I[i + 1]), V(I[i + 2])]);
    }
    for (const c of n.children || []) walk(c, W);
  };
  const sc = J.scenes[J.scene || 0], I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; for (const r of sc.nodes) walk(r, I4);
  return T;
}
function clip(poly, y, keepAbove) { // Sutherland-Hodgman contre le plan horizontal y
  const out = [], inS = (p) => (keepAbove ? p[1] >= y : p[1] <= y);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ia = inS(a), ib = inS(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (y - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]); }
  }
  return out;
}
function raster(poly, M, x0, z0, nx, nz) { // remplit les carreaux couverts par le polygone (vu de dessus) ; un trait fin compte aussi
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
  for (const p of poly) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[2]); d = Math.max(d, p[2]); }
  const i0 = Math.max(0, Math.floor((a - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((b - x0) / CELL)), j0 = Math.max(0, Math.floor((c - z0) / CELL)), j1 = Math.min(nz - 1, Math.floor((d - z0) / CELL));
  const inside = (x, z) => { let s = 0; for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length], cr = (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]); if (cr > 1e-12) s |= 1; else if (cr < -1e-12) s |= 2; if (s === 3) return false; } return true; };
  const thin = i1 - i0 < 2 || j1 - j0 < 2 || Math.abs(polyArea(poly)) < CELL * CELL * 2;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (thin || inside(x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL)) M[j * nx + i] = 1;
}
const polyArea = (p) => { let s = 0; for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length]; s += a[0] * b[2] - b[0] * a[2]; } return s / 2; };

export function measure(file) {
  const T = tris(glb(file)); if (!T.length) return null;
  let top = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const t of T) for (const p of t) { top = Math.max(top, p[1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  const nx = Math.ceil((x1 - x0) / CELL) + 1, nz = Math.ceil((z1 - z0) / CELL) + 1, M = new Uint8Array(nx * nz), hi = Math.min(HI, top);
  for (const t of T) { const p = clip(clip(t, LO, true), hi, false); if (p.length >= 3) raster(p, M, x0, z0, nx, nz); }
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
  return { box, top, fill, seat, M, nx, nz, a, c, mask };
}

const r2 = (x) => Math.round(x * 100) / 100;
function all() {
  const keys = fs.readdirSync(DIR).filter((f) => f.endsWith('.glb') && !/_lod1\.glb$/.test(f)).map((f) => f.slice(0, -4)).filter((k) => !SKIP.test(k)).sort(), F = {};
  for (const k of keys) { const m = measure(path.join(DIR, k + '.glb')); if (m) F[k] = [...[...m.box, m.top, m.fill, m.seat].map(r2), m.mask]; }
  return F;
}
function text(F) {
  const L = Object.entries(F).map(([k, v]) => `  ${k}: [${v.slice(0, 7).join(', ')}, '${v[7]}']`), rows = [];
  for (let i = 0; i < L.length; i++) rows.push(L[i] + (i + 1 < L.length ? ',' : ''));
  return `// www/src/foot_data.js — GÉNÉRÉ par tools/foot.mjs (ne pas éditer) : emprise mesurée des modèles www/models/*.glb, tranche ${LO}-${HI} m.\n`
    + `// Clé : [x0, x1, z0, z1, top, fill, seat, mask] (m, repère du modèle ; fill : part pleine de la boîte ; seat : hauteur d'assise, 0 sans ;\n`
    + `// mask : carreaux de ${MASK} m pleins, en hexadécimal, ligne par ligne de z0 à z1, bit faible = x0).\n`
    + `export const FOOT_MASK = ${MASK};\nexport const FOOT_DATA = Object.freeze({\n${rows.join('\n')}\n});\n`;
}

if (opt('--show')) {
  const k = opt('--show'), m = measure(path.join(DIR, k + '.glb')); if (!m) { console.error('pas de triangles : ' + k); process.exit(1); }
  console.log(k, 'boîte', m.box.map(r2).join(' '), `(${r2(m.box[1] - m.box[0])} x ${r2(m.box[3] - m.box[2])} m)`, 'haut', r2(m.top), 'plein', r2(m.fill), 'assise', m.seat);
  if (has('--map')) for (let j = 0; j < m.nz; j += 2) { let l = ''; for (let i = 0; i < m.nx; i += 2) l += m.M[j * m.nx + i] ? '#' : '.'; console.log(l); }
} else {
  const t = text(all());
  if (has('--check')) { const ok = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === t; console.log(ok ? 'foot_data.js à jour' : 'foot_data.js à refaire : node tools/foot.mjs'); process.exit(ok ? 0 : 1); }
  fs.writeFileSync(OUT, t); console.log(`${OUT} : ${t.split('\n').length - 1} lignes`);
}
