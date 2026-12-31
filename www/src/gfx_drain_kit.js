// www/src/gfx_drain_kit.js — Matières et mobilier de l'égout (Three), pour gfx_drain.js : brique, dalles, eau ; échelle et puits de jour sous chaque bouche,
// piliers le long des murs, lanternes pendues à la citerne, paillasses des réduits, caisses, tonneaux, gravats, col fermé par des pierres. Tout ce qui se
// répète est instancié : un carré tient en une dizaine d'appels de dessin.
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { loadAsset } from './asset_manifest.js';
import { groundSmooth } from './loco.js';
import { underX } from './under.js';
import { DK, drainPlan } from './drain_plan.js';
import { LAYER, mouthShut } from './drain_map.js';

const K = drainPlan.K, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), box = new THREE.BoxGeometry(1, 1, 1), MAT = {}, D4 = [[0, -1], [-1, 0], [1, 0], [0, 1]], rnd = (a, b, c) => (hash2D(a, b, c) >>> 0) / 4294967296;
export const uDay = { value: 1 }; // jour du dehors, 0 à 1 : ce qui tombe par les bouches suit l'heure

function paint(w, h, bg, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); fn(g); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const speck = (g, n, w, h, k) => { for (let i = 0; i < n; i++) { const v = rnd(i, 3, k); g.globalAlpha = 0.05 + v * 0.1; g.fillStyle = v > 0.5 ? '#fff' : '#000'; g.fillRect(rnd(i, 1, k) * w, rnd(i, 2, k) * h, 1 + v * 3, 1 + v * 2); } g.globalAlpha = 1; };
function block(g, x, y, w, h, c, j) { // une brique, une dalle : arête claire en haut, ombre en bas
  g.fillStyle = `rgb(${c.map((v) => Math.round(v * j)).join()})`; g.fillRect(x, y, w, h); g.globalAlpha = 0.18; g.fillStyle = '#fff'; g.fillRect(x, y, w, 1.5); g.globalAlpha = 0.28; g.fillStyle = '#000'; g.fillRect(x, y + h - 2, w, 2); g.globalAlpha = 1;
}
function walled(map, rough) { // couleur par sommet (lanternes déjà dedans), qui éclaire un peu d'elle-même ; jour des bouches en plus
  const m = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.6, vertexColors: true, roughness: rough, metalness: 0 });
  m.onBeforeCompile = (sh) => { sh.uniforms.uDay = uDay; sh.vertexShader = 'attribute vec3 aSun; uniform float uDay;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb += aSun * uDay;'); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.42;'); }; return m;
}
export const brick = () => MAT.brick || (MAT.brick = walled(paint(256, 256, '#38322b', (g) => { // 2 m : huit briques, quatorze rangs
  for (let r = 0; r < 14; r++) for (let i = -1; i < 8; i++) { const h = 256 / 14, x = i * 32 + (r & 1) * 16, a = rnd((i + 8) % 8, r, 41), b = rnd((i + 8) % 8, r, 42), c = b > 0.82 ? [92, 90, 82] : b > 0.6 ? [118, 92, 74] : [104, 86, 71]; for (const o of [0, 256]) block(g, x + o + 1.2, r * h + 1.2, 29.6, h - 2.4, c, 0.78 + a * 0.42); }
  speck(g, 1400, 256, 256, 43);
}), 0.86));
export const slab = () => MAT.slab || (MAT.slab = walled(paint(256, 256, '#2c2a26', (g) => { // 2 m : des dalles en rangs décalés
  for (let r = 0; r < 4; r++) { let x = -((r * 37) % 60); for (let i = 0; x < 256; i++) { const w = 52 + Math.floor(rnd(i % 4, r, 51) * 40), a = rnd(i % 4, r, 52); block(g, x + 1.5, r * 64 + 1.5, w - 3, 61, [112, 108, 98], 0.72 + a * 0.4); x += w; } }
  speck(g, 1800, 256, 256, 53);
}), 0.62));
export const waterMat = () => { if (MAT.water) return MAT.water; MAT.water = (new THREE.MeshStandardMaterial({ map: paint(128, 128, '#5c6a52', (g) => { for (let i = 0; i < 90; i++) { const a = rnd(i, 1, 61); g.globalAlpha = 0.12 + a * 0.14; g.strokeStyle = a > 0.55 ? '#a8b898' : '#26301f'; g.lineWidth = 1 + a * 2; const x = rnd(i, 2, 61) * 128, y = rnd(i, 3, 61) * 128; for (const o of [0, 128, -128]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + 14, y + rnd(i, 4, 61) * 8 - 4, x + o + 30, y); g.stroke(); } } g.globalAlpha = 1; }), color: 0x6f7f62, transparent: true, opacity: 0.86, roughness: 0.38, metalness: 0.05, emissive: 0x4a6252, emissiveIntensity: 1, depthWrite: false })); MAT.water.emissiveMap = MAT.water.map; return MAT.water; }; // elle luit un peu de son dessin : on la lit sans torche

