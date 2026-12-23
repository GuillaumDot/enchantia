// www/src/gfx_cartwear.js — L'état d'une charrette se lit sur elle (côté rendu). Le modèle est fait de pièces distinctes, repérées par
// cart_rig.js : on les retire, on les coupe, on en cloue de neuves. Roues fatiguées : elles ont du jeu et flageolent. Roue cassée : la jante
// et un rayon manquent du côté qui a cédé (c.ws), elle ne tourne plus, la caisse porte dessus et la traîne. Roue de fortune : un disque de
// planches claires, pas tout à fait rond. Caisse branlante : une lisse rompue, le hayon qui pend ; à bout : plus de hayon, une planche du
// plancher en moins, la caisse tenue par des cordes. Rapiécée (c.pt) : des planches neuves clouées en travers. Pendant l'ouvrage sur une
// roue, la caisse est calée sur un billot, la roue démontée à plat à côté. Une seule empreinte (wearKey) : rien n'est refait tant qu'elle
// ne change pas ; les géométries coupées sont partagées par toutes les charrettes. Essieu rompu : l'autre modèle (cart_rig.cartKey).
import * as THREE from '../vendor/three.module.min.js';
import { BOX, CYL, KC, METAL, put, bakeKit, kitMesh } from './gfx_carry_kit.js';
import { BODY } from './cart_body.js';
import { careOf } from './cart_hands.js';

export const LOOK = Object.freeze({ play: 50, gap: Math.PI / 3, lean: 0.184, drop: 0.125, off: 0.52, back: 1 }); // usure où la roue flageole ; demi-secteur de jante perdu ; ce que la caisse penche et descend dessus ; où la roue démontée est posée
const WD = 0x5f4a30, DK = 0x3a2c1d, NEW = 0xa98a5c, CUT = new Map(), _t = new THREE.Matrix4(), H = Math.PI / 2;
const boards = (c) => (c.id & 1) * 2 - 1; // le flanc qui a souffert

// L'ouvrage en cours sur c : 'mend' (roue de fortune), 'grease', 'nail', 'wheel', 'axle', 'wreck', ou ''.
export function workOf(s, c) { const W = s && careOf(s); return c.fix > 0 ? 'mend' : c.jb ? c.jb[0] : W && W.id === c.id && W.on ? W.k : ''; }
// L'empreinte de ce qui se voit : '' pour une charrette saine.
export function wearKey(c, job = '') {
  const w = c.wh === 2 ? 'b' : c.wh === 1 ? 'f' : (c.wr || 0) >= LOOK.play ? 'u' : '', up = job === 'mend' || job === 'wheel' ? 'L' : '', bd = c.bd || 0, b = bd >= BODY.frail ? 2 : bd >= BODY.tired ? 1 : 0;
  return w || up || b || c.pt ? `${w}${up}|${b}${c.pt ? 'p' : ''}|${c.ws || 1}|${b || c.pt ? boards(c) : 0}` : '';
}

// --- couper les pièces : keep(pièce, angle autour du moyeu) dit quels triangles restent ---
function cut(q, id, keep) {
  const key = q.geo.uuid + id; let g = CUT.get(key); if (g) return g;
  const ix = q.geo.index ? q.geo.index.array : null, n = ix ? ix.length : q.geo.attributes.position.count, p = q.geo.attributes.position, out = [], v = new THREE.Vector3(), m = new THREE.Vector3();
  for (let t = 0; t < n; t += 3) {
    const T = [0, 1, 2].map((k) => (ix ? ix[t + k] : t + k)); m.set(0, 0, 0); for (const k of T) m.add(v.fromBufferAttribute(p, k).applyMatrix4(q.rel)); m.divideScalar(3);
    if (keep(q.P.list[q.P.vid[T[0]]], m, q.tag[q.P.vid[T[0]]] | 0)) out.push(...T);
  }
  g = new THREE.BufferGeometry(); for (const k in q.geo.attributes) g.setAttribute(k, q.geo.attributes[k]); g.setIndex(out); g.boundingSphere = q.geo.boundingSphere; g.boundingBox = q.geo.boundingBox; CUT.set(key, g); return g;
}
const rail = (c) => c.s[2] > 1.5 && c.s[0] < 0.09 && c.s[1] < 0.2 && Math.abs(c.c[0]) > 0.45, gate = (c) => c.s[0] > 0.9 && c.s[2] < 0.08 && c.c[2] < -0.85, floor = (c, sg) => c.s[2] > 1.5 && c.s[0] > 0.15 && c.s[1] < 0.07 && c.c[0] * sg > 0.1 && c.c[0] * sg < 0.32;
const gone = (c, b, sg) => (rail(c) && c.c[0] * sg > 0 && (c.c[1] > 0.9 || b > 1)) || gate(c) || (b > 1 && floor(c, sg)); // lisses, hayon, planche du plancher

