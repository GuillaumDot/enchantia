// www/src/gfx_works.js — Les ouvrages à l'écran (Three) : chantier qui monte pièce par pièce, maison abîmée, maison neuve. Le modèle du bourg s'efface
// (ctx.lotInst : parts[].off, comme la porte ouverte de gfx_doors.js) ; à sa place, trois dessins : la peau des murs et celle du toit, faites des seules
// pièces présentes (frame_skin.js), et le corps, pierres, poteaux, fermes, échafaudage et tas (frame_geo.js). Une maison neuve achevée redevient deux
// instances ordinaires, inscrites comme celles du bourg : sa porte tourne, elle s'ouvre en coupe, on y grimpe.
//   syncWorks(ctx, s, p)   deux fois par seconde (gfx_build.stepBuild)        syncWorks.at(ctx, id) -> { M, L, … } l'ouvrage affiché (gfx_works_fx.js)
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './relief.js';
import { footOf } from './gfx_found.js';
import { scaleOf } from './room_fit.js';
import { SETTLEMENTS } from './settlement.js';
import { frameOf, nextPieces } from './frame.js';
import { skinOf, wearSkin } from './frame_skin.js';
import { carcass, heaps } from './frame_geo.js';
import { worksOf, liveOf, DIR4 } from './works.js';
import { spotsOf, isOpenWork } from './work_crew.js';
import { stepDoorFx } from './gfx_doors.js';

const FAR = 60, FINE = 30, SKIN = new Map(), ROOT = new Map(), ID = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), _m = new THREE.Matrix4(), _c = new THREE.Color();
const flat = (at, n) => { const o = new Float32Array(at.count * n), f = ['getX', 'getY', 'getZ', 'getW'], k0 = at.itemSize; for (let i = 0; i < at.count; i++) for (let k = 0; k < n; k++) o[i * n + k] = k < k0 ? at[f[k]](i) : 1; return o; };
const roofy = (o) => { for (let q = o; q; q = q.parent) if (/roof/i.test(q.name || '')) return true; return false; };

function model(ctx, k) { // { root, list (mailles), wall, roof (matières) } une fois chargé ; null en attendant
  if (ROOT.has(k)) return ROOT.get(k); ROOT.set(k, null);
  Promise.resolve(ctx.townLoad(k)).then((root) => { if (!root) return; root.updateMatrixWorld(true); const list = []; root.traverse((o) => { if (o.isMesh && o.name !== 'ombre' && o.geometry.index) list.push(o); }); if (list.length) ROOT.set(k, { root, list, wall: (list.find((o) => !roofy(o)) || list[0]).material, roof: (list.find(roofy) || list[0]).material }); }, () => null);
  return null;
}
function skins(F, D) { // la peau du modèle, tranchée une fois par plan
  const had = SKIN.get(F); if (had) return had;
  const S = skinOf(F, D.list.map((o) => { const A = o.geometry.attributes; return { pos: flat(A.position, 3), nrm: flat(A.normal, 3), col: A.color ? flat(A.color, 4) : null, surf: A._surf ? flat(A._surf, 4) : null, idx: o.geometry.index.array, roof: roofy(o), m: o.matrixWorld.elements }; }), scaleOf(F.k, F.w, F.dp));
  SKIN.set(F, S); return S;
}
function geo(o, F, like) { // tableaux -> géométrie aux mêmes attributs que le modèle (même programme de rendu)
  const g = new THREE.BufferGeometry(), n = o.pos.length / 3; g.setAttribute('position', new THREE.BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(o.col, 4)); g.setAttribute('_surf', new THREE.BufferAttribute(o.surf, 4));
  for (const k in like) if (!g.attributes[k]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * like[k].itemSize), like[k].itemSize));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, F.ridge / 2, 0), Math.hypot(F.w + 3, F.dp + 3, F.ridge / 2 + 1)); return g;
}
const pack = (G) => ({ pos: new Float32Array(G.p), nrm: new Float32Array(G.n), col: new Float32Array(G.c), surf: new Float32Array(G.s) });
function inst(g, m, M, T) { const im = new THREE.InstancedMesh(g, m, 1); im.setMatrixAt(0, M); im.castShadow = im.receiveShadow = true; if (T && T.tint) im.setColorAt(0, _c.setRGB(T.tint[0], T.tint[1], T.tint[2])); im.computeBoundingSphere(); return im; }

