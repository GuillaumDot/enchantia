// www/src/beast_quad.js — Bêtes animées : les .glb Grok sont statiques (1 maillage, 0 os, 0 clip). On les découpe en pièces
// connexes (cuisse, canon, sabot, tête, queue…), on pose un squelette quadrupède (épine, 4 hanches + genoux, cou, queue) et on
// skinne chaque primitive (même nombre de draw calls). Allures pas / trot / galop calées sur la vitesse réelle (u.spd, loco.js),
// idle vivant (souffle, regards, flair, queue), broute / couché / dort, attaque, coup reçu, mort sur le flanc.
// Même pilote pour la bête procédurale de repli (pivots Pivot_*). Interface u.rig = { has, play, update } comme human_anim.js.
import * as THREE from '../vendor/three.module.min.js';
import { clone as cloneSkinned } from '../vendor/SkeletonUtils.js';
import { ANIM_HOOKS } from './anim_blend.js';

const TPL = new Map(), TAU = Math.PI * 2;
const HAS = /^(idle|walk|limp|limp_injured|attack.*|hit|flinch.*|die|death.*|sleep_curled|wake|graze|rest|cast.*)$/;
// Décalage de phase par patte [AvG, AvD, ArG, ArD] et part d'appui : pas latéral, trot diagonal, galop rotatoire.
const GAITS = [{ off: [0.25, 0.75, 0, 0.5], duty: 0.62, amp: 0.32, knee: 0.55, bob: 0.02 }, { off: [0, 0.5, 0.5, 0], duty: 0.5, amp: 0.48, knee: 0.85, bob: 0.035 }, { off: [0.55, 0.65, 0, 0.1], duty: 0.38, amp: 0.7, knee: 1.05, bob: 0.06 }];
const STRIDE = [2.1, 2.9, 3.8]; // longueur d'un cycle complet, en hauteurs de hanche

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

function buildTemplate(src) { // .glb statique -> groupe skinné (géométries cuites dans l'espace racine)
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
  B.head = bone('Neck', 0, C.by + (C.H - C.by) * 0.12, C.fz + 0.1, B.spine);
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
  root.userData.quad = { hipH: (C.cols[0].tmax + C.cols[2].tmax) / 2 || C.low * 2, halfW: Math.max(...C.cols.map((k) => Math.abs(k.max[0]))) + 0.05 };
  return root;
}

