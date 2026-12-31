// www/src/nanite_lab.js — ESSAI, jamais appelé par le jeu (seuls les outils l'allument) : des bâtiments « à la Nanite » dans notre moteur.
// Chaque bâtiment vient de scripts/nanite/build.mjs : des centaines de milliers de triangles, découpés en grappes de 128, avec un arbre de
// versions simplifiées. À chaque mouvement de caméra, pour chaque maison proche : on garde les grappes dont l'erreur passe sous le pixel
// (et dont le parent, lui, se verrait), on jette celles qui sont hors de l'écran ou qui tournent le dos, et on recopie leurs triangles
// dans le tampon d'indices de la maison. Loin (range), la maison redevient le modèle léger du jeu. Ombres : la forme du jeu, inchangée.
import * as THREE from '../vendor/three.module.min.js';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), _v = new THREE.Vector3(), _pv = new THREE.Matrix4(), _fr = new THREE.Frustum(), _c = new THREE.Color(), _pl = [0, 1, 2, 3, 4, 5].map(() => new THREE.Plane());
const LAB = { models: new Map(), inst: [], px: 1, range: 70, cap: 90000, rr: 0, ms: 0, builds: 0, frames: 0, work: 0, tick: null, ctx: null, diff: {} };

async function load(key) {
  const buf = await (await fetch(`./models/nanite/${key}.nan`)).arrayBuffer(), hl = new DataView(buf).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), b = 8 + hl;
  for (const m of head.meshes) {
    m.P = new THREE.BufferAttribute(new Float32Array(buf, b + m.pos, m.nv * 3), 3); m.N = new THREE.BufferAttribute(new Int8Array(buf, b + m.nrm, m.nv * 4), 4, true);
    m.C = new THREE.BufferAttribute(new Uint16Array(buf, b + m.col, m.nv * 4), 4, true); m.F = new THREE.BufferAttribute(new Uint16Array(buf, b + m.surf, m.nv * 4), 4, false);
    m.I = new Uint32Array(buf, b + m.idx, m.ni); m.CL = new Float32Array(buf, b + m.cl, m.nc * 20); m.pick = new Int32Array(m.nc);
    const x = m.box; m.sph = new THREE.Sphere(new THREE.Vector3((x[0] + x[3]) / 2, (x[1] + x[4]) / 2, (x[2] + x[5]) / 2), Math.hypot(x[3] - x[0], x[4] - x[1], x[5] - x[2]) / 2);
  }
  head.bytes = buf.byteLength; return head;
}

function same(key, mm, g) { // les sommets d'origine ouvrent le fichier, dans l'ordre du .glb : le jeu les a-t-il changés au chargement (teinte, matière) ?
  const d = { n: g.attributes.position.count, col: 0, surf: 0 };
  for (const [k, a] of [['col', 'color'], ['surf', '_surf']]) { const A = g.getAttribute(a), B = k === 'col' ? mm.C : mm.F; if (!A) { d[k] = -1; continue; } for (let i = 0; i < Math.min(A.array.length, 4000); i++) d[k] = Math.max(d[k], Math.abs(A.array[i] - B.array[i])); }
  const gc = g.getAttribute('color'), gs = g.getAttribute('_surf'); d.jeu = [gc && gc.array.constructor.name, gc && gc.normalized, gc && Array.from(gc.array.slice(0, 8)), gs && gs.array.constructor.name, gs && Array.from(gs.array.slice(0, 8)), Array.from(g.attributes.position.array.slice(0, 6)).map((x) => +x.toFixed(3))]; d.essai = [Array.from(mm.C.array.slice(0, 8)), Array.from(mm.F.array.slice(0, 8)), Array.from(mm.P.array.slice(0, 6)).map((x) => +x.toFixed(3))];
  LAB.diff[key + ' ' + mm.mat] = d;
}