function place(ctx, q, D) { // où le poser : comme gfx_town pose les siens (relief, soubassement)
  const d = DIR4[q.r], [sx, sy, sz] = scaleOf(q.k, q.w, q.p), P = { x: q.x - d[0] * (q.p - 3) / 2, y: q.y - d[1] * (q.p - 3) / 2, rot: Math.atan2(d[0], d[1]), sx, sy, sz }; P.h = heightAt(ctx.grid, P.x, P.y);
  const pl = []; footOf.fit(ctx.grid, q.k, footOf(q.k, D.root), [P], pl); return { P, pl, M: footOf.mat(new THREE.Matrix4(), P, 1, 1, 1, null) };
}
function clear(ctx, W, keep) { for (const k of ['wall', 'roof', 'body']) { const im = W[k]; if (im && !keep) { W.grp.remove(im); im.geometry.dispose(); im.dispose(); W[k] = null; } } }
function release(ctx, W) { // rend la maison au bourg (ou l'enlève, si elle est neuve)
  clear(ctx, W); ctx.scene.remove(W.grp); if (W.plinth) W.plinth.dispose(); for (const im of W.nat || []) im.dispose(); if (!W.e) return;
  if (W.own) { if (ctx.lotInst.get(W.room) === W.e) ctx.lotInst.delete(W.room); return; }
  W.e.wk = 0; for (const t of W.e.parts) { t.off = null; if (!W.e.cut) { t.im.setMatrixAt(t.i, t.m); t.im.instanceMatrix.needsUpdate = true; } }
}
function hold(ctx, W) { // la maison du bourg laisse sa place à notre groupe
  const e = ctx.lotInst && ctx.lotInst.get(W.L.room); if (W.own || e === W.e) return; W.e = e || null; if (!e) return; stepDoorFx.free(ctx, W.L.room); e.wk = W; W.grp.visible = !e.cut;
  for (const t of e.parts) { t.off = W.grp; t.im.setMatrixAt(t.i, ZERO); t.im.instanceMatrix.needsUpdate = true; }
}
function native(ctx, W, D, T) { // maison neuve, entière : deux instances ordinaires, inscrites comme un lot du bourg
  clear(ctx, W); const [sx, sy, sz] = scaleOf(W.q.k, W.q.w, W.q.p), parts = []; W.nat = [];
  for (const o of D.list) { const m = footOf.mat(new THREE.Matrix4(), W.P, sx, sy, sz, o.matrixWorld), im = inst(o.geometry, o.material, m, T); W.grp.add(im); W.nat.push(im); parts.push({ im, i: 0, m, k: W.q.k }); }
  W.own = true; W.room = W.L.room; W.e = { x: W.P.x * 2, z: W.P.y * 2, parts, cut: false }; (ctx.lotInst || (ctx.lotInst = new Map())).set(W.room, W.e);
}
function draw(ctx, s, W, D, fine) {
  const { q, L } = W, F = L.F, T = SETTLEMENTS[q.t], open = isOpenWork(s, q), whole = !L.a.some((v) => v !== 3); W.rev = L.rev; W.fine = fine;
  if (q.b && q.d !== undefined && whole) { if (!W.nat) native(ctx, W, D, T); return; } if (W.nat) { for (const im of W.nat) { W.grp.remove(im); im.dispose(); } W.nat = null; W.e.parts = W.e.parts.map((t) => ({ ...t, im: { geometry: t.im.geometry, material: t.im.material, setMatrixAt() {}, instanceMatrix: {} }, off: W.grp })); W.e.wk = W; } // elle se découpe et s'ouvre toujours comme une autre
  const S = skins(F, D), like = D.list[0].geometry.attributes, soot = q.sc ? (i) => (L.a[i] === 2 ? 0 : q.sc / 9) : null, sig = L.a.join('') + (q.sc | 0) + (W.leaf ? 'o' : ''), A = W.leaf ? L.a.slice() : L.a; if (W.leaf) A[F.off.door] = 0; // W.leaf : le battant tourne (gfx_doors.js)
 // q.sc : noirci par le feu (0 à 9), sauf les pièces remises à neuf
  if (sig !== W.sig) { // la peau ne change qu'avec les pièces
    W.sig = sig; for (const k of ['wall', 'roof']) { if (W[k]) { W.grp.remove(W[k]); W[k].geometry.dispose(); W[k].dispose(); W[k] = null; } const o = wearSkin(F, S[k], A, soot); if (o.n) W.grp.add(W[k] = inst(geo(o, F, like), D[k], W.M, T)); }
  }
  if (W.body) { W.grp.remove(W.body); W.body.geometry.dispose(); W.body.dispose(); W.body = null; }
  const prog = L.prog && L.prog.size ? (i) => (L.prog.has(i) ? carcass.share(F, i, L.prog.get(i)) : 0) : null, G = carcass(F, L.a, { fresh: q.b && q.d === undefined, g: q.g, prog, open: open && fine && (q.cw || L.hands), phase: nextPieces.phase(F, L.a), soot });
  if (fine && q.m.some((v) => v > 0)) { const [c] = spotsOf(s, q), at = frameOf.local(F, L.at, c[0], c[1]); heaps(G, F, q.m, at[0], at[1], heightAt(ctx.grid, c[0], c[1]) - W.P.h); }
  const z = W.falling ? W.z0 : q.z; if (z) heaps.debris(G, F, z, (q.x * 31 + q.y * 17) & 1023, (q.sc | 0) >= 6, (s) => !L.a[F.off.wall + s]); if (!W.falling) W.zs = q.z ? q.z.slice() : null; // ce qui est tombé reste là (fall_fx.js : une fois au sol)
  if (G.p.length) { W.body = inst(geo(pack(G), F, like), D.wall, W.M, null); W.body.userData.noGrip = true; W.grp.add(W.body); }
  if (!W.plinth && q.b && L.a[0] && W.pl.length) { W.plinth = footOf.plinths(W.pl); if (W.plinth) W.grp.add(W.plinth); }
}

