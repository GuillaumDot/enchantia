// scripts/beings/human/face.mjs — Peinture du visage (www/textures/humans/face_<type>_albedo.webp, 512 × 512), posée sur la tête par sa
// boîte de repos (gfx_cloth_tex.faceHead : u = 0,5 + x / largeur, v = (haut − y) / hauteur). RVB 0,5 = la peau telle quelle, plus sombre ou
// plus clair = lumières (front, arcade, nez, pommettes, paupières, menton), ombres larges (dessous d'œil, creux de joue, oreille, mâchoire),
// narines, barbe naissante. Alpha plein partout : le fichier sort sans alpha.
// Ce qui bouge avec l'émotion (sourcils, paupières, yeux, bouche) n'est PAS peint : le shader le dessine (www/src/gfx_face.js) aux repères de
// la fiche, que faceGeo donne dans le repère de la texture (www/src/face_data.js, écrit par make_humans.mjs).
import fs from 'node:fs';
import { noise, sstep } from '../bake.mjs';
import { encodeTexture } from '../glb.mjs';
// ex, ey : centre de l'œil ; ew, eh : demi-largeur et demi-hauteur (+18 % en hauteur) ; by : sourcil ; my, mw : bouche ; ny : bout du nez
const at = (C, k, o) => Object.fromEntries(Object.entries({ ex: 0.0305 * k, ey: C - 0.0115 * k, by: C + 0.0105 * k, my: C - 0.0838 * k, mw: 0.0225 * k, ny: C - 0.05 * k, jy: C - 0.09 * k, k, ...o }));
export const FACES = {
  adult_m: at(1.695, 1.07, { ew: 0.0146, eh: 0.0073, brow: 1, lip: 0.55, beard: 1, iris: [0.4, 0.27, 0.15] }),
  sculpt_m: at(1.695, 1.07, { ew: 0.0146, eh: 0.0073, brow: 1, lip: 0.55, beard: 1 }), // sculpt_* : œil, sourcil, nez et bouche lus sur le corps rendu (sculpt/bones.mjs, restBones().face)
  adult_f: at(1.697, 1.05, { ew: 0.0152, eh: 0.0087, brow: 0.65, lip: 1, beard: 0, lash: 1, iris: [0.32, 0.38, 0.24] }),
  sculpt_f: at(1.697, 1.05, { ew: 0.0152, eh: 0.0087, brow: 0.65, lip: 1, beard: 0 }),
  sculpt_c: { jy: 0.888, k: 0.92, ew: 0.0146, eh: 0.0096, brow: 0.3, lip: 0.65, beard: 0 }, sculpt_cf: { jy: 0.888, k: 0.92, ew: 0.015, eh: 0.0103, brow: 0.25, lip: 0.85, beard: 0 },
  child: { ex: 0.0295, ey: 0.9395, by: 0.9585, my: 0.894, mw: 0.0142, ny: 0.918, jy: 0.888, k: 0.92, ew: 0.0146, eh: 0.0096, brow: 0.3, lip: 0.65, beard: 0, iris: [0.42, 0.29, 0.17] },
  child_f: { ex: 0.0295, ey: 0.9395, by: 0.959, my: 0.894, mw: 0.0138, ny: 0.918, jy: 0.888, k: 0.92, ew: 0.015, eh: 0.0103, brow: 0.25, lip: 0.85, beard: 0, lash: 1, iris: [0.28, 0.38, 0.42] },
  infant: { ex: 0.0205, ey: 0.4955, by: 0.5095, my: 0.4665, mw: 0.0102, ny: 0.4815, jy: 0.466, k: 0.62, ew: 0.0095, eh: 0.0068, brow: 0.28, lip: 0.78, beard: 0, iris: [0.24, 0.32, 0.42] },
};
// f : fiche ; box : { w, h, top } de la tête dans le fichier ; un : (X, Y du fichier) -> [x, y] de la fiche
export function paintFace(f, box, un, S = 512) {
  const D = new Uint8Array(S * S * 4), g = (x, s) => Math.exp(-(x * x) / (s * s));
  const pad = 12, fadeEnd = Math.max(22, Math.round(S * 0.075)), adult = f.k >= 1 ? 1 : 0;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const o = (j * S + i) * 4;
    const edgePx = Math.min(i, j, S - 1 - i, S - 1 - j);
    if (edgePx < pad) { D[o] = 128; D[o + 1] = 128; D[o + 2] = 128; D[o + 3] = 255; continue; }
    const edgeW = sstep(pad, fadeEnd, edgePx);
    const [x, y] = un(((i + 0.5) / S - 0.5) * box.w, box.top - (j + 0.5) / S * box.h), ax = Math.abs(x), k = f.k, n = noise(x * 750, y * 750, 3);
    const c = [0.5, 0.5, 0.5], mul = (r, v, b) => { c[0] *= r; c[1] *= v; c[2] *= b; };
    const tint = (w, r, v, b) => mul(1 + (r - 1) * w, 1 + (v - 1) * w, 1 + (b - 1) * w);

    // Grain de peau fin (plus doux sur l'enfant)
    const gr = f.k >= 1 ? 0.018 : 0.006;
    mul(1 - gr * 0.4 + gr * n, 1 - gr * 0.5 + gr * n, 1 - gr * 0.5 + gr * n);

    // === LUMIÈRES SUR LE RELIEF SCULPTÉ (peaux sombres lisibles par la lumière, pas par le noir) ===
    // Front central et bosses frontales
    tint(0.92 * g(ax, 0.038 * k) * g(y - (f.by + 0.028 * k), 0.019 * k), 1.33, 1.31, 1.28);
    // Arcade sourcilière sculptée
    tint(0.75 * adult * g(ax - f.ex * 0.9, 0.022 * k) * g(y - (f.by + 0.008 * k), 0.008 * k), 1.20, 1.18, 1.15);
    // Arête du nez (fine, suit l'arête sculptée)
    tint(0.95 * g(ax, 0.0062 * k) * g(y - (f.ey - 0.017 * k), 0.023 * k), 1.35, 1.33, 1.29);
    // Pointe du nez et ailes du nez
    tint(0.85 * g(ax, 0.009 * k) * g(y - (f.ny + 0.0025 * k), 0.008 * k), 1.28, 1.22, 1.17);
    tint(0.55 * g(ax - 0.0125 * k, 0.0055 * k) * g(y - (f.ny - 0.001 * k), 0.0055 * k), 1.16, 1.13, 1.10);
    // Dessus des pommettes (large, remonte le volume sur peaux sombres)
    tint(0.92 * g(ax - 0.042 * k, 0.018 * k) * g(y - (f.ey - 0.021 * k), 0.013 * k), 1.34, 1.30, 1.25);
    // Paupière haute lumineuse
    tint(0.82 * g(ax - f.ex, f.ew * 0.95) * g(y - (f.ey + f.eh * 1.35), f.eh * 0.65), 1.24, 1.22, 1.19);
    // Crêtes du philtrum (léger relief sous le nez)
    tint(0.45 * adult * g(ax - 0.0045 * k, 0.0032 * k) * g(y - (f.my + 0.012 * k), 0.0065 * k), 1.14, 1.12, 1.10);
    // Menton sculpté
    tint(0.88 * g(ax, 0.016 * k) * g(y - (f.my - 0.028 * k), 0.011 * k), 1.31, 1.29, 1.25);

    // === OMBRES ANATOMIQUES DOUCES (jamais de noir dur, clarté >= 68) ===
    // Tempes
    tint(0.8 * adult * g(ax - 0.068 * k, 0.017 * k) * g(y - (f.ey + 0.014 * k), 0.028 * k), 0.80, 0.79, 0.80);
    // Creux de l'orbite
    tint(0.72 * g((ax - f.ex) / (f.ew * 1.48), 1) * g((y - f.ey) / (f.eh * 1.95), 1), 0.82, 0.78, 0.77);
    // Dessous de l'œil (cerne / sillon infra-orbitaire)
    tint(0.78 * adult * g(ax - f.ex * 0.96, f.ew * 1.18) * g(y - (f.ey - f.eh * 2.05), f.eh * 0.78), 0.81, 0.76, 0.77);
    // Côtés du nez et dessous de la pointe du nez
    tint(0.82 * g(ax - 0.0135 * k, 0.0062 * k) * g(y - (f.ey - 0.018 * k), 0.020 * k), 0.79, 0.76, 0.76);
    tint(0.68 * g(ax, 0.012 * k) * g(y - (f.ny - 0.0075 * k), 0.0048 * k), 0.78, 0.74, 0.74);
    // Creux de la joue (sous la pommette, suit l'os zygomatique)
    const cheekY = f.ny - 0.016 * k + (ax - 0.048 * k) * 0.25;
    tint(0.82 * adult * g(ax - 0.049 * k, 0.016 * k) * g(y - cheekY, 0.015 * k), 0.80, 0.77, 0.77);
    // Ombre de l'oreille et arrière-mâchoire
    tint(0.85 * g(ax - 0.072 * k, 0.013 * k) * g(y - (f.ey - 0.020 * k), 0.026 * k), 0.76, 0.74, 0.75);
    // Sillon labio-mentonnier (sous la lèvre basse)
    tint(0.72 * g(ax, 0.015 * k) * g(y - (f.my - 0.0155 * k), 0.0052 * k), 0.77, 0.74, 0.74);
    // Ombre sous la mâchoire (fondue)
    tint(0.76 * g(ax, 0.052 * k) * g(y - (f.my - 0.044 * k), 0.014 * k), 0.78, 0.77, 0.78);

    // Chaleur subtile joues et arête du nez (plus douce sur enfant)
    tint((f.k >= 1 ? 0.45 : 0.72) * g(ax - 0.038 * k, 0.022 * k) * g(y - (f.ey - 0.026 * k), 0.017 * k), 1.07, 0.91, 0.88);

    // Barbe naissante homme : suit la mâchoire sculptée jusqu'aux pattes et la lèvre supérieure, fondu doux
    if (f.beard) {
      const jawY = f.my - 0.016 * k + (ax / (0.062 * k)) * (ax / (0.062 * k)) * 0.024 * k;
      const jawR = Math.hypot(ax / (0.062 * k), (y - jawY) / (0.032 * k));
      const jawMask = (1 - sstep(0.58, 1.04, jawR)) * sstep(f.ny + 0.002 * k, f.ny - 0.020 * k, y);
      const lipMask = g(ax, 0.025 * k) * g(y - (f.my + 0.011 * k), 0.0068 * k);
      const mouthClear = 1 - 0.90 * g(ax, f.mw * 0.94) * g(y - f.my, 0.0085 * k);
      const stubble = Math.min(1, jawMask + 0.65 * lipMask) * mouthClear * (0.80 + 0.40 * n);
      tint(0.46 * stubble, 0.80, 0.81, 0.84);
    }

    // Narines douces (sans tache noire dure)
    tint((f.k >= 1 ? 0.60 : 0.42) * (1 - sstep(0.0032 * k, 0.0068 * k, Math.hypot(ax - 0.0082 * k, (y - (f.ny - 0.0042 * k)) * 1.55))), 0.62, 0.54, 0.52);

    // Fondu exact vers 0.5 (128) sur les bords pour garantir 128 sur les 12 px extérieurs
    for (let q = 0; q < 3; q++) {
      const v = 0.5 + (c[q] - 0.5) * edgeW;
      D[o + q] = Math.max(24, Math.min(240, Math.round(v * 255)));
    }
    D[o + 3] = 255;
  }
  return { w: S, h: S, data: D };
}
export function faceGeo(f, box, un) {
  const [x0, y0] = un(0, box.top), [x1] = un(box.w, box.top), [x2, y2] = un(0, box.top - box.h), r = (v) => +v.toFixed(5);
  if (Math.abs(x2 - x0) > 0.002 || Math.abs(un(box.w, box.top)[1] - y0) > 0.002) throw new Error('tête penchée dans son repère : faceGeo suppose des axes droits');
  if (f.eye) { const s = (x1 - x0) / box.w, o = un(0, 0)[1], Y = (y) => (y - o) / s; return [...(f.cut ? [Y(f.cut), f.fade / s, f.iris, Y(f.eye[1])] : [box.w, box.h, 0, box.top]), f.eye[0] / s, Y(f.eye[1]), f.eye[3] / s, f.lipZ / s, Y(f.by), Y(f.my), f.mw / s, f.k / s, f.brow, f.lip, f.eye[2] / s, 2].map(r); } // corps sculpté : dans le repère du fichier, où le shader lit la profondeur (gfx_face.js)
  return [x1 - x0, y0 - y2, x0, y0, f.ex, f.ey, f.ew, f.eh, f.by, f.my, f.mw, f.k, f.brow, f.lip, f.lash ? 1 : 0, 1].map(r);
}
// Peint et écrit la texture d'un corps bâti (r : retour de buildBody) ; rend les repères du visage (faceGeo).
export function writeFace(kind, r, file, seen = null, skin = null) { // seen : repères lus sur un corps sculpté ; skin : tête anatomique, sa peau est peinte par sculpt/peau.mjs
  const f = { ...FACES[kind], ...seen };
  const P = r.out.Head.pos, mn = [1e9, 1e9], mx = [-1e9, -1e9]; for (let i = 0; i < P.length; i++) if (i % 3 < 2) { mn[i % 3] = Math.min(mn[i % 3], P[i]); mx[i % 3] = Math.max(mx[i % 3], P[i]); }
  const box = { w: mx[0] - mn[0], h: mx[1] - mn[1], top: mx[1] }, e = skin ? null : encodeTexture(paintFace(f, box, r.unHead), 90, true); if (skin) skin(file); else fs.writeFileSync(file, e.bytes); return faceGeo(f, box, r.unHead);
}
// Range les repères d'un visage dans www/src/face_data.js (les autres visages y restent).
export function saveGeo(file, kind, geo, id = null) { // id : table des traits d'une tête anatomique (sculpt/identite.mjs)
  const lock = file + '.lock'; fs.mkdirSync(file.replace(/[^/\\]+$/, ''), { recursive: true }); // --jobs : plusieurs processus écrivent le même fichier, chacun son tour
  for (let i = 0; ; i++) { try { fs.mkdirSync(lock); break; } catch (e) { if (i > 400) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); } }
  try { put(file, kind, geo, id); } finally { fs.rmdirSync(lock); }
}
function put(file, kind, geo, id) {
  const was = (n) => (fs.existsSync(file) ? JSON.parse((fs.readFileSync(file, 'utf8').match(new RegExp(n + ' = Object\\.freeze\\((\\{[^]*?\\})\\);')) || [0, '{}'])[1]) : {}), old = was('FACE_GEO'), ids = was('FACE_ID'); old[kind] = geo; if (id) ids[kind] = id;
  const rows = ['adult_m', 'sculpt_m', 'adult_f', 'sculpt_f', 'child', 'sculpt_c', 'child_f', 'sculpt_cf', 'infant'].filter((k) => old[k]).map((k) => `  "${k}": [${old[k].join(', ')}]`).join(',\n');
  fs.writeFileSync(file, `// www/src/face_data.js — Repères du visage de chaque corps dans le repère de sa texture (pur). ÉCRIT par scripts/make_humans.mjs
// (scripts/beings/human/face.mjs : faceGeo) : ne pas retoucher à la main. 16 nombres par corps = uFg[4] du shader (gfx_face.js) :
//   [sx, sy, ox, oy,  ex, ey, ew, eh,  by, my, mw, k,  sourcil, lèvre, cils, 1]   fiche (m) = (sx · (u − 0,5) + ox, oy − sy · v)
//   ex, ey : centre de l'œil ; ew, eh : ses demi-axes ; by : sourcil ; my, mw : bouche et sa demi-largeur ; k : taille du visage
//   sculpt_* (dernier nombre 2) : les quatre premiers = hauteur du cou où la peau peinte s'efface, sur combien, rayon de l'iris (part du globe),
//   hauteur de l'œil ; ew = rayon du globe, eh = avancée des lèvres, cils = profondeur de l'œil
export const FACE_GEO = Object.freeze({\n${rows}\n});
// Table des traits d'une tête anatomique (textures/humans/face_*_id.webp, scripts/beings/human/sculpt/identite.mjs) : rows = lignes d'un pavé,
// size = mètres (du modèle) que vaut un trait à fond, dans l'ordre des pavés ; old = de combien se tasse la tête d'un vieux ; lue par face_id.js et gfx_cloth_tex.js.
export const FACE_ID = Object.freeze({\n${['sculpt_m', 'sculpt_f', 'sculpt_c', 'sculpt_cf'].filter((k) => ids[k]).map((k) => `  "${k}": ${JSON.stringify(ids[k])}`).join(',\n')}\n});\n`);
}