export function rigBeastGlb(asset, kind) { // instance skinnée + pilote ; null si la forme n'est pas reconnue (reste statique)
  if (!TPL.has(kind)) TPL.set(kind, buildTemplate(asset));
  const tpl = TPL.get(kind); if (!tpl) return null;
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

const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wave = (t) => Math.sin(t * 1.7) * 0.6 + Math.sin(t * 0.63 + 1.3) * 0.4; // bruit lisse déterministe

function makeDriver(P, info) {
  const objs = [P.root, P.spine, P.head, P.tail, ...P.legs.flatMap((l) => [l.hip, l.knee])].filter(Boolean);
  const rest = new Map(objs.map((o) => [o, o.position.clone()]));
  const R = { P, info, ph: 0, gw: [1, 0, 0], amp: 0, t: 0, act: 'idle', actT: 9, lie: 0, sleep: 0, graze: 0, dead: 0, side: 1, look: 0, sniff: 0, stepPh: 0 };
  R.has = (n) => HAS.test(n);
  R.play = (mesh, name, dir) => {
    R.act = name; R.actT = 0;
    if (/^(die|death)/.test(name)) R.side = dir !== undefined && dir < 0 ? -1 : 1;
  };
  R.update = (dt, mesh) => step(R, rest, dt, mesh);
  return R;
}

function setR(o, x, y, z) { if (o) o.rotation.set(x, y, z); }

function step(R, rest, dt, mesh) {
  const u = mesh.userData, P = R.P, sc = mesh.scale.x || 1, L = R.info.hipH * sc, spd = u.spd || 0, a = R.act;
  R.t += dt; R.actT += dt;
  const seed = (u.entityId | 0) % 97, t = R.t + seed;
  // allure : poids pas/trot/galop selon la vitesse relative à la hauteur de hanche (seuils doux)
  const rel = spd / Math.max(0.2, L), want = [1 - sm(2.0, 3.2, rel), sm(2.0, 3.2, rel) * (1 - sm(5.2, 6.6, rel)), sm(5.2, 6.6, rel)];
  for (let i = 0; i < 3; i++) R.gw[i] += (want[i] - R.gw[i]) * Math.min(1, dt * 5);
  const stride = L * (R.gw[0] * STRIDE[0] + R.gw[1] * STRIDE[1] + R.gw[2] * STRIDE[2]);
  R.ph = (R.ph + (spd / Math.max(0.1, stride)) * dt) % 1;
  R.amp += (sm(0.08, 0.6, spd) - R.amp) * Math.min(1, dt * 6);
  // états posés : couché / dort / broute / mort (transitions lissées)
  const lie = /^(rest|sleep)/.test(a) ? 1 : 0, dead = /^(die|death)/.test(a) ? 1 : 0, graze = a === 'graze' ? 1 : 0;
  R.lie += (lie - R.lie) * Math.min(1, dt * 1.6); R.sleep += ((a === 'sleep_curled' ? 1 : 0) - R.sleep) * Math.min(1, dt * 1.2);
  R.graze += (graze - R.graze) * Math.min(1, dt * 2.5); R.dead += (dead - R.dead) * Math.min(1, dt * 3.2);
  const atk = /^attack/.test(a) && R.actT < 0.7 ? R.actT / 0.7 : -1, hit = /^(hit|flinch)/.test(a) && R.actT < 0.4 ? R.actT / 0.4 : -1;
  // regards d'idle : tourne la tête, flaire le sol, jamais figé
  const still = 1 - R.amp;
  R.look += ((still > 0.5 ? wave(t * 0.35) * 0.45 : 0) - R.look) * Math.min(1, dt * 2);
  R.sniff += ((still > 0.5 && Math.sin(t * 0.21 + seed) > 0.75 ? 1 : 0) - R.sniff) * Math.min(1, dt * 2);
  // pattes
  const act = R.amp * (1 - R.lie) * (1 - R.dead);
  let stepNow = false;
  P.legs.forEach((l, i) => {
    let hip = 0, knee = 0;
    for (let g = 0; g < 3; g++) {
      if (R.gw[g] < 0.01) continue;
      const G = GAITS[g], p = (R.ph + G.off[i]) % 1;
      const sw = p < G.duty ? 0 : (p - G.duty) / (1 - G.duty); // 0 : appui ; ]0,1[ : patte en l'air
      const h = p < G.duty ? -1 + (2 * p) / G.duty : 1 - 2 * (0.5 - 0.5 * Math.cos(sw * Math.PI)); // appui : avant -> arrière, retour en arc
      hip += R.gw[g] * h * G.amp; knee += R.gw[g] * Math.sin(sw * Math.PI) * G.knee;
    }
    hip *= act; knee *= act;
    if (l.front && i === 0) { const ps = R.ph < 0.5 ? 0 : 1; if (ps !== R.stepPh) { R.stepPh = ps; stepNow = act > 0.3; } }
    // couché : antérieurs allongés devant, postérieurs repliés sous le corps ; mort : pattes raides
    knee *= l.front ? 1 : -0.8; // marche : genou antérieur vers l'arrière, jarret postérieur vers l'avant
    const lieH = l.front ? -1.35 : -1.1, lieK = l.front ? 0.2 : 1.9, up = (1 - R.lie) * (1 - R.dead);
    hip = hip * up + lieH * R.lie * (1 - R.dead) + (l.front ? -0.25 : 0.25) * R.dead;
    knee = knee * up + lieK * R.lie * (1 - R.dead);
    if (atk >= 0 && l.front) hip -= Math.sin(atk * Math.PI) * 0.6;
    setR(l.hip, hip, 0, 0); if (l.knee) setR(l.knee, knee, 0, 0); else if (l.hip) l.hip.rotation.x += Math.abs(knee) * 0.15;
  });
  if (stepNow && u.lodNear && ANIM_HOOKS.footstep) ANIM_HOOKS.footstep(mesh);
  // tronc : rebond, tangage au galop, souffle, élan d'attaque, recul au coup
  const bob = (R.gw[0] * GAITS[0].bob + R.gw[1] * GAITS[1].bob + R.gw[2] * GAITS[2].bob) * R.info.hipH * act;
  const gal = Math.sin(R.ph * TAU) * 0.12 * R.gw[2] * act, breath = Math.sin(t * (R.sleep > 0.5 ? 1.4 : 2.6)) * 0.006 * R.info.hipH;
  const lunge = atk >= 0 ? Math.sin(atk * Math.PI) : 0, flin = hit >= 0 ? Math.sin(hit * Math.PI) : 0;
  const sp = P.spine || P.root, r0 = rest.get(sp);
  if (sp) {
    sp.position.copy(r0);
    sp.position.y += -Math.abs(Math.sin(R.ph * TAU * 2)) * bob + breath - R.lie * R.info.hipH * 0.62;
    sp.position.z += (lunge * 0.22 - flin * 0.1) * R.info.hipH;
    setR(sp, gal + lunge * 0.12 - flin * 0.1 + R.lie * 0.04, 0, flin * 0.06 * R.side + (P.spine ? 0 : R.dead * 1.45 * R.side));
    if (!P.spine) sp.position.y += R.dead * R.info.halfW;
  }
  if (P.root && P.spine) { // mort : sur le flanc
    P.root.position.copy(rest.get(P.root)); P.root.position.y += R.dead * R.info.halfW; P.root.position.x += R.dead * R.info.halfW * 0.3 * R.side;
    setR(P.root, 0, 0, R.dead * 1.45 * R.side);
  }
  // tête : hoche avec le pas, devance le virage, broute, se pose au sommeil
  const yawTurn = u.mv ? Math.atan2(Math.sin(u.mv.yaw - mesh.rotation.y), Math.cos(u.mv.yaw - mesh.rotation.y)) : 0;
  const nod = Math.sin(R.ph * TAU * 2) * 0.06 * act - gal * 0.7, chew = R.graze * (0.95 + Math.sin(t * 5) * 0.06);
  const down = Math.max(chew, R.sniff * 0.35 * still, R.sleep * 0.55) - lunge * 0.35 + flin * 0.3;
  setR(P.head, down * (1 - R.dead) + nod - R.lie * 0.1, (Math.max(-0.5, Math.min(0.5, yawTurn * 0.6)) * R.amp + R.look * still * (1 - R.graze)) * (1 - R.sleep) + R.sleep * 0.5, 0);
  // queue : balancement au pas, remue à l'arrêt, fouette au galop
  setR(P.tail, -0.25 * act + R.lie * 0.3 + Math.sin(R.ph * TAU * 2) * 0.12 * act, Math.sin(R.ph * TAU) * 0.25 * act + wave(t * 1.3) * 0.18 * still * (1 - R.sleep), 0);
}