function select(it, cam, K, tau) { // grappes retenues pour cette maison, vue d'ici ; rend le nombre d'indices
  const { CL, pick } = it.mm, nc = it.mm.nc, cx = _v.x, cy = _v.y, cz = _v.z, P = it.pl; let n = 0, tot = 0;
  for (let i = 0, o = 0; i < nc; i++, o += 20) {
    let dx = CL[o + 10] - cx, dy = CL[o + 11] - cy, dz = CL[o + 12] - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) - CL[o + 13]; if (d < 0.05) d = 0.05;
    if (CL[o + 14] * K > tau * d) continue; // trop grossière d'ici : ses enfants la remplacent
    dx = CL[o + 15] - cx; dy = CL[o + 16] - cy; dz = CL[o + 17] - cz; d = Math.sqrt(dx * dx + dy * dy + dz * dz) - CL[o + 18]; if (d < 0.05) d = 0.05;
    if (CL[o + 19] * K <= tau * d) continue; // son parent suffit
    const x = CL[o + 2], y = CL[o + 3], z = CL[o + 4], r = CL[o + 5] + 0.6; let out = false;
    for (let p = 0; p < 6; p++) { const q = P[p]; if (q.normal.x * x + q.normal.y * y + q.normal.z * z + q.constant < -r) { out = true; break; } }
    if (out) continue; // hors de l'écran
    dx = x - cx; dy = y - cy; dz = z - cz; d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dx * CL[o + 6] + dy * CL[o + 7] + dz * CL[o + 8] >= CL[o + 9] * d + CL[o + 5] + 0.02) continue; // tourne le dos à la caméra
    pick[n++] = i; tot += CL[o + 1];
  }
  it.np = n; return tot;
}

function rebuild(it, cam, K) {
  const t0 = performance.now(), mm = it.mm, ix = it.g.index, A = ix.array; _v.copy(cam.position).applyMatrix4(it.inv);
  for (let p = 0; p < 6; p++) it.pl[p].copy(_fr.planes[p]).applyMatrix4(it.inv);
  let tau = LAB.px, tot = select(it, cam, K, tau); for (let k = 0; k < 8 && tot > A.length; k++) { tau *= 1.3; tot = select(it, cam, K, tau); } // budget : jamais plus que le tampon
  let w = 0; if (tot <= A.length) for (let k = 0; k < it.np; k++) { const o = mm.pick[k] * 20, a = mm.CL[o], n = mm.CL[o + 1]; A.set(mm.I.subarray(a, a + n), w); w += n; }
  ix.clearUpdateRanges(); ix.addUpdateRange(0, w); ix.needsUpdate = true; it.g.setDrawRange(0, w); it.tris = w / 3; it.tau = tau; it.cp.copy(cam.position); cam.getWorldDirection(it.cd); it.K = K;
  LAB.ms += performance.now() - t0; LAB.builds++;
}

function show(it, near) { // près : la version en grappes ; loin : l'exemplaire léger du jeu
  if (it.on === near) return; it.on = near; it.im.visible = near; it.q.im.setMatrixAt(it.q.i, near ? ZERO : it.q.m); it.q.im.instanceMatrix.needsUpdate = true; it.q.im.parent.userData.bs = null; if (near) it.cp.set(1e9, 0, 0);
}

function step(ctx) {
  const t0 = performance.now(), cam = ctx.camera, K = ctx.renderer.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360)), L = LAB.inst; if (!L.length) return;
  _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pv); cam.getWorldDirection(_c0);
  let done = 0; LAB.frames++;
  for (let n = 0; n < L.length && done < 2; n++) { const it = L[(LAB.rr + n) % L.length];
    show(it, it.at.distanceTo(cam.position) < LAB.range); if (!it.on || !it.im.parent.visible) continue;
    if (it.cp.distanceToSquared(cam.position) < 0.04 && it.cd.dot(_c0) > 0.9997 && it.K === K) continue;
    rebuild(it, cam, K); done++; LAB.rr = (LAB.rr + n + 1) % L.length; }
  LAB.work += performance.now() - t0;
}
const _c0 = new THREE.Vector3();

