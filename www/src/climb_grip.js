// www/src/climb_grip.js — Les prises sur le vrai modèle 3D (rendu seul). Quand un corps riggé proche s'attaque à une paroi, on relève une
// fois les triangles pleins du décor autour d'elle (murs, tours, palissades, troncs, rochers, toits, caisses ; sans les êtres, le sol,
// l'eau, l'herbe ni les cartes de feuilles) dans un petit maillage du monde, hors de la scène. Des rayons y trouvent la vraie surface :
// le corps se tient à un empan de la pierre et fait face à sa normale ; chaque prise de climb_holds.js (fixée dans le monde, selon la
// matière) est posée sur la face qu'elle touche, un peu enfoncée ; la main qui dépasse le faîte se pose SUR l'arête. Les mains et les
// pieds y vont par climb_ik.js (u.grip). Le bruit de la prise saisie dépend de la matière : écorce, bois, pierre, tuile.
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { groundSmooth } from './loco.js';
import { hash2D } from './state.js';
import { holdOf, limbsAt, stepLimbs, sideLimbs, LIMB } from './climb_holds.js';
import { playAt } from './audio.js';

const CM = MATH_CAPS.CELL_M;
// gap : du corps (racine) à la surface (m) ; tris : triangles relevés au plus ; probe : s entre deux rayons « surface » ; wrist / ankle :
// le poignet devant la prise, la cheville au-dessus de la pointe du pied (m) ; fade : vitesse de prise et de relâche des membres ;
// over : hauteurs au-dessus de la hanche où l'on cherche une corniche (buste, dessus de la tête) ; out : recul du corps au plus (m).
export const GRIP = Object.freeze({ gap: 0.34, tris: 6000, probe: 0.15, wrist: 0.07, ankle: 0.1, fade: 5, hip: 0.95, over: [0.45, 0.95], out: 0.6 });
const SND = { bark: ['syn_rustle', 0.2], wood: ['syn_surf_wood', 0.28], stone: ['syn_surf_hard', 0.28], tile: ['syn_mat_stone', 0.24] };
const MAT = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), RC = new THREE.Raycaster(), UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _s = new THREE.Sphere(), _t = new THREE.Box3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _o = new THREE.Vector3(), H = { p: new THREE.Vector3(), n: new THREE.Vector3() };
const solid = (m) => { m = Array.isArray(m) ? m[0] : m; return !!m && (!m.transparent || (m.userData.roof === 1 && m.opacity > 0.98)) && !(m.alphaTest > 0); }; // un toit (asset_manifest.setRoof) reste une matière pleine tant qu'on ne l'efface pas
const sm = (x) => x * x * (3 - 2 * x);

// Les triangles de g (placés par M) qui touchent la boîte, à partir du i0-ième sommet d'indice, max triangles au plus : fn(a, b, c),
// vecteurs prêtés. Rend où reprendre, -1 quand tout est lu, -2 si fn a rendu faux (on arrête tout).
export function trisOf(g, M, box, fn, i0 = 0, max = 1e9) {
  const pos = g.attributes.position; if (!pos) return -1; // libérée entre deux images (gfx_send.lotGeo.free) : plus rien à lire, on passe à la suivante
  const idx = g.index, n = idx ? idx.count : pos.count, e = Math.min(n - 2, i0 + max * 3);
  for (let i = i0; i < e; i += 3) {
    _a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(M); _b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(M); _c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(M);
    if (_t.makeEmpty().expandByPoint(_a).expandByPoint(_b).expandByPoint(_c).intersectsBox(box) && fn(_a, _b, _c) === false) return -2;
  }
  return e >= n - 2 ? -1 : e;
}

