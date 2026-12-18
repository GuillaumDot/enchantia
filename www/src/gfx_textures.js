// www/src/gfx_textures.js — Dalles Semi-PBR : WebP Grok (sol 512²) si présent, sinon triplet procédural Dark Diorama 256² (< 50 ms).
import * as THREE from '../vendor/three.module.min.js';

export const KINDS = ['cobble', 'mud', 'grass', 'moss', 'basalt', 'snow', 'wood', 'stone', 'metal', 'grass_dry', 'leaves_forest']; // nouveaux kinds en FIN (indices d'atlas stables)
// Palette désaturée (0.55-0.70) : [ombre, lumière] par kind, rugosité de base.
const PAL = {
  cobble: [[52, 50, 47], [104, 99, 90], 0.82], mud: [[46, 36, 27], [88, 70, 52], 0.9], grass: [[34, 44, 26], [78, 92, 54], 0.92],
  moss: [[30, 42, 30], [66, 84, 58], 0.95], basalt: [[30, 31, 34], [72, 73, 77], 0.78], snow: [[150, 156, 166], [212, 216, 222], 0.6],
  wood: [[48, 34, 24], [102, 76, 52], 0.86], stone: [[64, 62, 58], [124, 120, 112], 0.8], metal: [[56, 58, 62], [132, 136, 142], 0.4],
  grass_dry: [[66, 58, 34], [128, 112, 70], 0.94], leaves_forest: [[40, 30, 20], [96, 70, 42], 0.93]
};
const S = 256, T = {}, ATLAS = {};
// Atlas de sol 3x4 : albedo en cases 512² (1536x2048), rugosité en 256² (canal G, basse fréquence). Pas d'atlas normal : le shader terrain ne le lit pas.
const COLS = 3, ROWS = 4, CELL = { albedo: 512, rough: 256 };
let pending = 0; // WebP en vol : à 0, la copie CPU des atlas est libérée après l'envoi GPU (RAM iPhone)

