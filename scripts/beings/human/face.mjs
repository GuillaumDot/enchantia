// scripts/beings/human/face.mjs — Peinture du visage (www/textures/humans/face_<type>_albedo.webp, 512 × 512), posée sur la tête par sa
// boîte de repos (gfx_cloth_tex.faceHead : u = 0,5 + x / largeur, v = (haut − y) / hauteur). RVB 0,5 = la peau telle quelle, plus sombre ou
// plus clair = lumières (front, nez, pommettes, paupières, menton), ombres larges, narines, barbe naissante. Alpha plein partout : le fichier sort sans alpha.
// Ce qui bouge avec l'émotion (sourcils, paupières, yeux, bouche) n'est PAS peint : le shader le dessine (www/src/gfx_face.js) aux repères de
// la fiche, que faceGeo donne dans le repère de la texture (www/src/face_data.js, écrit par make_humans.mjs).
import fs from 'node:fs';
import { noise, sstep } from '../bake.mjs';
import { encodeTexture } from '../glb.mjs';
// ex, ey : centre de l'œil ; ew, eh : demi-largeur et demi-hauteur (+18 % en hauteur) ; by : sourcil ; my, mw : bouche ; ny : bout du nez
const at = (C, k, o) => Object.fromEntries(Object.entries({ ex: 0.0305 * k, ey: C - 0.0115 * k, by: C + 0.0105 * k, my: C - 0.0838 * k, mw: 0.0225 * k, ny: C - 0.05 * k, jy: C - 0.09 * k, k, ...o }));
export const FACES = {
  adult_m: at(1.695, 1.07, { ew: 0.0146, eh: 0.0073, brow: 1, lip: 0.55, beard: 1, iris: [0.4, 0.27, 0.15] }),
  adult_f: at(1.697, 1.05, { ew: 0.0152, eh: 0.0087, brow: 0.65, lip: 1, beard: 0, lash: 1, iris: [0.32, 0.38, 0.24] }),
  child: { ex: 0.0295, ey: 0.9395, by: 0.9585, my: 0.894, mw: 0.0142, ny: 0.918, jy: 0.888, k: 0.92, ew: 0.0146, eh: 0.0096, brow: 0.58, lip: 0.65, beard: 0, iris: [0.42, 0.29, 0.17] },
  child_f: { ex: 0.0295, ey: 0.9395, by: 0.959, my: 0.894, mw: 0.0138, ny: 0.918, jy: 0.888, k: 0.92, ew: 0.015, eh: 0.0103, brow: 0.5, lip: 0.85, beard: 0, lash: 1, iris: [0.28, 0.38, 0.42] },
  infant: { ex: 0.0205, ey: 0.4955, by: 0.5095, my: 0.4665, mw: 0.0102, ny: 0.4815, jy: 0.466, k: 0.62, ew: 0.0095, eh: 0.0068, brow: 0.28, lip: 0.78, beard: 0, iris: [0.24, 0.32, 0.42] },
};
// f : fiche ; box : { w, h, top } de la tête dans le fichier ; un : (X, Y du fichier) -> [x, y] de la fiche
export function paintFace(f, box, un, S = 512) {
  const D = new Uint8Array(S * S * 4), g = (x, s) => Math.exp(-(x * x) / (s * s));
  const pad = 12, fadeEnd = Math.max(22, Math.round(S * 0.075));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const o = (j * S + i) * 4;
    const edgePx = Math.min(i, j, S - 1 - i, S - 1 - j);
    if (edgePx < pad) { D[o] = 128; D[o + 1] = 128; D[o + 2] = 128; D[o + 3] = 255; continue; }
    const edgeW = sstep(pad, fadeEnd, edgePx);
    const [x, y] = un(((i + 0.5) / S - 0.5) * box.w, box.top - (j + 0.5) / S * box.h), ax = Math.abs(x), k = f.k, n = noise(x * 750, y * 750, 3);
    const c = [0.5, 0.5, 0.5], mul = (r, v, b) => { c[0] *= r; c[1] *= v; c[2] *= b; };
    const tint = (w, r, v, b) => mul(1 + (r - 1) * w, 1 + (v - 1) * w, 1 + (b - 1) * w);

    // Grain de peau très léger
    mul(0.992 + 0.02 * n, 0.99 + 0.02 * n, 0.99 + 0.02 * n);

    // === LUMIÈRES (147 à 175 => mul 1.15..1.37, fondus 8 à 15 mm) ===
    // Front central + arcades supérieures
    tint(0.9 * g(ax, 0.036 * k) * g(y - (f.by + 0.026 * k), 0.018 * k), 1.30, 1.29, 1.26);
    // Arête du nez (du haut au bout)
    tint(0.95 * g(ax, 0.0068 * k) * g(y - (f.ey - 0.016 * k), 0.022 * k), 1.34, 1.32, 1.28);
    // Bout du nez lumineux
    tint(0.8 * g(ax, 0.0095 * k) * g(y - (f.ny + 0.002 * k), 0.0085 * k), 1.24, 1.18, 1.14);
    // Dessus des pommettes (fondus larges 12-15 mm)
    tint(0.9 * g(ax - 0.041 * k, 0.017 * k) * g(y - (f.ey - 0.022 * k), 0.013 * k), 1.31, 1.27, 1.23);
    // Paupière haute lumineuse (lisible sur peaux sombres)
    tint(0.85 * g(ax - f.ex, f.ew * 0.95) * g(y - (f.ey + f.eh * 1.35), f.eh * 0.65), 1.26, 1.24, 1.21);
    // Menton
    tint(0.85 * g(ax, 0.016 * k) * g(y - (f.my - 0.026 * k), 0.011 * k), 1.28, 1.27, 1.24);

    // === OMBRES LARGES (85 à 110 => mul 0.67..0.86) ===
    // Tempes
    tint(0.85 * g(ax - 0.068 * k, 0.018 * k) * g(y - (f.ey + 0.012 * k), 0.028 * k), 0.78, 0.77, 0.78);
    // Sous les pommettes (creux des joues)
    tint(0.8 * g(ax - 0.048 * k, 0.018 * k) * g(y - (f.ny - 0.014 * k), 0.016 * k), 0.80, 0.77, 0.77);
    // Côtés du nez
    tint(0.85 * g(ax - 0.0135 * k, 0.0065 * k) * g(y - (f.ey - 0.018 * k), 0.020 * k), 0.76, 0.73, 0.73);
    // Creux de l'orbite
    tint(0.75 * g((ax - f.ex) / (f.ew * 1.45), 1) * g((y - f.ey) / (f.eh * 2.0), 1), 0.80, 0.75, 0.74);
    // Sous la lèvre basse
    tint(0.7 * g(ax, 0.015 * k) * g(y - (f.my - 0.014 * k), 0.0055 * k), 0.74, 0.71, 0.71);
    // Ombre sous la mâchoire (fondue)
    tint(0.75 * g(ax, 0.052 * k) * g(y - (f.my - 0.044 * k), 0.014 * k), 0.76, 0.75, 0.76);

    // Couleur légère joues / nez (chaude, subtile)
    tint(0.45 * g(ax - 0.040 * k, 0.020 * k) * g(y - (f.ey - 0.028 * k), 0.015 * k), 1.07, 0.90, 0.87);

    // Barbe naissante homme : suit la mâchoire et la lèvre supérieure, fondu de 15 mm, jamais de bande horizontale jusqu'au bord
    if (f.beard) {
      const jawR = Math.hypot(ax / (0.054 * k), (y - (f.my - 0.014 * k)) / (0.034 * k));
      const jawMask = (1 - sstep(0.62, 1.05, jawR)) * sstep(f.ny + 0.004 * k, f.ny - 0.018 * k, y);
      const lipMask = g(ax, 0.024 * k) * g(y - (f.my + 0.011 * k), 0.007 * k);
      const mouthClear = 1 - 0.88 * g(ax, f.mw * 0.92) * g(y - f.my, 0.0085 * k);
      const stubble = Math.min(1, jawMask + 0.65 * lipMask) * mouthClear * (0.78 + 0.44 * n);
      tint(0.48 * stubble, 0.78, 0.79, 0.83);
    }

    // Narines plus douces et lisibles (>= 4 mm)
    tint(0.68 * (1 - sstep(0.0032 * k, 0.0068 * k, Math.hypot(ax - 0.0082 * k, (y - (f.ny - 0.0042 * k)) * 1.55))), 0.56, 0.48, 0.46);

    // Fondu exact vers 0.5 (128) sur les bords pour garantir 128 sur les 12 px extérieurs
    for (let q = 0; q < 3; q++) {
      const v = 0.5 + (c[q] - 0.5) * edgeW;
      D[o + q] = Math.max(24, Math.min(240, Math.round(v * 255)));
    }
    D[o + 3] = 255;
  }
  return { w: S, h: S, data: D };
}
// Repères de la fiche pour le shader : 16 nombres = uFg[4] (gfx_face.js). Fiche (m) = (sx · (u − 0,5) + ox, oy − sy · v).
export function faceGeo(f, box, un) {
  const [x0, y0] = un(0, box.top), [x1] = un(box.w, box.top), [x2, y2] = un(0, box.top - box.h), r = (v) => +v.toFixed(5);
  if (Math.abs(x2 - x0) > 0.002 || Math.abs(un(box.w, box.top)[1] - y0) > 0.002) throw new Error('tête penchée dans son repère : faceGeo suppose des axes droits');
  return [x1 - x0, y0 - y2, x0, y0, f.ex, f.ey, f.ew, f.eh, f.by, f.my, f.mw, f.k, f.brow, f.lip, f.lash ? 1 : 0, 1].map(r);
}
// Peint et écrit la texture d'un corps bâti (r : retour de buildBody) ; rend les repères du visage (faceGeo).
export function writeFace(kind, r, file) {
  const P = r.out.Head.pos, mn = [1e9, 1e9], mx = [-1e9, -1e9]; for (let i = 0; i < P.length; i++) if (i % 3 < 2) { mn[i % 3] = Math.min(mn[i % 3], P[i]); mx[i % 3] = Math.max(mx[i % 3], P[i]); }
  const box = { w: mx[0] - mn[0], h: mx[1] - mn[1], top: mx[1] }, e = encodeTexture(paintFace(FACES[kind], box, r.unHead), 90, true); fs.writeFileSync(file, e.bytes); return faceGeo(FACES[kind], box, r.unHead);
}
// Range les repères d'un visage dans www/src/face_data.js (les autres visages y restent).
export function saveGeo(file, kind, geo) {
  const lock = file + '.lock'; fs.mkdirSync(file.replace(/[^/\\]+$/, ''), { recursive: true }); // --jobs : plusieurs processus écrivent le même fichier, chacun son tour
  for (let i = 0; ; i++) { try { fs.mkdirSync(lock); break; } catch (e) { if (i > 400) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); } }
  try { put(file, kind, geo); } finally { fs.rmdirSync(lock); }
}
function put(file, kind, geo) {
  const old = fs.existsSync(file) ? JSON.parse((fs.readFileSync(file, 'utf8').match(/FACE_GEO = Object\.freeze\((\{[^]*?\})\);/) || [0, '{}'])[1]) : {}; old[kind] = geo;
  const rows = ['adult_m', 'adult_f', 'child', 'child_f', 'infant'].filter((k) => old[k]).map((k) => `  "${k}": [${old[k].join(', ')}]`).join(',\n');
  fs.writeFileSync(file, `// www/src/face_data.js — Repères du visage de chaque corps dans le repère de sa texture (pur). ÉCRIT par scripts/make_humans.mjs
// (scripts/beings/human/face.mjs : faceGeo) : ne pas retoucher à la main. 16 nombres par corps = uFg[4] du shader (gfx_face.js) :
//   [sx, sy, ox, oy,  ex, ey, ew, eh,  by, my, mw, k,  sourcil, lèvre, cils, 1]   fiche (m) = (sx · (u − 0,5) + ox, oy − sy · v)
//   ex, ey : centre de l'œil ; ew, eh : ses demi-axes ; by : sourcil ; my, mw : bouche et sa demi-largeur ; k : taille du visage
export const FACE_GEO = Object.freeze({\n${rows}\n});\n`);
}