// --- ce qui s'ajoute à la caisse, dans son repère ---
function extra(key, b, pt, up, ws, sg, C) {
  const L = [];
  if (b) { // la lisse rompue pend de son montant, le hayon ne tient plus que d'un coin
    put(L, BOX(), WD, sg * 0.535, 0.93, 0.36, 0.036, 0.13, 0.78, 0.13, 0, 0); if (b < 2) put(L, BOX(), WD, 0.02, 0.68, -1, 1, 0.15, 0.035, 0, 0, sg * 0.34);
    else put(L, BOX(), WD, sg * 0.535, 0.78, -0.66, 0.036, 0.13, 0.6, 0.3, 0, 0);
  }
  if (b > 1) for (const z of [-0.72, 0.1]) { // des cordes passées sous le plancher et par-dessus les montants
    for (const s of [-1, 1]) put(L, BOX(), KC.rope, s * 0.605, 0.86, z, 0.032, 0.5, 0.034); put(L, BOX(), KC.rope, 0, 1.105, z, 1.21, 0.032, 0.034, 0, 0.05, 0); put(L, BOX(), KC.rope, 0, 0.6, z, 1.21, 0.03, 0.034);
  }
  if (pt) { // planches neuves clouées en travers des lisses, une éclisse au plancher
    for (const [s, z, a] of [[sg, -0.52, 0.16], [sg, 0.3, -0.2], [-sg, -0.36, -0.12]]) { put(L, BOX(), NEW, s * 0.577, 0.9, z, 0.026, 0.13, 0.62, a, 0, 0); for (const k of [-0.24, 0.24]) put(L, BOX(), METAL.iron, s * 0.593, 0.9 - Math.sin(a) * k, z + k, 0.012, 0.026, 0.026, 0, 0, 0, 1); }
    put(L, BOX(), NEW, -sg * 0.2, 0.752, -0.42, 0.5, 0.022, 0.15, 0, 0.2, 0);
  }
  if (up) { const h = C.axle.position.y - C.yc - 0.06; put(L, CYL(9), KC.wood, ws * 0.4, C.yc + h / 2, C.az, 0.11, h, 0.11); put(L, CYL(9), NEW, ws * 0.4, C.yc + h + 0.005, C.az, 0.108, 0.012, 0.108); put(L, BOX(), DK, -ws * C.tx, C.yc + 0.07, C.az + 0.42, 0.16, 0.14, 0.16, 0.5, 0, 0); } // billot sous l'essieu, cale à l'autre roue
  return L.length ? kitMesh(bakeKit('cartwear' + key, L), 'CartWear') : null;
}
function fortune() { // le disque de planches que taille le roulier, moyeu et traverses
  const L = [], r = 0.485; put(L, CYL(14), 0x8d6f45, 0, 0, 0, r, 0.07, r * 0.955, 0, 0, H); for (const z of [-0.16, 0.17]) put(L, BOX(), DK, 0, 0, z, 0.074, 0.9, 0.014);
  for (const y of [-0.21, 0.21]) for (const s of [-1, 1]) put(L, BOX(), NEW, s * 0.048, y, 0, 0.03, 0.1, 0.76); put(L, CYL(8), DK, 0, 0, 0, 0.085, 0.2, 0.085, 0, 0, H); return kitMesh(bakeKit('cartwheel_fortune', L), 'CartWheel');
}
function stubs() { // ce qui reste du rayon rompu
  const L = []; put(L, BOX(), WD, 0, 0.25, -0.05, 0.04, 0.44, 0.052, -0.2, 0, 0); put(L, BOX(), NEW, 0, -0.15, 0.03, 0.036, 0.14, 0.046, -0.2, 0, 0.12); return kitMesh(bakeKit('cartwheel_stubs', L), 'CartWheel');
}