// Chaque pièce pleine du décor qui touche la boîte (monde) : fn(géométrie, matrice monde prêtée) ; fn rend faux pour arrêter. Sans les
// êtres, le sol, l'eau, les ombres de contact, ce qui porte userData.noGrip, les matières translucides ou découpées (feuilles), les peaux.
// fresh faux : les matrices de la dernière image suffisent (le décor ne bouge pas ; decor_field.js relève souvent). ok(matière) : ce qui compte.
export function eachSolid(ctx, box, fn, fresh = true, ok = solid) {
  const ents = new Set(ctx.entityMeshes ? ctx.entityMeshes.values() : []); let go = true;
  const walk = (o) => {
    if (!go || !o.visible || ents.has(o) || o === ctx.terrain || o === ctx.water || o === ctx.contact || o.userData.noGrip) return;
    if (o.isMesh && !o.isSkinnedMesh && o.geometry && o.geometry.attributes.position && ok(o.material)) {
      const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      if (o.isInstancedMesh) {
        const e = o.instanceMatrix.array, w = o.matrixWorld.elements, flat = w[0] === 1 && w[5] === 1 && w[10] === 1 && w[12] === 0 && w[13] === 0 && w[14] === 0, rr = (g.boundingSphere.center.length() + g.boundingSphere.radius) * 1.6;
        for (let k = 0; go && k < o.count; k++) {
          if (flat) { // tri rapide par la place de l'instance, avant tout produit de matrices
            const q = k * 16, x = e[q + 12], y = e[q + 13], z = e[q + 14], dx = Math.max(box.min.x - x, 0, x - box.max.x), dy = Math.max(box.min.y - y, 0, y - box.max.y), dz = Math.max(box.min.z - z, 0, z - box.max.z);
            if (dx * dx + dy * dy + dz * dz > rr * rr * (e[q] * e[q] + e[q + 1] * e[q + 1] + e[q + 2] * e[q + 2])) continue;
          }
          o.getMatrixAt(k, _m); _m.premultiply(o.matrixWorld); if (box.intersectsSphere(_s.copy(g.boundingSphere).applyMatrix4(_m))) go = fn(g, _m) !== false;
        }
      } else if (box.intersectsSphere(_s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld))) go = fn(g, o.matrixWorld) !== false;
    }
    for (const ch of o.children) walk(ch);
  };
  if (ctx.scene) { if (fresh) ctx.scene.updateMatrixWorld(); walk(ctx.scene); }
}

// Les triangles pleins du décor dans la boîte (monde) : un maillage à part pour les rayons (userData.n = nombre de triangles).
export function gripMesh(ctx, box, cap = GRIP.tris) {
  const out = [], add = (a, b, c) => { out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); return out.length < cap * 9; };
  eachSolid(ctx, box, (g, M) => trisOf(g, M, box, add) !== -2);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); if (out.length) geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, MAT); mesh.userData.n = out.length / 9; return mesh;
}

// Premier point du maillage sur le rayon (o, dir) : H.p, H.n (normale tournée vers celui qui regarde), ou null.
export function castGrip(mesh, o, dir, far) {
  if (!mesh.userData.n) return null;
  RC.set(o, dir); RC.near = 0; RC.far = far; const h = RC.intersectObject(mesh, false)[0]; if (!h || !h.face) return null;
  H.p.copy(h.point); H.n.copy(h.face.normal); if (H.n.dot(dir) > 0) H.n.negate(); return H;
}

function site(ctx, m, c, u) { // la paroi : pied (F, au sol), sens (d), droite du grimpeur (r), maillage, graine des prises
  const d = new THREE.Vector3(c.x - c.x0, 0, c.y - c.y0); if (d.lengthSq() < 1e-6) return null; d.normalize();
  const F = new THREE.Vector3(c.x0 * CM, 0, c.y0 * CM); F.y = u.gh ? groundSmooth(u.gh, F.x, F.z) : m.position.y - ((u.mv && u.mv.lift) || 0);
  const ex = Math.abs(d.z) > 0.5 ? 2.1 : 1.3, ez = Math.abs(d.x) > 0.5 ? 2.1 : 1.3; // le long de la face, de quoi traverser jusqu'au bord de la case
  const box = new THREE.Box3(new THREE.Vector3(Math.min(F.x, c.x * CM) - ex, F.y - 0.3, Math.min(F.z, c.y * CM) - ez), new THREE.Vector3(Math.max(F.x, c.x * CM) + ex, F.y + c.top + 1.2, Math.max(F.z, c.y * CM) + ez));
  const r = new THREE.Vector3().crossVectors(d, UP), mesh = gripMesh(ctx, box); if (c.ax) F.addScaledVector(r, c.ax); // un tronc de côté : on lui fait face
  const X = c.x * CM + (c.px || 0), Z = c.y * CM + (c.pz || 0), y0 = F.y + (c.stand || c.top) + 0.7, q = c.hold && !c.cliff ? castGrip(mesh, _o.set(X, y0, Z), _c.set(0, -1, 0), 1.6) : null; // sous ses pieds, en haut
  return { stand: q ? q.p.y - (u.gh ? groundSmooth(u.gh, X, Z) : F.y) : null, key: c.x0 + ',' + c.y0 + ',' + c.x + ',' + c.y + ',' + c.k, F, d, r, n: d.clone().negate(), sw: -1, w0: c.al > 0 ? c.al + GRIP.gap : CM * 0.5, far: c.al > 0 ? c.al + 1.2 : CM * 1.8, mesh, seed: hash2D(c.x, c.y, 0x6c1b) >>> 0, top: c.top };
}

