// www/src/beast_quad.js — Bêtes animées : les .glb Grok sont statiques (1 maillage, 0 os, 0 clip). On les découpe en pièces
// connexes (cuisse, canon, sabot, tête, queue…), on pose un squelette quadrupède (épine, 4 hanches + genoux, cou, queue) et on
// skinne chaque primitive (même nombre de draw calls). L'animation elle-même (allures, humeurs, attaques) est dans beast_gait.js :
// même pilote pour la bête procédurale de repli (pivots Pivot_*). Interface u.rig = { has, play, update } comme human_anim.js.
import * as THREE from '../vendor/three.module.min.js';
import { clone as cloneSkinned } from '../vendor/SkeletonUtils.js';
import { makeDriver } from './beast_gait.js';
import './beast_paws.js'; // les pattes posées sur le vrai sol
import './mob_life_fx.js'; // retouches des bêtes (fuite, alerte, brouter, boire, bond, mise à mort, menace, fausse charge, meute, boiterie ; coucher, soumission, jeux, toilette, flair ; retraite, rôde, curée), chaînées sur ANIM_HOOKS.beastPost

const TPL = new Map();
function comps(geo, mat) { // pièces connexes d'une primitive (sommets fusionnés par position)
  const p = geo.attributes.position, n = p.count, par = new Int32Array(n), f = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (let i = 0; i < n; i++) par[i] = i;
  const seen = new Map();
  for (let i = 0; i < n; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`, j = seen.get(k); if (j === undefined) seen.set(k, i); else par[f(i)] = f(j); }
  const ix = geo.index ? geo.index.array : null;
  if (ix) for (let t = 0; t < ix.length; t += 3) { const a = f(ix[t]); par[f(ix[t + 1])] = a; par[f(ix[t + 2])] = a; }
  const out = new Map(), vid = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const r = f(i); let c = out.get(r);
    if (!c) out.set(r, (c = { id: out.size, mat, n: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }));
    c.n++; vid[i] = c.id;
    const v = [p.getX(i), p.getY(i), p.getZ(i)]; // getX dénormalise (positions quantifiées), pas getComponent
    for (let a = 0; a < 3; a++) { if (v[a] < c.min[a]) c.min[a] = v[a]; if (v[a] > c.max[a]) c.max[a] = v[a]; }
  }
  const list = [...out.values()];
  for (const c of list) c.c = [0, 1, 2].map((a) => (c.min[a] + c.max[a]) / 2);
  return { list, vid };
}

// Classement : pieds = pièces touchant le sol ; colonnes = 4 quadrants ; cuisses = pièces centrées dans une colonne sous la
// hanche ; tête/cou = en avant des pattes avant ; queue = en arrière des pattes arrière ; le reste = tronc.
function classify(all) {
  let H = 0; for (const c of all) H = Math.max(H, c.max[1]);
  const seeds = all.filter((c) => c.min[1] < Math.max(0.06, H * 0.03) && Math.abs(c.c[0]) > 0.02);
  if (seeds.length < 4) return null;
  const zc = seeds.reduce((s, c) => s + c.c[2], 0) / seeds.length, cols = [0, 1, 2, 3].map(() => ({ min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], low: 0, tmin: 1e9, tmax: 0 }));
  const q = (c) => (c.c[2] > zc ? 0 : 2) + (c.c[0] > 0 ? 0 : 1); // 0 AvG, 1 AvD, 2 ArG, 3 ArD (gauche = +x, l'animal regarde +z)
  for (const c of seeds) { const k = cols[q(c)]; c.part = 'knee' + q(c); k.low = Math.max(k.low, c.max[1]); for (const a of [0, 2]) { k.min[a] = Math.min(k.min[a], c.min[a]); k.max[a] = Math.max(k.max[a], c.max[a]); } }
  if (cols.some((k) => !k.low)) return null;
  const inCol = (c, k) => c.c[0] > k.min[0] - 0.03 && c.c[0] < k.max[0] + 0.03 && c.c[2] > k.min[2] - 0.03 && c.c[2] < k.max[2] + 0.03;
  for (const c of all) {
    if (c.part) continue;
    const i = cols.findIndex((k) => inCol(c, k) && c.c[1] < k.low * 1.9);
    if (i >= 0) { c.part = 'hip' + i; const k = cols[i]; k.tmin = Math.min(k.tmin, c.min[1]); k.tmax = Math.max(k.tmax, c.max[1]); }
  }
  const fz = (cols[0].min[2] + cols[0].max[2] + cols[1].min[2] + cols[1].max[2]) / 4, hz = (cols[2].min[2] + cols[2].max[2] + cols[3].min[2] + cols[3].max[2]) / 4;
  let by = 0, bn = 0, ty = 0, tz = -1e9;
  for (const c of all) {
    if (c.part) continue;
    if (c.c[2] > fz + 0.14) c.part = 'head';
    else if (c.c[2] < hz - 0.14) { c.part = 'tail'; if (c.max[2] > tz) { tz = c.max[2]; ty = c.c[1]; } }
    else { c.part = 'spine'; by += c.c[1] * c.n; bn += c.n; }
  }
  by = bn ? by / bn : H * 0.6;
  return { H, cols, fz, hz, by, ty, tz, low: (cols[2].low + cols[3].low) / 2 };
}

function bone(name, x, y, z, parent) { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); if (parent) { parent.updateMatrixWorld(true); parent.worldToLocal(b.position); parent.add(b); } return b; }

function deq(a) { // positions Grok quantifiées (Int16 normalisé, entrelacé) : sinon applyMatrix4 sature à ±1
  const o = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) { o[i * 3] = a.getX(i); o[i * 3 + 1] = a.getY(i); o[i * 3 + 2] = a.getZ(i); }
  return new THREE.BufferAttribute(o, 3);
}

// .glb déjà articulé (scripts/make_beings.mjs) : un corps d'un seul tenant, les 12 os ci-dessous livrés sans rotation de repos, poids de
// peau fondus aux articulations, mesures du corps dans extras.quad. L'instance du cache sert de gabarit : ses peaux sont reliées à ses os.
function readyTemplate(src) {
  let quad = null, n = 0; src.traverse((o) => { if (o.userData.quad) quad = o.userData.quad; if (o.isSkinnedMesh) n++; });
  if (!quad || !n) return null;
  src.traverse((o) => { if (!o.isSkinnedMesh) return; o.bind(new THREE.Skeleton(o.skeleton.bones.map((b) => src.getObjectByName(b.name)), o.skeleton.boneInverses), o.bindMatrix); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; });
  src.name = 'GlbBeast'; src.userData.quad = quad; return src;
}

// Bout de chaque patte au repos (repère du modèle) : le milieu de ce qui touche le sol parmi les sommets portés par le genou (beast_paws.js).
function pawsOf(root) {
  const B = [0, 1, 2, 3].map(() => ({ lo: 1e9, v: [] })), v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return; const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ps = g.attributes.position, id = [0, 1, 2, 3].map((i) => o.skeleton.bones.findIndex((b) => b.name === 'Knee' + i));
    for (let n = 0; n < ps.count; n++) for (let k = 0; k < 4; k++) { if (sw.getComponent(n, k) < 0.6) continue; const i = id.indexOf(si.getComponent(n, k)); if (i < 0) continue; v.fromBufferAttribute(ps, n).applyMatrix4(o.bindMatrix); const b = B[i]; b.lo = Math.min(b.lo, v.y); b.v.push(v.x, v.y, v.z); }
  });
  if (B.some((b) => !b.v.length)) return null;
  return B.map((b) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let n = 0; n < b.v.length; n += 3) if (b.v[n + 1] < b.lo + 0.03) { x0 = Math.min(x0, b.v[n]); x1 = Math.max(x1, b.v[n]); z0 = Math.min(z0, b.v[n + 2]); z1 = Math.max(z1, b.v[n + 2]); } return [(x0 + x1) / 2, b.lo, (z0 + z1) / 2]; });
}

function buildTemplate(src) { // .glb statique -> groupe skinné (géométries cuites dans l'espace racine)
  const ready = readyTemplate(src); if (ready) return ready;
  src.updateMatrixWorld(true);
  const prims = [];
  src.traverse((o) => { if (o.isMesh) { const g = o.geometry.clone(); for (const k of ['position', 'normal']) if (g.attributes[k]) g.setAttribute(k, deq(g.attributes[k])); g.applyMatrix4(o.matrixWorld); prims.push({ o, g, ...comps(g, o.material) }); } });
  const all = prims.flatMap((p) => p.list), C = classify(all);
  if (!C) return null;
  const root = new THREE.Group(), B = {}; root.name = 'GlbBeast';
  B.root = bone('Root', 0, 0, 0, null); root.add(B.root);
  B.spine = bone('Spine', 0, C.by, (C.fz + C.hz) / 2, B.root);
  C.cols.forEach((k, i) => {
    const x = (k.min[0] + k.max[0]) / 2, z = (k.min[2] + k.max[2]) / 2, top = k.tmax > 0 ? k.tmin + (k.tmax - k.tmin) * 0.8 : k.low * 1.6;
    B['hip' + i] = bone('Hip' + i, x, top, z, B.spine);
    B['knee' + i] = bone('Knee' + i, x, k.tmax > 0 ? (k.tmin + k.low) / 2 : k.low * 0.9, z, B['hip' + i]);
  });
  B.head = bone('Neck', 0, C.by + (C.H - C.by) * 0.12, C.fz + 0.1, B.spine); // muz (plus bas) reprend cette place
  B.tail = bone('Tail', 0, C.tz > -1e8 ? C.ty : C.by, C.tz > -1e8 ? C.tz : C.hz - 0.2, B.spine);
  const order = ['root', 'spine', 'hip0', 'knee0', 'hip1', 'knee1', 'hip2', 'knee2', 'hip3', 'knee3', 'head', 'tail'], bones = order.map((k) => B[k]);
  root.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(bones);
  for (const p of prims) {
    const n = p.g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = Math.max(1, order.indexOf(p.list[p.vid[i]].part)); sw[i * 4] = 1; }
    p.g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); p.g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const m = new THREE.SkinnedMesh(p.g, p.o.material); m.name = p.o.name; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    root.add(m); m.bind(skel);
  }
  let my = 1e9, mz = -1e9; for (const c of all) if (c.part === 'head') { my = Math.min(my, c.min[1]); mz = Math.max(mz, c.max[2]); } // pointe de la tête (museau), dans l'espace du cou
  const ny = C.by + (C.H - C.by) * 0.12, nz = C.fz + 0.1, muz = mz > -1e8 ? [my - ny, mz - nz] : null; // beast_acts : le museau va au sol
  root.userData.quad = { hipH: (C.cols[0].tmax + C.cols[2].tmax) / 2 || C.low * 2, halfW: Math.max(...C.cols.map((k) => Math.abs(k.max[0]))) + 0.05, muz };
  return root;
}

export function rigBeastGlb(asset, kind) { // instance skinnée + pilote ; null si la forme n'est pas reconnue (reste statique)
  if (!TPL.has(kind)) TPL.set(kind, buildTemplate(asset));
  const tpl = TPL.get(kind); if (!tpl) return null; if (tpl.userData.quad.paw === undefined) tpl.userData.quad.paw = pawsOf(tpl);
  const g = cloneSkinned(tpl), B = {};
  g.traverse((o) => { if (o.isBone) B[{ Root: 'root', Spine: 'spine', Neck: 'head', Tail: 'tail' }[o.name] || o.name.toLowerCase()] = o; });
  const legs = [0, 1, 2, 3].map((i) => ({ hip: B['hip' + i], knee: B['knee' + i], front: i < 2 }));
  return { group: g, driver: makeDriver({ root: B.root, spine: B.spine, head: B.head, tail: B.tail, legs }, tpl.userData.quad) };
}

export function rigBeastProc(mesh) { // bête procédurale de repli (pivots sans genou)
  const body = mesh.getObjectByName('Body'), P = (n) => mesh.getObjectByName('Pivot_' + n);
  const legs = [['ArmL', 1], ['ArmR', 1], ['LegL', 0], ['LegR', 0]].map(([n, f]) => ({ hip: P(n), knee: null, front: !!f }));
  return makeDriver({ root: body, spine: null, head: mesh.getObjectByName('Mesh_Head'), tail: null, legs }, { hipH: 0.55, halfW: 0.4 });
}