function h2(x, y, s) { // hash entier déterministe (pas d’aléa runtime)
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vn(x, y, sc, s) { // bruit de valeur périodique (dalle sans couture)
  const n = S / sc, gx = Math.floor(x / sc), gy = Math.floor(y / sc), fx = x / sc - gx, fy = y / sc - gy;
  const a = h2(gx % n, gy % n, s), b = h2((gx + 1) % n, gy % n, s), c = h2(gx % n, (gy + 1) % n, s), d = h2((gx + 1) % n, (gy + 1) % n, s);
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function height(kind, x, y, k) {
  const f = vn(x, y, 64, k) * 0.5 + vn(x, y, 16, k + 1) * 0.3 + vn(x, y, 4, k + 2) * 0.2;
  if (kind === 'cobble' || kind === 'stone') { // pavés : cellules décalées + joints
    const cs = kind === 'cobble' ? 32 : 64, row = Math.floor(y / cs), ox = (row & 1) * cs / 2, lx = (x + ox) % cs, ly = y % cs;
    const e = Math.min(lx, cs - lx, ly, cs - ly) / (cs * 0.5);
    return Math.min(1, e * 3) * (0.55 + 0.45 * h2(Math.floor((x + ox) / cs) % (S / cs), row % (S / cs), k)) * (0.7 + f * 0.3);
  }
  if (kind === 'wood') { const p = y % 42; return (p < 2 ? 0.1 : 0.6) + Math.sin(x * 0.05 + vn(x, y, 32, k) * 6) * 0.15 + f * 0.2; }
  if (kind === 'grass') return f * 0.6 + h2(x, y, k) * 0.4;
  if (kind === 'metal') return 0.55 + f * 0.2 + (h2(x >> 3, y >> 3, k) > 0.93 ? -0.3 : 0);
  return f;
}

function canvas() { const c = document.createElement('canvas'); c.width = c.height = S; return c; }

function genTile(kind, k) {
  const [lo, hi, r0] = PAL[kind], al = canvas(), bu = canvas(), ro = canvas();
  const ia = new ImageData(S, S), ib = new ImageData(S, S), ir = new ImageData(S, S), A = ia.data, B = ib.data, R = ir.data;
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) {
    const h = height(kind, x, y, k * 7), j = h2(x, y, k + 9) * 0.08;
    for (let c = 0; c < 3; c++) A[i + c] = lo[c] + (hi[c] - lo[c]) * Math.min(1, h + j);
    B[i] = B[i + 1] = B[i + 2] = h * 255;
    R[i] = R[i + 1] = R[i + 2] = Math.min(255, (r0 + (0.5 - h) * 0.2) * 255);
    A[i + 3] = B[i + 3] = R[i + 3] = 255;
  }
  al.getContext('2d').putImageData(ia, 0, 0); bu.getContext('2d').putImageData(ib, 0, 0); ro.getContext('2d').putImageData(ir, 0, 0);
  return { albedo: al, normal: bu, rough: ro };
}

function tex(c, srgb) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function atlasLayer(name) { // atlas 3x4 pour le splatting du sol
  if (ATLAS[name]) return ATLAS[name];
  const c = document.createElement('canvas'); c.width = COLS * CELL[name]; c.height = ROWS * CELL[name];
  const g = c.getContext('2d'), t = tex(c, name === 'albedo');
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return (ATLAS[name] = { c, g, t });
}

function blit(kind, layer, src) { // src = image pleine résolution (512²) ou dalle procédurale 256² agrandie
  const n = CELL[layer]; if (!n) return;
  const i = KINDS.indexOf(kind), a = atlasLayer(layer);
  a.g.drawImage(src, (i % COLS) * n, Math.floor(i / COLS) * n, n, n); a.t.needsUpdate = true;
}

function settle() { // toutes les dalles sont là : après le prochain envoi GPU, le canvas retombe à 1 px (~16 Mo rendus)
  if (--pending > 0) return;
  for (const k in ATLAS) { const a = ATLAS[k]; a.t.onUpdate = () => { a.t.onUpdate = null; a.c.width = a.c.height = 1; }; }
}

function tryWebp(kind, layer, tile) { // fallback silencieux : l'image Grok remplace la dalle dès qu'elle arrive
  if (typeof Image === 'undefined') return;
  const img = new Image(); pending++;
  img.onload = () => {
    tile[layer].getContext('2d').drawImage(img, 0, 0, S, S);
    const t = T[kind] && T[kind][layer === 'albedo' ? 'map' : layer === 'normal' ? 'bumpMap' : 'roughnessMap'];
    if (t) t.needsUpdate = true;
    blit(kind, layer, img); settle();
  };
  img.onerror = settle;
  img.src = `./textures/tex_${kind}_${layer}${VARIANT[kind] || ''}.webp`;
}

const VARIANT = { mud: '_v4' }; // boue : variante sans ornières répétées (motif « vers » visible en plongée)
let tiles = null;
function ensureTiles() {
  if (tiles) return tiles;
  tiles = {};
  KINDS.forEach((kind, k) => {
    const t = tiles[kind] = genTile(kind, k + 1);
    for (const l of ['albedo', 'normal', 'rough']) { blit(kind, l, t[l]); tryWebp(kind, l, t); }
  });
  return tiles;
}

export function getSemiPbr(kind) {
  if (T[kind]) return T[kind];
  const t = ensureTiles()[kind] || tiles.stone;
  return (T[kind] = { map: tex(t.albedo, true), bumpMap: tex(t.normal, false), roughnessMap: tex(t.rough, false) });
}

export function getTerrainAtlas() {
  ensureTiles();
  return { map: atlasLayer('albedo').t, bump: null, rough: atlasLayer('rough').t }; // bump : non lu par le terrain
}

export function makeRadialTexture(size = 64, inner = 0.0, alpha = 0.85) { // disque d'ombre de contact
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, size * inner, size / 2, size / 2, size / 2);
  gr.addColorStop(0, `rgba(0,0,0,${alpha})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

export function makeWaterNormal() { // normal map procédurale périodique (ondulations)
  const c = canvas(), id = new ImageData(S, S), D = id.data;
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) {
    const hx = vn(x + 1, y, 32, 77) - vn(x - 1 + S, y, 32, 77) + (vn(x + 1, y, 8, 78) - vn(x - 1 + S, y, 8, 78)) * 0.5;
    const hy = vn(x, y + 1, 32, 77) - vn(x, y - 1 + S, 32, 77) + (vn(x, y + 1, 8, 78) - vn(x, y - 1 + S, 8, 78)) * 0.5;
    D[i] = 128 - hx * 380; D[i + 1] = 128 - hy * 380; D[i + 2] = 255; D[i + 3] = 255;
  }
  c.getContext('2d').putImageData(id, 0, 0);
  const t = tex(c, false);
  const img = typeof Image !== 'undefined' ? new Image() : null;
  if (img) { img.onload = () => { c.getContext('2d').drawImage(img, 0, 0, S, S); t.needsUpdate = true; }; img.onerror = () => { if (!img.src.endsWith('/tex_water_normal.webp')) img.src = './textures/tex_water_normal.webp'; }; img.src = './textures/tex_water_normal_v22.webp'; } // v22.2 : normale sans perte, repli sur l'ancienne
  return t;
}

export function buildImageAtlas(urls, cols, rows, cw, ch = cw) { // atlas d'images Grok optionnelles : mask[i] = 1 quand la case i est chargée
  const n = urls.length, mask = new Float32Array(n), out = { tex: null, mask, loaded: 0 };
  if (typeof document === 'undefined') { out.tex = new THREE.Texture(); return out; }
  const c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * ch;
  const g = c.getContext('2d'), t = out.tex = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  urls.forEach((u, i) => {
    const img = new Image();
    img.onload = () => { g.drawImage(img, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch); mask[i] = 1; out.loaded++; t.needsUpdate = true; };
    img.onerror = () => {}; img.src = u;
  });
  return out;
}