const mesh = (q, g, M) => { const w = new THREE.Mesh(g, q.m.material); w.name = 'CartWheel'; w.castShadow = q.m.castShadow; w.receiveShadow = q.m.receiveShadow; w.layers.mask = q.m.layers.mask; w.matrixAutoUpdate = false; w.matrix.copy(M).multiply(q.rel); return w; };
function hub(o, C, sg) { const p = new THREE.Object3D(), q = new THREE.Object3D(); p.name = 'CartHub'; p.add(q); o.add(p); return { p, q, sg, kind: '' }; }
function fit(C, h, kind) { // monte sur le moyeu h la roue saine ('ok'), cassée ('b') ou de fortune ('f')
  if (h.kind === kind) return; h.kind = kind; h.q.clear(); if (kind === 'f') { h.q.add(fortune()); return; }
  const y = C.axle.position.y, M = _t.makeTranslation(-h.sg * C.tx, -y, -C.az);
  for (const q of C.prims) if (q.tag.includes(1)) h.q.add(mesh(q, cut(q, `w${h.sg}${kind}`, (c, m, tag) => {
    if (tag !== 1 || c.c[0] * h.sg < 0) return false; if (kind !== 'b') return true;
    if (c.s[1] > C.r * 1.7 && c.s[2] > C.r * 1.7) return Math.abs(Math.atan2(m.z - C.az, y - m.y)) > LOOK.gap; // la jante et son bandage : ouverts vers le bas
    return !(c.s[1] > C.r * 1.4 && c.s[2] < C.r * 0.6); // le rayon qui portait la charge
  }), M));
  if (kind === 'b') h.q.add(stubs());
}

// Une image : la charrette o (repères C de cart_rig.rig) prend l'air de ce qu'elle a subi. Retourne vrai si elle est calée pour l'ouvrage.
export function dressCart(o, C, c, job) {
  if (!C.prims || !C.axle) return false;
  const key = wearKey(c, job), up = /^.?L/.test(key), ws = c.ws || 1;
  if (C.look !== key) {
    const [w, b, , sg] = key ? key.split('|') : ['', '', '', '0'], lv = parseInt(b, 10) || 0, pt = /p/.test(b), kind = w[0] === 'L' ? '' : w[0] || '', split = !!w; C.look = key;
    for (const q of C.prims) { if (q.W) q.W.visible = !split; q.m.geometry = lv ? cut(q, `b${lv}${sg}`, (p, m, tag) => tag === 0 && !gone(p, lv, +sg)) : q.body; }
    if (split && !C.hubs) C.hubs = [hub(o, C, -1), hub(o, C, 1)];
    if (C.hubs) for (const h of C.hubs) { h.p.visible = split; if (split) fit(C, h, h.sg === ws && (kind === 'b' || kind === 'f') ? kind : 'ok'); }
    if (C.extra) o.remove(C.extra); C.extra = extra(key, lv, pt, up, ws, +sg || 1, C); if (C.extra) { C.extra.layers.mask = C.prims[0].m.layers.mask; o.add(C.extra); }
  }
  if (C.hubs && C.hubs[0].p.visible) for (const h of C.hubs) {
    const off = up && h.sg === ws, play = c.wh ? 0 : Math.min(1, ((c.wr || 0) - LOOK.play + 10) / 60);
    h.p.position.set(h.sg * (C.tx + (off ? LOOK.off : 0)), off ? C.yc + 0.06 : C.axle.position.y, C.az - (off ? LOOK.back : 0));
    h.p.rotation.z = off ? H : h.kind === 'b' ? -h.sg * 0.06 : h.sg * play * (0.05 + Math.sin(C.ang + h.sg) * 0.05); h.q.rotation.x = h.kind === 'b' || off ? 0 : C.ang;
  }
  return up;
}