export async function naniteOn(ctx, o = {}) { // allume l'essai sur les bâtiments déjà posés dont le modèle est dans o.keys
  LAB.px = o.px || 1; LAB.range = o.range || 70; LAB.cap = o.cap || 90000; LAB.ctx = ctx;
  for (const k of o.keys || ['bldg_store', 'bldg_workshop', 'bldg_baths', 'bldg_granary']) if (!LAB.models.has(k)) LAB.models.set(k, await load(k));
  for (const e of (ctx.lotInst || new Map()).values()) for (const q of e.parts) {
    const md = LAB.models.get(q.k), mm = md && q.im.name !== 'ombre' && md.meshes.find((m) => m.mat === q.im.material.name); if (!mm || LAB.inst.some((it) => it.q === q)) continue;
    if (!LAB.diff[q.k + ' ' + mm.mat]) same(q.k, mm, q.im.geometry);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', mm.P); g.setAttribute('normal', mm.N); g.setAttribute('color', mm.C); g.setAttribute('_surf', mm.F);
    const ix = new THREE.BufferAttribute(new Uint32Array(Math.min(mm.ni, LAB.cap * 3)), 1); ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix); g.setDrawRange(0, 0); g.boundingSphere = mm.sph.clone();
    const im = new THREE.InstancedMesh(g, q.im.material, 1); im.setMatrixAt(0, q.m); if (q.im.instanceColor) { q.im.getColorAt(q.i, _c); im.setColorAt(0, _c); } if (o.tint) im.setColorAt(0, _c.set(o.tint));
    im.layers.mask = q.im.layers.mask; im.receiveShadow = true; im.castShadow = false; im.name = 'nanite'; im.userData.noGrip = 1; im.computeBoundingSphere(); im.visible = false; q.im.parent.add(im);
    const world = new THREE.Matrix4().multiplyMatrices(q.im.matrixWorld, q.m);
    LAB.inst.push({ q, mm, g, im, inv: world.clone().invert(), at: mm.sph.center.clone().applyMatrix4(world), pl: _pl.map((p) => p.clone()), cp: new THREE.Vector3(1e9, 0, 0), cd: new THREE.Vector3(), K: 0, on: false, tris: 0, tau: 0, np: 0 });
  }
  if (!LAB.tick) { LAB.tick = ctx.townTick; ctx.townTick = function (...a) { step(ctx); return LAB.tick.apply(this, a); }; }
  return naniteOn.stats();
}
naniteOn.off = () => { const ctx = LAB.ctx; for (const it of LAB.inst) { show(it, false); it.im.parent.remove(it.im); } LAB.inst.length = 0; if (LAB.tick) { ctx.townTick = LAB.tick; LAB.tick = null; } };
naniteOn.stats = () => { // ce que l'essai coûte et dessine, à l'instant
  const on = LAB.inst.filter((it) => it.on), mods = [...LAB.models.values()], mo = (n) => Math.round(n / 104857.6) / 10, sum = (a, f) => a.reduce((n, x) => n + f(x), 0);
  return { maisons: new Set(on.map((it) => it.q.i + it.q.k)).size, pieces: on.length, source: sum(on, (it) => it.mm.tris), base: sum(on, (it) => it.mm.base), dessines: sum(on, (it) => it.tris), grappes: sum(on, (it) => it.np) + ' / ' + sum(on, (it) => it.mm.nc),
    tau: on.map((it) => +it.tau.toFixed(2)).join(' '), msParReprise: +(LAB.ms / Math.max(1, LAB.builds)).toFixed(2), reprisesParImage: +(LAB.builds / Math.max(1, LAB.frames)).toFixed(2), msParImage: +(LAB.work / Math.max(1, LAB.frames)).toFixed(3),
    fichiersMo: mo(sum(mods, (m) => m.bytes)), sommetsGpuMo: mo(sum(mods, (m) => sum(m.meshes, (x) => x.nv * 32))), indicesGpuMo: mo(sum(LAB.inst, (it) => it.g.index.array.byteLength)), indicesCpuMo: mo(sum(mods, (m) => sum(m.meshes, (x) => x.ni * 4 + x.nc * 84))), diff: LAB.diff };
};
naniteOn.reset = () => { LAB.ms = LAB.builds = LAB.frames = LAB.work = 0; };