function probe(S, y) { // la surface devant le grimpeur à la hauteur y : distance (le long de d) et normale horizontale
  _o.copy(S.F); _o.y += y; const h = castGrip(S.mesh, _o, S.d, S.far); if (!h) return false;
  _a.set(h.n.x, 0, h.n.z); if (_a.lengthSq() < 0.1 || -_a.normalize().dot(S.d) < 0.35) return false; // dessus d'un toit, flanc trop oblique : on garde l'ancienne
  const sw = _b.copy(h.p).sub(S.F).dot(S.d); S.sw = S.sw < 0 ? sw : S.sw + (sw - S.sw) * 0.5; S.n.lerp(_a, S.sw === sw ? 1 : 0.5).normalize();
  let bw = sw; for (const up of GRIP.over) { _o.copy(S.F); _o.y += y + up; const q = castGrip(S.mesh, _o, S.d, CM * 1.8); if (q) bw = Math.min(bw, _b.copy(q.p).sub(S.F).dot(S.d)); } // corniche, avant-toit devant le buste ou au-dessus de la tête : le corps s'en écarte avant d'y entrer
  bw = Math.max(bw, sw - GRIP.out); S.bw = S.bw === undefined ? bw : S.bw + (bw - S.bw) * 0.5; return true;
}

// La prise (x, y du repère de la paroi) posée sur le modèle : poignet ou cheville (monde) dans out.
function snap(S, k, x, y, foot, top, out) {
  const ins = holdOf(k)[2], wall = S.sw > 0 ? S.sw : S.w0;
  if (!foot && y >= top - 0.05) { // l'arête du faîte : la main se pose dessus
    _o.copy(S.F).addScaledVector(S.d, wall + 0.12).addScaledVector(S.r, x); _o.y += top + 0.6;
    const h = castGrip(S.mesh, _o, _c.set(0, -1, 0), 1.2); if (h) return out.copy(h.p).addScaledVector(UP, 0.05).addScaledVector(S.d, -0.03);
  }
  for (const f of [1, 0.4]) {
    _o.copy(S.F).addScaledVector(S.d, wall - 0.55).addScaledVector(S.r, x * f); _o.y += y;
    const h = castGrip(S.mesh, _o, S.d, 1.3);
    if (h) return out.copy(h.p).addScaledVector(h.n, (foot ? GRIP.ankle : GRIP.wrist) - ins).addScaledVector(UP, foot ? 0.07 : -0.05);
  }
  return out.copy(S.F).addScaledVector(S.d, wall).addScaledVector(S.n, foot ? GRIP.ankle : GRIP.wrist).addScaledVector(S.r, x).addScaledVector(UP, y); // rien touché : la paroi supposée
}

function phase(c) { // poids voulu des mains et des pieds : en pleine paroi 1, au faîte les mains seules, perché, en vol ou en plein jeté 0
  if (c.ph === 'fly' || c.dn || c.wait > 0 || c.dyn > 0) return [0, 0];
  if (c.slip > 0) return [1, c.slip > 7 ? 0 : 1]; // rattrapé d'une main : les pieds pédalent, puis retrouvent la paroi
  if (c.ph === 'top') return c.hold ? [0, 0] : [1, 0];
  const near = c.hold && c.ph === 'up' ? Math.max(0, Math.min(1, (c.h - (c.top - 1)) / 1)) : 0;
  return [1 - Math.max(0, near - 0.7) / 0.3, 1 - near];
}