export function syncWorks(ctx, s, p) {
  const G = ctx.worksFx || (ctx.worksFx = { m: new Map(), s: null }), l = worksOf.all(s); if (G.s !== s) { for (const W of G.m.values()) release(ctx, W); G.m.clear(); G.s = s; } if (!ctx.townLoad || !ctx.grid) return 0;
  for (const [id, W] of G.m) if (!l.includes(W.q) || Math.max(Math.abs(W.q.x - p.gridX), Math.abs(W.q.y - p.gridY)) > FAR + 8 || W.L !== liveOf(s, W.q)) { release(ctx, W); G.m.delete(id); }
  let built = 0; for (const q of l) {
    const d = Math.max(Math.abs(q.x - p.gridX), Math.abs(q.y - p.gridY)); if (d > FAR) continue; const D = model(ctx, q.k); if (!D) continue; let W = G.m.get(q.i);
    if (!W) { const L = liveOf(s, q), at = place(ctx, q, D); W = { leaf: false, swing(on) { W.leaf = on; draw(ctx, s, W, D, W.fine); }, shut: () => !L.a[L.F.off.door], q, L, ...at, grp: new THREE.Group(), rev: -1, sig: '', e: null, own: false, room: 0, nat: null }; W.grp.userData.key = 'work'; ctx.scene.add(W.grp); G.m.set(q.i, W); if (q.b && !q.g && !L.a[0]) ctx.needsResync = true; } // un chantier s'ouvre : l'herbe de la parcelle s'en va
    if (!q.b) hold(ctx, W); const fine = d < FINE, L = W.L; if ((W.rev !== L.rev || W.fine !== fine) && built < 3) { draw(ctx, s, W, D, fine); built++; }
  }
  return G.m.size;
}
syncWorks.at = (ctx, id) => (ctx.worksFx && ctx.worksFx.m.get(id)) || null;
syncWorks.skin = (W) => skins(W.L.F, ROOT.get(W.q.k));
syncWorks.piece = (W, o) => { const D = ROOT.get(W.q.k), im = inst(geo({ pos: o.pos, nrm: o.nrm, col: o.col, surf: o.surf }, W.L.F, D.list[0].geometry.attributes), D.wall, ID, null); im.userData.noGrip = true; return im; }; // une charge, un éclat : même matière que l'ouvrage
const BOX = { ridge: 2, w: 6, dp: 4 }; // assez pour une cour de cinq tas
syncWorks.solid = (ctx, G, M) => { const D = model(ctx, 'house_z1_01'); if (!D) return null; const im = inst(geo(pack(G), BOX, D.list[0].geometry.attributes), D.wall, M, null); im.userData.noGrip = true; return im; }; // des pièces de frame_geo hors d'un ouvrage (gfx_yard.js) ; null tant que la matière n'est pas là
syncWorks.point = (W, i) => { const p = frameOf.at(W.L.F, i); return new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(W.M); }; // milieu d'une pièce, dans le monde
