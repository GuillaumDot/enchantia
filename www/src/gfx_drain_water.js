// www/src/gfx_drain_water.js — L'eau des égouts à l'écran (Three), pour gfx_drain.js : elle montre ce que drain_water.js calcule. Chaque case de brique
// a sa dalle d'eau, cachée sous le sol tant qu'elle est à sec ; ses coins prennent la hauteur des cases mouillées qui les touchent : la nappe est d'un
// seul tenant, elle monte dans la rigole, gagne les quais à la crue et s'en retire en laissant des flaques. Les hauteurs se relisent à chaque minute de
// jeu et glissent de l'une à l'autre. Le dessin de l'eau file dans le sens du courant, plus vite quand le niveau monte ; sous la pluie, un filet tombe
// de chaque bouche (gfx_drain_kit.js : waterMat.fall).
//   drainWaterMesh(s, cells, ox, oz) -> { m, W, tgt, rev, live } ou null : la nappe du carré      stepDrainWaterGfx(s, A, p, dt) : à chaque image
import * as THREE from '../vendor/three.module.min.js';
import { underX } from './under.js';
import { DK } from './drain_plan.js';
import { LAYER, drainUnit } from './drain_map.js';
import { DWATER, drainDepth, flowOf, levelOf } from './drain_water.js';
import { waterMat } from './gfx_drain_kit.js';

const FLOOR = 4, HIDE = 0.12, C4 = [[-1, -1], [-1, 1], [1, 1], [1, -1]], TRI = [0, 1, 2, 0, 2, 3], C6 = TRI.map((i) => C4[i]), H = [0, 0, 0, 0], PER = 3; // FLOOR : le quai (drain_map.floor) ; PER : carrés relus par image
const bedY = (k) => FLOOR + (k === DK.run ? -DWATER.quay : k === DK.pool ? -DWATER.pool : k === DK.nook ? DWATER.nook : 0);

export function drainWaterMesh(s, cells, ox, oz) {
  const W = cells.filter((c) => c[2] < DK.old); if (!W.length) return null; const pos = new Float32Array(W.length * 18), uv = new Float32Array(W.length * 12), nor = new Float32Array(W.length * 18), way = new Map();
  W.forEach(([sx, y], n) => {
    const X = underX(sx, LAYER), U = drainUnit.at(s, X, y), id = U ? U.id : -1, F = way.get(id) || way.set(id, U ? flowOf(s, U) : { ax: 0, dir: 1 }).get(id);
    C6.forEach(([i, j], v) => { const px = X * 2 + i, pz = y * 2 + j, o = n * 18 + v * 3; pos[o] = px - ox; pos[o + 1] = FLOOR - 2; pos[o + 2] = pz - oz; nor[o + 1] = 1; uv[n * 12 + v * 2] = (F.ax ? pz : px) * F.dir / 3; uv[n * 12 + v * 2 + 1] = (F.ax ? px : pz) / 3; }); // u : le long du collecteur, vers l'aval
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const m = new THREE.Mesh(g, waterMat()); m.userData.own = true; m.renderOrder = 1; m.frustumCulled = false; return { m, W, tgt: new Float32Array(W.length * 6), rev: -1, live: 0 };
}

// Les hauteurs que la nappe w doit prendre. E : cases déjà lues à cette minute (clé -> [sol, eau] ou null).
function aim(s, w, E) {
  const at = (sx, y) => { const k = sx * 8192 + y; let v = E.get(k); if (v === undefined) { const X = underX(sx, LAYER), U = drainUnit.at(s, X, y), kind = U && U.plan.at.get(((sx & 0xffff) << 16 | (y & 0xffff)) >>> 0); v = kind ? [bedY(kind), drainDepth(s, X, y)] : null; E.set(k, v); } return v; };
  w.W.forEach(([sx, y], n) => {
    const me = at(sx, y); C4.forEach(([i, j], v) => { let sum = 0, wet = 0, low = FLOOR; for (const c of [me, at(sx + i, y), at(sx, y + j), at(sx + i, y + j)]) { if (!c) continue; low = Math.min(low, c[0]); if (c[1] > 0) { sum += c[0] + c[1]; wet++; } } H[v] = wet ? sum / wet : low - HIDE; });
    for (let v = 0; v < 6; v++) w.tgt[n * 6 + v] = H[TRI[v]];
  });
}

export function stepDrainWaterGfx(s, A, p, dt) {
  const rev = flowOf.rev(s), a = 1 - Math.exp(-dt * 2.2), E = new Map(); let left = PER; const U = drainUnit.at(s, p.gridX, p.gridY), lvl = U ? levelOf(s, U.id) : 0.2, rain = U ? flowOf(s, U).rain : DWATER.rain[s.weather | 0] || 0;
  for (const G of A.m.values()) {
    const w = G.wat; if (w) { const P = w.m.geometry.attributes.position, first = w.rev < 0; if (w.rev !== rev && (first || left-- > 0)) { aim(s, w, E); w.rev = rev; w.live = 150; }
      if (w.rev >= 0 && (w.live > 0 || first)) { w.live--; const q = P.array; for (let i = 0; i < w.tgt.length; i++) { const o = i * 3 + 1; q[o] = first ? w.tgt[i] : q[o] + (w.tgt[i] - q[o]) * a; } P.needsUpdate = true; } }
    for (const f of G.falls || []) f.visible = rain > 0.01;
  }
  A.wt = (A.wt || 0) + dt * (0.1 + 0.45 * Math.min(1.2, lvl)); waterMat().map.offset.set(-A.wt, Math.sin(A.t * 0.4) * 0.03); // offset qui baisse : le dessin part vers l'aval
  const F = waterMat.fall(); F.opacity = Math.min(0.75, 0.3 + rain); F.map.offset.y += dt * 1.7;
}