waterMat.fall = () => { if (MAT.fall) return MAT.fall; const map = waterMat().map.clone(); map.repeat.set(1, 2.5); map.needsUpdate = true; return (MAT.fall = new THREE.MeshStandardMaterial({ map, color: 0x9aa890, transparent: true, opacity: 0.5, roughness: 0.3, emissive: 0x161c12, depthWrite: false, side: THREE.DoubleSide })); }; // le filet d'eau qui tombe d'une bouche
let FALL = null; const fall = () => { if (!FALL) { FALL = new THREE.CylinderGeometry(0.13, 0.22, 3.6, 8, 1, true); FALL.translate(0, 1.8, 0); } return FALL; };
const std = (k, o) => MAT[k] || (MAT[k] = new THREE.MeshStandardMaterial(o));
const onWall = (k, o) => { if (MAT[k]) return MAT[k]; const m = std(k, o); m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nmat4 wallM = modelMatrix * instanceMatrix; if (dot((wallM * vec4(0.0, 0.0, 1.0, 0.0)).xyz, cameraPosition - wallM[3].xyz) < 0.0) transformed *= 0.0;'); }; return m; }; // tenu par un mur : il s'efface avec lui
function inst(G, geo, mat, L, shadow) { if (!L.length) return; const im = new THREE.InstancedMesh(geo, mat, L.length); L.forEach((q, i) => im.setMatrixAt(i, M.compose(V.set(q[0], q[1], q[2]), Q.setFromEuler(E.set(q[3], q[4], q[5], 'YXZ')), S.set(q[6], q[7], q[8])))); im.frustumCulled = false; im.castShadow = !!shadow; im.receiveShadow = true; G.o.add(im); } // L : [x, y, z, rx, ry, rz, sx, sy, sz]
let RAY = null; const ray = () => { // le jour qui tombe par la bouche : un puits de lumière, plein en haut, éteint en bas
  if (RAY) return RAY; const g = new THREE.CylinderGeometry(0.5, 0.95, 4.4, 18, 1, true); g.translate(0, 2.2, 0); const t = paint(4, 64, '#000', (c) => { const q = c.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.5, '#8a8a8a'); q.addColorStop(1, '#101010'); c.fillStyle = q; c.fillRect(0, 0, 4, 64); }); return (RAY = { g, t });
};
const ASSET = { prop_crate: 1, prop_barrel: 1, rubble_pile: 1.15, bones: 1 };