// Une image pour un grimpeur riggé proche (climb_fx.hold) : site, prises, membres ; u.grip pour climb_ik.js. Rend l'état g (g.face :
// distance du corps le long de d, g.yaw : face à la paroi réelle) ou null.
export function stepGrip(app, m, c, f, dt, hero) {
  const u = m.userData; let g = f.g;
  const key = c.x0 + ',' + c.y0 + ',' + c.x + ',' + c.y + ',' + c.k;
  if (!g || g.S.key !== key) {
    const S = site(app.ctx, m, c, u); if (!S) return null;
    const lx = g && g.L && S.d.dot(g.S.d) > 0.99 ? _a.copy(S.F).sub(g.S.F).dot(S.r) : 0; // traversée : la case voisine, mêmes membres sur les mêmes prises
    if (Math.abs(Math.abs(lx) - CM) < 0.3) { for (const a of g.L.m) { a.x -= lx; a.fx -= lx; a.tx -= lx; } g.L.hx = (g.L.hx || 0) - lx; g.L.seed = S.seed; S.sw = g.S.sw; S.bw = g.S.bw; S.n.copy(g.S.n); g.S = S; }
    else g = f.g = { S, L: null, P: [0, 1, 2, 3].map(() => new THREE.Vector3()), A: [0, 1, 2, 3].map(() => new THREE.Vector3()), B: [0, 1, 2, 3].map(() => new THREE.Vector3()), w: g ? g.w : [0, 0], t: 0, face: 0, yaw: null };
    probe(S, Math.min((c.ph === 'top' ? c.top : c.h) + GRIP.hip, c.top - 0.1));
  }
  const S = g.S, hip = (u.grip && u.grip.hh) || GRIP.hip, hy = m.position.y - S.F.y + hip, up = c.ph !== 'down';
  g.t -= dt; if (g.t <= 0) { g.t = GRIP.probe; probe(S, Math.min(hy, c.top - 0.1)); }
  if (c.dyn > 0) g.dy = 1; else if (g.dy) { g.dy = 0; g.L = null; } // après le jeté : les mains reprennent les prises de la nouvelle hauteur
  const hx = c.sx || 0;
  if (!g.L) { g.L = limbsAt(c.k, S.seed, hy); g.L.hx = hx; for (let j = 0; j < 4; j++) { const a = g.L.m[j]; a.x += hx; a.fx = a.tx = a.x; snap(S, c.k, a.x, a.y, j > 1, c.top, g.B[j]); g.A[j].copy(g.B[j]); g.P[j].copy(g.B[j]); } }
  const want = phase(c), k = Math.min(1, dt * GRIP.fade); if (f.gi > 0) want[0] = want[1] = 0; g.w[0] += (want[0] - g.w[0]) * k; g.w[1] += (want[1] - g.w[1]) * k; // prise de paroi : la main ne va à la prise qu'à l'impact du geste (climb_fx.js)
  const r = u.cbR ?? 1, prep = LIMB.prep * (r < 0.5 ? 1.6 : 1) * (r < 0.15 ? 2 : 1); // fatigué : plus long à porter son poids avant de lâcher
  g.L.hx = hx; const got = c.ph === 'top' || c.ph === 'fly' || c.dyn > 0 ? 0 : c.tr ? sideLimbs(g.L, hx, hy, dt, c.tr, prep) : stepLimbs(g.L, hy, c.top, dt, up, prep);
  if (c.ph === 'top' && !c.hold && !g.hang) { g.hang = 1; for (let j = 0; j < 2; j++) { const a = g.L.m[j]; a.fx = a.x; a.fy = a.y; a.tx = (j ? 1 : -1) * 0.22; a.ty = c.top; a.t = 0; a.go = 1; a.d = 0.3; g.A[j].copy(g.P[j]); snap(S, c.k, a.tx, a.ty, false, c.top, g.B[j]); } } // pendu au faîte : les deux mains sur l'arête
  if (c.ph !== 'top') g.hang = 0; else if (g.hang) stepLimbs(g.L, c.top - 0.95, c.top, dt, true); // pendu : les mains finissent leur geste, aucune ne repart
  for (let j = 0; j < 4; j++) {
    const a = g.L.m[j];
    if (a.go) { a.go = 0; g.A[j].copy(g.P[j]); snap(S, c.k, a.tx, a.ty, j > 1, c.top, g.B[j]); }
    const e = a.t >= 1 ? 1 : sm(Math.max(0, a.t)); g.P[j].lerpVectors(g.A[j], g.B[j], e).addScaledVector(S.n, a.z);
  }
  if (got && hero) { const s = SND[holdOf(c.k)[3]] || SND.stone; for (let j = 0; j < 4; j++) if (got & (1 << j)) playAt(s[0], g.P[j].x, g.P[j].y, g.P[j].z, s[1] * (j > 1 ? 0.7 : 1), 0.9 + j * 0.07); }
  g.face = S.sw > 0 ? Math.min(S.sw, S.bw ?? S.sw) - GRIP.gap : 0; g.yaw = S.sw > 0 ? Math.atan2(-S.n.x, -S.n.z) : null;
  const G = u.grip || (u.grip = { P: g.P, w: [0, 0], n: S.n, hh: 0, wl: [1, 1, 1, 1], hw: [1, 1], L: null }); G.P = g.P; G.w[0] = g.w[0]; G.w[1] = g.w[1]; G.n = S.n; G.L = g.L; // G.L : qui tient, qui cherche (climb_cog.js)
  const hw = G.hw || (G.hw = [1, 1]), off = c.slip > 0 ? c.sh ^ 1 : -1; // rattrapé d'une main : l'autre fouette l'air, puis revient (climb_cog.js lit hw)
  for (let j = 0; j < 2; j++) hw[j] += ((j === off && c.slip > 4 ? 0 : 1) - hw[j]) * Math.min(1, dt * (j === off ? 12 : 4));
  return g;
}

// Le grimpeur redescendu ou trop loin : les membres se relâchent en douceur (climb_ik.js lit u.grip.w jusqu'à 0).
export function dropGrip(m, f, dt) {
  const G = m.userData.grip; if (!G) return true;
  const k = Math.min(1, dt * GRIP.fade); G.w[0] -= G.w[0] * k; G.w[1] -= G.w[1] * k;
  if (G.w[0] + G.w[1] > 0.02) return false;
  m.userData.grip = null; if (f) f.g = null; return true;
}
