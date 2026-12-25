// www/src/gfx_slate.js — L'ardoise accrochée à un commerce sans personne (Three) : sous l'auvent de l'étal, côté client, ou sur la porte close de
// la maison. À la craie : qui, pourquoi, et l'heure où il revient (shop_words.js). Huit ardoises au plus, les plus proches, dans un seul maillage
// et une seule image : un appel de dessin en tout, aucun quand tout est ouvert. Vue d'en haut, l'auvent la cache : ui_slate.js redit l'heure au-dessus. Relu deux fois par seconde, repeint seulement si un mot a changé.
import * as THREE from '../vendor/three.module.min.js';
import { shopsOf } from './shop_hours.js';
import { shopWords } from './shop_words.js';
import { slateOf } from './shop_slate.js';
import { objById } from './movables.js';
import { stallAt } from './stall_site.js';
import { LEAF } from './door_leaf.js';
import { stepDoorFx } from './gfx_doors.js';
import { stepStallGfx } from './gfx_stall.js';
import { stepHeftGfx } from './gfx_heft.js';

// far : cases où on la voit ; n : ardoises au plus ; w, h : la planche (m) ; rod, lip : la barre de l'auvent (hauteur, avancée) ; side : décalée du milieu ; eye : hauteur sur une porte
export const BOARD = Object.freeze({ far: 22, every: 0.5, n: 8, w: 0.66, h: 0.5, rod: 2, lip: 0.8, side: 0.62, eye: 1.42 });
const W = 256, H = 194, FELL = '"IM Fell English SC", Georgia, serif', WOOD = 0x7a5836, CORD = 0xb59a6c, SLATE = '#262b2e', CHALK = '#ece8dc';
const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3();