// Ajoute au carré G ce qui s'y trouve. q : { ox, oz (origine, m), cells [[x, y, genre]…] }.
export function drainKit(ctx, s, D, G, q) {
  const { ox, oz, cells } = q, h = ctx.hmap, y = (x, z) => groundSmooth(h, x, z), wood = [], iron = [], glow = [], pier = [], straw = [], rag = [], put = (L, x, yy, z, rx, ry, rz, a, b, c) => L.push([x - ox, yy, z - oz, rx, ry, rz, a, b, c]), In = new Set(cells.map((c) => K(c[0], c[1])));
  const fire = (x, yy, z, size) => { if (!ctx.fireFx) return; const a = new THREE.Object3D(), f = { a, an: [0, 0, 0, size] }; a.position.set(x, yy, z); ctx.fireFx.sp.push(f); G.fires.add(f); };
  const asset = (kind, x, yy, z, rot, k = ASSET[kind] || 1) => loadAsset(kind === 'bones' ? 'corpse_stage3' : kind).then((o) => { if (!o || G.dead) return; o.position.set(x - ox, yy, z - oz); o.rotation.y = rot; o.scale.multiplyScalar(k); G.o.add(o); });
  for (const [sx, cy, k] of cells) { // piliers de pierre, une case de mur sur trois
    if (k >= DK.old || k === DK.nook || k === DK.foot || (sx + cy * 2) % 3) continue; for (const [dx, dy] of D4) { if (D.at.get(K(sx + dx, cy + dy)) || !D.at.get(K(sx - dy, cy + dx)) || !D.at.get(K(sx + dy, cy - dx))) continue; const X = underX(sx, LAYER) * 2 + dx * 0.93, Z = cy * 2 + dy * 0.93, g = y(X, Z), yaw = Math.atan2(-dx, -dy); put(pier, X, g + 1.18, Z, 0, yaw, 0, 0.42, 2.5, 0.2); put(pier, X, g + 0.14, Z, 0, yaw, 0, 0.56, 0.34, 0.3); put(pier, X - dx * 0.1, g + 2.4, Z - dy * 0.1, -0.3, yaw, 0, 0.5, 0.2, 0.42); }
  }
  for (const m of [...D.L.flatMap((o) => (o.u ? o.u.mouths : [])), ...D.road.L.filter((o) => !o.sew || !D.L.some((t) => t.u && t.u.mouths.some((w) => w.m === o.m)))]) { // sous chaque bouche : l'échelle, et le jour
    if (!In.has(K(m.x, m.y))) continue; const X = underX(m.x, LAYER) * 2, Z = m.y * 2, d = D4.find(([a, b]) => !D.at.get(K(m.x + a, m.y + b))) || D4[0], g = y(X, Z), yaw = Math.atan2(-d[0], -d[1]), lx = X + d[0] * 0.78, lz = Z + d[1] * 0.78, tx = Math.cos(yaw), tz = -Math.sin(yaw), T = 3.3;
    for (const e of [-0.25, 0.25]) put(iron, lx + tx * e, g + T / 2, lz + tz * e, 0, yaw, 0, 0.06, T, 0.06); for (let i = 0.28; i < T; i += 0.31) put(iron, lx, g + i, lz, 0, yaw, 0, 0.5, 0.045, 0.045);
    if (mouthShut(s, m)) { asset('rubble_pile', X, g, Z, 1, 0.8); continue; } const r = ray(), mt = new THREE.MeshBasicMaterial({ color: 0xcfdcea, map: r.t, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), o = new THREE.Mesh(r.g, mt); o.position.set(X - ox, g, Z - oz); o.renderOrder = 3; G.o.add(o); G.day.push(mt); const fl = new THREE.Mesh(fall(), waterMat.fall()); fl.position.set(X - ox, g, Z - oz); fl.visible = false; fl.renderOrder = 2; G.o.add(fl); G.falls.push(fl); // sous la pluie, un filet tombe de la grille
  }
  for (const t of D.L) { const u = t.u; if (!u) continue;
    for (const [lx, ly] of u.plan.lamps) { if (!In.has(K(lx, ly))) continue; const X = underX(lx, LAYER) * 2, Z = ly * 2, g = y(X, Z) + 2.35; put(iron, X, g + 0.5, Z, 0, 0, 0, 0.025, 0.8, 0.025); put(iron, X, g + 0.14, Z, 0, 0.4, 0, 0.24, 0.05, 0.24); put(iron, X, g - 0.17, Z, 0, 0.4, 0, 0.24, 0.05, 0.24); put(glow, X, g - 0.01, Z, 0, 0.4, 0, 0.16, 0.26, 0.16); fire(X, g - 0.08, Z, 0.16); }
    for (const [bx, by] of u.plan.nooks) { // une paillasse et sa couverture
      if (!In.has(K(bx, by))) continue; const X = underX(bx, LAYER) * 2, Z = by * 2, g = y(X, Z), j = rnd(bx, by, 71), yaw = (j - 0.5) * 0.3; put(straw, X, g + 0.05, Z, 0, yaw, 0, 0.86, 0.13, 1.76); put(straw, X, g + 0.09, Z + 0.62, 0.05, yaw + 0.1, 0, 0.66, 0.14, 0.36); put(rag, X + 0.04, g + 0.115, Z - 0.34, 0, yaw + (j - 0.5) * 0.25, 0, 0.92, 0.05, 0.9);
    }
    for (const o of u.stuff) if (In.has(K(o.x, o.y))) { const X = underX(o.x, LAYER) * 2, Z = o.y * 2; asset(o.kind, X, y(X, Z), Z, o.rot); }
  }
  for (const o of D.road.stuff) if (In.has(K(o.x, o.y))) { const X = underX(o.x, LAYER) * 2, Z = o.y * 2; asset(o.kind, X, y(X, Z), Z, o.rot); }
  for (const c of D.road.necks) if (mouthShut(s, c) && In.has(K(c.x, c.y))) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (D.neck.get(K(c.x + i, c.y + j)) === c.m) { const X = underX(c.x + i, LAYER) * 2, Z = (c.y + j) * 2; asset('rubble_pile', X, y(X, Z), Z, i * 2 + j, 1.35); } // le col fermé par des pierres
  const lum = { roughness: 0.9, emissiveIntensity: 0.6 };
  inst(G, box, onWall('pier', { color: 0x6f6a60, emissive: 0x1a1815, ...lum }), pier); inst(G, box, std('iron', { color: 0x3a322c, roughness: 0.8, metalness: 0.1, emissive: 0x14100c, emissiveIntensity: 0.8 }), iron); inst(G, box, std('glow', { color: 0xffc06a, emissive: 0xffa040, emissiveIntensity: 2.4 }), glow);
  inst(G, box, std('straw', { color: 0x74674a, emissive: 0x17130a, ...lum }), straw, true); inst(G, box, std('rag', { color: 0x453b34, emissive: 0x0f0c0a, ...lum }), rag, true);
}
