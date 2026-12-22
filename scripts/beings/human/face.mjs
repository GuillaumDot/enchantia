// scripts/beings/human/face.mjs — Peinture du visage (www/textures/humans/face_<type>_albedo.webp, 512 × 512), posée sur la tête par sa
// boîte de repos (gfx_cloth_tex.faceHead : u = 0,5 + x / largeur, v = (haut − y) / hauteur). RVB 0,5 = la peau telle quelle, plus sombre ou
// plus chaud = sourcils, lèvres, joues, barbe naissante ; alpha 1 = peint tel quel et luisant (le globe de l'œil). Les traits suivent les
// creux et les bosses du modèle : mêmes cotes que flesh.mjs.
import fs from 'node:fs';
import { noise, sstep } from '../bake.mjs';
import { encodeTexture } from '../glb.mjs';
// ex, ey : centre de l'œil ; ew, eh : demi-largeur et demi-hauteur ; by : sourcil ; my, mw : bouche ; ny : bout du nez (m, repère de la fiche)
const at = (C, k, o) => Object.fromEntries(Object.entries({ ex: 0.0305 * k, ey: C - 0.0115 * k, by: C + 0.0095 * k, my: C - 0.0838 * k, mw: 0.0215 * k, ny: C - 0.05 * k, jy: C - 0.09 * k, k, ...o }));
export const FACES = {
  adult_m: at(1.695, 1.07, { ew: 0.0142, eh: 0.0062, brow: 1, lip: 0.55, beard: 1, iris: [0.4, 0.27, 0.15] }),
  adult_f: at(1.697, 1.05, { ew: 0.0148, eh: 0.0074, brow: 0.62, lip: 1, beard: 0, lash: 1, iris: [0.32, 0.38, 0.24] }),
  child: { ex: 0.0295, ey: 0.9395, by: 0.9575, my: 0.894, mw: 0.0135, ny: 0.918, jy: 0.888, k: 0.92, ew: 0.0142, eh: 0.0082, brow: 0.55, lip: 0.6, beard: 0, iris: [0.42, 0.29, 0.17] },
  child_f: { ex: 0.0295, ey: 0.9395, by: 0.958, my: 0.894, mw: 0.013, ny: 0.918, jy: 0.888, k: 0.92, ew: 0.0146, eh: 0.0088, brow: 0.45, lip: 0.85, beard: 0, lash: 1, iris: [0.28, 0.38, 0.42] },
  infant: { ex: 0.0205, ey: 0.4955, by: 0.5085, my: 0.4665, mw: 0.0095, ny: 0.4815, jy: 0.466, k: 0.62, ew: 0.0092, eh: 0.0058, brow: 0.2, lip: 0.75, beard: 0, iris: [0.24, 0.32, 0.42] },
};
// f : fiche ; box : { w, h, top } de la tête dans le fichier ; un : (X, Y du fichier) -> [x, y] de la fiche
export function paintFace(f, box, un, S = 512) {
  const D = new Uint8Array(S * S * 4), g = (x, s) => Math.exp(-(x * x) / (s * s)), lin = [0, 0, 0];
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const [x, y] = un(((i + 0.5) / S - 0.5) * box.w, box.top - (j + 0.5) / S * box.h), ax = Math.abs(x), sx = Math.sign(x) || 1, k = f.k, n = noise(x * 900, y * 900, 3), c = [0.5, 0.5, 0.5], mul = (r, v, b) => { c[0] *= r; c[1] *= v; c[2] *= b; };
    const tint = (w, r, v, b) => mul(1 + (r - 1) * w, 1 + (v - 1) * w, 1 + (b - 1) * w), ex = (ax - f.ex) / f.ew, ey = (y - f.ey) / f.eh;
    mul(0.99 + 0.03 * n, 0.985 + 0.03 * n, 0.985 + 0.03 * n);
    tint(0.75 * g(ax - 0.042 * k, 0.02 * k) * g(y - (f.ey - 0.026 * k), 0.016 * k), 1.1, 0.84, 0.8); tint(0.6 * g(x, 0.011 * k) * g(y - f.ny, 0.012 * k), 1.08, 0.84, 0.8); // joues, bout du nez
    tint(0.85 * g((ax - f.ex) / (f.ew * 1.5), 1) * g((y - f.ey) / (f.eh * 2.3), 1), 0.74, 0.66, 0.64); // creux de l'œil
    if (f.beard) tint(0.5 * sstep(f.ny - 0.004, f.ny - 0.03 * k, y) * (1 - 0.8 * g(ax, 0.019 * k) * g(y - f.my, 0.008 * k)) * (0.7 + 0.6 * n), 0.74, 0.75, 0.8); // barbe naissante
    const bx = (ax - f.ex * 0.98) / (f.ew * 1.5), arc = f.by + 0.0032 * k * (1 - bx * bx) - 0.0012 * k * bx, bt = 0.0036 * k * (0.5 + f.brow * 0.55) * (1 - 0.5 * Math.max(0, bx)); // sourcil : épais au nez, fin à la tempe
    tint((1 - sstep(0.88, 1.12, Math.abs(bx))) * (1 - sstep(bt * 0.55, bt * 1.25, Math.abs(y - arc))) * (0.55 + 0.4 * f.brow) * (0.82 + 0.35 * noise(x * 1500 + y * 500, y * 300, 9)), 0.2, 0.17, 0.16);
    tint(0.8 * (1 - sstep(0.0025 * k, 0.0055 * k, Math.hypot(ax - 0.0078 * k, (y - (f.ny - 0.004 * k)) * 1.7))), 0.42, 0.32, 0.3); // narines
    const lx = ax / f.mw, up = 0.0068 * k * (1 - lx * lx) * (lx < 0.2 ? 0.86 + lx * 0.7 : 1), lo = 0.0082 * k * (1 - lx * lx), dy = y - f.my; // lèvres, trait de la bouche, ombre dessous
    if (lx < 1) tint((0.45 + 0.5 * f.lip) * (dy > 0 ? 1 - sstep(up * 0.75, up * 1.15, dy) : 1 - sstep(lo * 0.75, lo * 1.15, -dy)), 0.98, 0.6, 0.6);
    tint((1 - sstep(0.9, 1.12, lx)) * (1 - sstep(0.0007 * k, 0.0021 * k, Math.abs(dy + 0.0012 * k * lx * lx))), 0.42, 0.26, 0.26); tint(0.4 * g(x, 0.013 * k) * g(y - (f.my - 0.0145 * k), 0.0045 * k), 0.76, 0.72, 0.72);
    let a = 0; const lid = 1 - ex * ex, topL = lid > 0 ? Math.pow(lid, 0.62) * (1 - 0.12 * ex) : -1, botL = lid > 0 ? -0.72 * Math.pow(lid, 0.8) : 1, e1 = 1.5 / 512 * box.h / f.eh;
    const inn = lid > 0 ? Math.min(sstep(-e1, e1, topL - ey), sstep(-e1, e1, ey - botL)) : 0;
    tint((1 - inn) * (Math.abs(ex) < 1.12 ? 1 - sstep(0.08, 0.34 + (f.lash ? 0.12 : 0), Math.abs(ey - Math.max(topL, -0.1))) : 0), f.lash ? 0.2 : 0.34, f.lash ? 0.15 : 0.26, f.lash ? 0.14 : 0.24); // bord de la paupière, cils
    if (inn > 0) { // globe : blanc cassé, iris, pupille, reflet
      const r = Math.hypot(ax - f.ex, (y - f.ey - f.eh * 0.1)) / (f.eh * 0.98), sh = 0.62 + 0.38 * sstep(1, 0.35, ey - (topL - 1)); lin[0] = 0.8; lin[1] = 0.77; lin[2] = 0.72;
      const ir = 1 - sstep(0.88, 1.02, r), pu = 1 - sstep(0.4, 0.5, r), hl = 1 - sstep(0.12, 0.24, Math.hypot((x * sx - f.ex) * sx + f.eh * 0.34, y - f.ey - f.eh * 0.46) / f.eh);
      for (let q = 0; q < 3; q++) { let v = lin[q]; v += (f.iris[q] * (0.75 + 0.7 * sstep(0.45, 0.85, r)) + 0.02 - v) * ir; v += (0.015 - v) * pu; v *= sh; v += (0.95 - v) * hl; c[q] = c[q] * (1 - inn) + v * inn; } a = inn;
    }
    const o = (j * S + i) * 4; for (let q = 0; q < 3; q++) D[o + q] = Math.max(0, Math.min(255, Math.round(c[q] * 255))); D[o + 3] = Math.round(a * 255);
  }
  return { w: S, h: S, data: D };
}
// Peint et écrit la texture d'un corps bâti (r : retour de buildBody).
export function writeFace(kind, r, file) {
  const P = r.out.Head.pos, mn = [1e9, 1e9], mx = [-1e9, -1e9]; for (let i = 0; i < P.length; i++) if (i % 3 < 2) { mn[i % 3] = Math.min(mn[i % 3], P[i]); mx[i % 3] = Math.max(mx[i % 3], P[i]); }
  const e = encodeTexture(paintFace(FACES[kind], { w: mx[0] - mn[0], h: mx[1] - mn[1], top: mx[1] }, r.unHead), 88, true); fs.writeFileSync(file, e.bytes); return e.bytes.length;
}