// Le modèle, face vers +z, centré : planche, cadre, deux cordes jusqu'à la barre (up m au-dessus) ou jusqu'au clou. uv : la planche dans sa case de l'image, le reste sur du blanc.
function shape(up, nail) {
  const P = [], N = [], C = [], U = [], c = new THREE.Color(), g = [], w = BOARD.w / 2, h = BOARD.h / 2, f = 0.03;
  const box = (a, b, d, x, y, z, hex, rz = 0) => { const o = new THREE.BoxGeometry(a, b, d).toNonIndexed(); if (rz) o.rotateZ(rz); o.translate(x, y, z); g.push([o, hex]); };
  box(BOARD.w, BOARD.h, 0.018, 0, 0, 0, 0x2a2622); for (const y of [-h, h]) box(BOARD.w + f, f, 0.032, 0, y, 0.002, WOOD); for (const x of [-w, w]) box(f, BOARD.h + f, 0.034, x, 0, 0.002, WOOD);
  if (nail) { const l = Math.hypot(w * 0.7, up); for (const k of [-1, 1]) box(0.01, l, 0.01, k * w * 0.35, h + up / 2, 0, CORD, k * Math.atan2(w * 0.7, up)); box(0.03, 0.03, 0.04, 0, h + up, 0, 0x3a3a3c); } else for (const k of [-1, 1]) box(0.012, up, 0.012, k * w * 0.72, h + up / 2, 0, CORD);
  for (const [o, hex] of g) { const p = o.attributes.position, n = o.attributes.normal; c.setHex(hex); for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); U.push(-1, 0); } o.dispose(); }
  for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { P.push((x * 2 - 1) * (w - f / 2), (y * 2 - 1) * (h - f / 2), 0.0105); N.push(0, 0, 1); C.push(1, 1, 1); U.push(x, y); }
  return { P, N, C, U, n: P.length / 3 };
}
function open(ctx) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 1024);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const hang = shape(BOARD.rod - 1.52 - BOARD.h / 2, false), door = shape(0.16, true), cap = Math.max(hang.n, door.n) * BOARD.n, geo = new THREE.BufferGeometry();
  for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.06 })); mesh.name = 'ardoises'; mesh.userData.noGrip = 1; mesh.receiveShadow = true; mesh.visible = false; ctx.scene.add(mesh);
  return { c, g, tex, geo, mesh, hang, door, sig: '', t: 0, said: [], at: [], n: 0 };
}
function paint(G, k, w) { // la case k de l'image : le prénom, la raison, « de retour vers », l'heure en grand
  const g = G.g, x = (k & 1) * W, y = (k >> 1) * H, mid = x + W / 2;
  const line = (t, dy, px, a = 1) => { g.globalAlpha = a; g.font = `${px}px ${FELL}`; const l = g.measureText(t).width; if (l > W - 26) g.font = `${Math.floor((px * (W - 26)) / l)}px ${FELL}`; g.fillText(t, mid, y + dy); };
  g.globalAlpha = 1; g.fillStyle = SLATE; g.fillRect(x, y, W, H); g.fillStyle = CHALK; for (let i = 0; i < 5; i++) { g.globalAlpha = 0.035; g.fillRect(x + 10 + i * 41, y + 14 + ((i * 53) % 120), 70, 26 + ((i * 17) % 20)); } // craie mal effacée
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; line(w.who, 36, 32); line(w.does, 64, 24, 0.86); line(w.lead, 104, 27, 0.95); line(w.h, 170, 72); g.globalAlpha = 1;
}
// Où l'accrocher : sous l'auvent de l'étal (là où il est dessiné), ou sur le battant clos ; null : porte ouverte, maison coupée, lieu pas encore dessiné.
function spot(ctx, s, P) {
  if (P.sid !== undefined) {
    const A = stallAt(s, P.sid), ob = A && objById(s, P.sid), h = ob && stepHeftGfx.H.handle(ctx, ob); if (!h || h.gone) return null; const w = stepStallGfx.where(ctx, ob, h);
    return _w.compose(_p.set(w[0], w[1], w[2]), _q.setFromEuler(_e.set(w.tx || 0, A.rot, w.tz || 0, 'YXZ')), _s).multiply(_m.makeTranslation(BOARD.side, 1.52, BOARD.lip));
  }
  const e = ctx.lotInst && ctx.lotInst.get(P.rm.id); if (!e || e.cut || (ctx.doorFx && ctx.doorFx.has(P.rm.id))) return null; const q = stepDoorFx.leaf(e); if (!q) return null;
  return _w.copy(q.m).multiply(_m.makeTranslation(q.D.two ? q.D.hw / 2 : 0, BOARD.eye, LEAF.Z1 + 0.07));
}
function sync(ctx, s, p, G) {
  const L = []; for (const P of shopsOf(s).values()) { const d = Math.max(Math.abs(P.x - p.gridX), Math.abs(P.y - p.gridY)); if (d <= BOARD.far && slateOf(s, P)) L.push([d, P]); }
  L.sort((a, b) => a[0] - b[0]); const S = []; for (const [, P] of L) { if (S.length >= BOARD.n) break; if (P.rm && S.some((q) => q.P.rm === P.rm)) continue; const m = spot(ctx, s, P); if (m) S.push({ P, w: shopWords(s, P), m: m.clone() }); }
  S.sort((a, b) => (a.P.id < b.P.id ? -1 : 1)); const sig = S.map((q) => q.P.id + q.w.line + q.m.elements.map((v) => v.toFixed(3))).join('|'); if (sig === G.sig) return false; G.sig = sig; G.at = S.map(({ P, w, m }) => ({ P, w, x: m.elements[12], y: m.elements[13] + (P.rm ? 1.05 : 1.25), z: m.elements[14] })); G.n = S.length; G.mesh.visible = S.length > 0; if (!S.length) return true;
  const A = G.geo.attributes; let v = 0, ink = 0;
  S.forEach(({ P, w, m }, k) => {
    if (G.said[k] !== w.line) { G.said[k] = w.line; paint(G, k, w); ink++; } const T = P.rm ? G.door : G.hang, x = (k & 1) * W, y = (k >> 1) * H;
    for (let i = 0; i < T.n; i++, v++) {
      _v.fromArray(T.P, i * 3).applyMatrix4(m); A.position.setXYZ(v, _v.x, _v.y, _v.z); _v.fromArray(T.N, i * 3).transformDirection(m); A.normal.setXYZ(v, _v.x, _v.y, _v.z); A.color.setXYZ(v, T.C[i * 3], T.C[i * 3 + 1], T.C[i * 3 + 2]);
      const u = T.U[i * 2], b = T.U[i * 2 + 1]; if (u < 0) A.uv.setXY(v, 0.5, 0.1); else A.uv.setXY(v, (x + 1 + u * (W - 2)) / 512, 1 - (y + H - 1 - b * (H - 2)) / 1024);
    }
  });
  for (const k in A) A[k].needsUpdate = true; G.geo.setDrawRange(0, v); G.geo.computeBoundingSphere(); if (ink) G.tex.needsUpdate = true; return true;
}
// Par image (render3d.renderFrame.world), après les étals.
export function stepSlateGfx(ctx, s, p, dt) {
  const G = ctx.slate || (ctx.slate = open(ctx)), tw = stepHeftGfx.H.st(ctx).tw.length; if ((G.t -= dt) > 0 && !tw) return false; G.t = tw ? 0 : BOARD.every; return sync(ctx, s, p, G);
}
stepSlateGfx.stats = (ctx) => (ctx.slate ? { n: ctx.slate.n, said: ctx.slate.said.slice(0, ctx.slate.n) } : { n: 0, said: [] });
