// www/src/gfx_bridge_kit.js — Pièces des ponts selon leur genre (rendu) : pierres de gué, passerelle, pont de bois (lames, longerons,
// pieux, garde-corps), pont de pierre (voûte de claveaux, piles, parapet, dallage), assemblées de petites pièces posées le long de
// l'axe du plan (bridge_plan.js), d'une rive à l'autre : jamais un modèle étiré, et la même règle donne un ouvrage à chaque portée.
// Quatre maillages instanciés pour toute l'île (bois, pierre, pieux, pierres de gué), agrandis au besoin.
import * as THREE from '../vendor/three.module.min.js';
import { BRIDGE, bridgeAt } from './bridge_plan.js';
import { reliefCell } from './relief.js';
import { STRAIT } from './strait.js';
import { getCell } from './grid.js';

const C = 2, R = {}, _o = new THREE.Object3D(), _c = new THREE.Color();
const WOOD = [0x6b5a45, 0x5f4f3c, 0x75644e, 0x574838, 0x7d6a52], ROCK = [0x7c766a, 0x6e695f, 0x89826f, 0x625e55, 0x7a7262]; // bois gris-brun patiné, pierre du pays : une teinte par pièce
export const KIT = Object.freeze({ BOARD: 0.4, POST: 1.7, PILE: 3.2, RAIL: 0.95, LEAD: 0.36, SLAB: 0.8, ARCH: 7, SPAN: 14 }); // pas des lames, des poteaux, des pieux, hauteur de lisse (m) ; LEAD : recul des têtes (cases) ; portée d'une arche (m), d'une arche du Grand Pont (SPAN)
export const hash = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

const GEO = {
  wood: () => new THREE.BoxGeometry(1, 1, 1), rock: () => new THREE.BoxGeometry(1, 1, 1),
  pile: () => new THREE.CylinderGeometry(0.11, 0.13, 1, 6).translate(0, -0.5, 0), step: () => new THREE.CylinderGeometry(0.93, 1.08, 1, 7).translate(0, -0.5, 0)
};
function pool(ctx, k, n) { // maillage du genre k, avec de la place pour n pièces de plus
  const P = ctx.kit || (ctx.kit = {}), old = P[k]; if (old && old.count + n <= old.instanceMatrix.count) return old;
  const cap = Math.max(256, Math.ceil(((old ? old.count : 0) + n) * 1.5)), geo = old ? old.geometry : GEO[k](), mat = old ? old.material : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: k === 'rock' || k === 'step' ? 1 : 0.93, flatShading: k === 'step' });
  const im = new THREE.InstancedMesh(geo, mat, cap); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.userData = { vr: 0 }; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  if (old) { im.instanceMatrix.array.set(old.instanceMatrix.array.subarray(0, old.count * 16)); im.instanceColor.array.set(old.instanceColor.array.subarray(0, old.count * 3)); im.count = old.count; if (ctx.scene.remove) ctx.scene.remove(old); old.dispose && old.dispose(); }
  ctx.scene.add(im); return (P[k] = im);
}
export function piece(ctx, k, x, y, z, w, h, l, yaw, pitch, tint) { // une pièce : centre (m), tailles, cap, inclinaison ; pieux et pierres : y = leur dessus
  if (getCell.fell(ctx.grid, Math.round(x / C), Math.round(z / C))) { if (k !== 'pile') return; const cut = Math.min(h * 0.45, 0.7 + tint * 0.9); y -= cut; h -= cut; } // tablier tombé : il ne reste que des pieux rompus
  const im = pool(ctx, k, 1); _o.position.set(x, y, z); _o.rotation.set(pitch, yaw, 0, 'YXZ'); _o.scale.set(w, h, l); _o.updateMatrix();
  im.setMatrixAt(im.count, _o.matrix); im.setColorAt(im.count++, _c.setHex((k === 'rock' || k === 'step' ? ROCK : WOOD)[(tint * 5) | 0]).multiplyScalar(0.86 + ((tint * 37) % 1) * 0.26)); im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true;
}

bridgeKit.clear = (ctx) => { for (const k in ctx.kit || {}) ctx.kit[k].count = 0; for (const a of ctx.bridgeWood || []) if (a.removeFromParent) a.removeFromParent(); ctx.bridgeWood = []; }; // tout se repose (gfx_bridge.js)

// Repère d'un ouvrage : at(u, d) = point à u cases de la première rive, à d cases de l'axe ; top(u) = hauteur du tablier (relief.js).
function frame(grid, b) {
  const L = b.line, n = L.length >> 1, F = { len: b.len, water: 1e9, bed: 1e9 };
  F.at = (u, d) => {
    let i = 0, v = u; for (; i < n - 2; i++) { const l = Math.hypot(L[i * 2 + 2] - L[i * 2], L[i * 2 + 3] - L[i * 2 + 1]); if (v <= l) break; v -= l; }
    const ex = L[i * 2 + 2] - L[i * 2], ey = L[i * 2 + 3] - L[i * 2 + 1], l = Math.hypot(ex, ey) || 1; return { x: L[i * 2] + ex * v / l - ey / l * d, y: L[i * 2 + 1] + ey * v / l + ex / l * d, yaw: Math.atan2(ex, ey) };
  };
  for (let i = 0; i < b.cells.length; i += 2) { reliefCell(grid, b.cells[i], b.cells[i + 1], R); if (R.water < F.water) F.water = R.water; if (R.ground < F.bed) F.bed = R.ground; }
  F.top = (u) => { const s = Math.max(0, Math.min(1, u / b.len)), p = F.at(u, 0); reliefCell(grid, Math.round(p.x), Math.round(p.y), R); const wl = R.water; return reliefCell.deck(grid, b, s, wl === wl ? wl : F.water); };
  F.wetSide = (u, d) => { const p = F.at(u, d); return bridgeAt.open(Math.round(p.x), Math.round(p.y)); }; // eau au-delà du bord : garde-corps
  return F;
}

function rails(ctx, b, F, u0, u1, sides, stone) { // garde-corps (poteaux et deux lisses) ou parapet, seulement au-dessus de l'eau
  const step = (stone ? 1 : KIT.POST) / C, m = Math.max(1, Math.round((u1 - u0) / step));
  for (const e of sides) {
    const d = e > 0 ? b.hr - 0.04 : -(b.hl - 0.04), ok = []; for (let i = 0; i <= m; i++) { const u = u0 + (u1 - u0) * i / m; ok.push(F.wetSide(u, d + e * 0.55) || i === 0 || i === m); }
    for (let i = 0; i <= m; i++) {
      const u = u0 + (u1 - u0) * i / m, p = F.at(u, d), y = F.top(u), h = hash(p.x * 9, p.y * 9, 21), last = i === m || !ok[i + 1];
      if (!ok[i]) continue; const end = i === 0 || i === m || !ok[i - 1] || last;
      if (stone) { if (end) { piece(ctx, 'rock', p.x * C, y + 0.42, p.y * C, 0.5, 1.15, 0.5, p.yaw, 0, h); piece(ctx, 'rock', p.x * C, y + 1.04, p.y * C, 0.62, 0.12, 0.62, p.yaw, 0, h * 0.7); } }
      else piece(ctx, 'wood', p.x * C, y + KIT.RAIL / 2 - 0.12, p.y * C, 0.12, KIT.RAIL + 0.24, 0.12, p.yaw, (h - 0.5) * 0.05, h);
      if (last) continue;
      const q = F.at(u0 + (u1 - u0) * (i + 1) / m, d), Y = F.top(u0 + (u1 - u0) * (i + 1) / m), dx = (q.x - p.x) * C, dz = (q.y - p.y) * C, l = Math.hypot(dx, dz, Y - y), yaw = Math.atan2(dx, dz), pit = -Math.asin((Y - y) / l), mx = p.x * C + dx / 2, mz = p.y * C + dz / 2, my = (y + Y) / 2;
      if (stone) { piece(ctx, 'rock', mx, my + 0.3, mz, 0.32, 0.72, l * 1.01, yaw, pit, h); piece(ctx, 'rock', mx, my + 0.7, mz, 0.42, 0.1, l * 1.01, yaw, pit, (h * 3.7) % 1); }
      else { piece(ctx, 'wood', mx, my + KIT.RAIL, mz, 0.13, 0.08, l + 0.1, yaw, pit, (h * 3.7) % 1); piece(ctx, 'wood', mx, my + KIT.RAIL * 0.5, mz, 0.07, 0.07, l, yaw, pit, (h * 5.3) % 1); }
    }
  }
}

function wood(ctx, b, F, u0, u1) {
  const W = (b.hl + b.hr) * C, mid = (b.hr - b.hl) / 2, n = Math.max(3, Math.round((u1 - u0) * C / KIT.BOARD)), st = (u1 - u0) / n;
  for (let i = 0; i < n; i++) { // lames en travers, un peu inégales
    const u = u0 + (i + 0.5) * st, p = F.at(u, mid), h = hash(p.x * 16, p.y * 16, 3), pit = -Math.atan((F.top(u + st / 2) - F.top(u - st / 2)) / (st * C));
    piece(ctx, 'wood', p.x * C, F.top(u) - 0.05 - h * 0.02, p.y * C, W + (h - 0.5) * 0.12, 0.08, st * C - 0.03, p.yaw + (h - 0.5) * 0.03, pit, h);
  }
  const m = Math.max(1, Math.round((u1 - u0) * C / KIT.PILE)), D = W > 4.4 ? [-b.hl + 0.1, mid, b.hr - 0.1] : [-b.hl + 0.1, b.hr - 0.1];
  for (let i = 0; i <= m; i++) {
    const u = u0 + (u1 - u0) * i / m, y = F.top(u);
    for (const d of D) {
      const p = F.at(u, d), h = hash(p.x * 7, p.y * 7, 5); reliefCell(ctx.grid, Math.round(p.x), Math.round(p.y), R);
      piece(ctx, 'pile', p.x * C, y - 0.08, p.y * C, 1.15, Math.max(0.5, y - Math.min(R.ground, F.bed) + 0.4), 1.15, h, 0, h); // pieu, du tablier au lit
      if (i === m) continue; const v = u0 + (u1 - u0) * (i + 1) / m, q = F.at(v, d), Y = F.top(v), dx = (q.x - p.x) * C, dz = (q.y - p.y) * C, l = Math.hypot(dx, dz, Y - y);
      piece(ctx, 'wood', p.x * C + dx / 2, (y + Y) / 2 - 0.19, p.y * C + dz / 2, 0.16, 0.2, l, Math.atan2(dx, dz), -Math.asin((Y - y) / l), (h * 7) % 1); // longeron
    }
    const p = F.at(u, mid); piece(ctx, 'wood', p.x * C, y - 0.3, p.y * C, W, 0.16, 0.18, p.yaw, 0, hash(i, b.id, 9)); // chapeau de la palée
  }
}

function vault(ctx, b, F, a, c, half, base, rise, N, q) { // une arche au point c : N claveaux, q tranches de tympan jusque sous le dallage
  const W = (b.hl + b.hr) * C, mid = (b.hr - b.hl) / 2;
  const arc = (v) => rise * Math.sqrt(Math.max(0, 1 - (v / half) ** 2)); // voûte surbaissée
  for (let i = 0; i < N; i++) { const t = Math.PI * (i + 0.5) / N, v = -Math.cos(t) * half, y = Math.sin(t) * rise, p = F.at(c + v / C, mid), tx = Math.sin(t) * half, ty = Math.cos(t) * rise; piece(ctx, 'rock', p.x * C, base + y + 0.1, p.y * C, W, 0.3, Math.hypot(tx, ty) * Math.PI / N + 0.04, p.yaw, -Math.atan2(ty, tx), hash(i, a, b.id)); } // claveaux
  for (let i = 0; i < q; i++) { const v = ((i + 0.5) / q * 2 - 1) * half, y0 = base + arc(v), y1 = F.top(c + v / C) - 0.2, p = F.at(c + v / C, mid); if (y1 - y0 > 0.05) piece(ctx, 'rock', p.x * C, (y0 + y1) / 2, p.y * C, W - 0.08, y1 - y0, half * 2 / q + 0.01, p.yaw, 0, hash(i, a, 31)); } // tympans
}

function stone(ctx, b, F, u0, u1) {
  const W = (b.hl + b.hr) * C, mid = (b.hr - b.hl) / 2, Lm = (u1 - u0) * C, n = Math.max(1, Math.round(Lm / KIT.ARCH)), pier = n > 1 ? 0.9 : 0.6, base = F.water - 0.12, low = F.bed - 0.4;
  const rows = Math.max(3, Math.round(Lm / KIT.SLAB)), st = (u1 - u0) / rows;
  for (let i = 0; i < rows; i++) { // dallage en rangs décalés
    const u = u0 + (i + 0.5) * st, pit = -Math.atan((F.top(u + st / 2) - F.top(u - st / 2)) / (st * C)), k = 2 + (i & 1), y = F.top(u);
    for (let j = 0; j < k; j++) { const p = F.at(u, mid + ((j + 0.5) / k - 0.5) * W / C), h = hash(p.x * 16, p.y * 16, 11); piece(ctx, 'rock', p.x * C, y - 0.13 - h * 0.012, p.y * C, W / k - 0.02, 0.22, st * C - 0.02, p.yaw, pit, h); }
  }
  for (let a = 0; a < n; a++) {
    const c = u0 + (u1 - u0) * (a + 0.5) / n, half = (Lm / n - pier) / 2, rise = Math.max(0.12, F.top(c) - 0.42 - base);
    vault(ctx, b, F, a, c, half, base, rise, Math.max(7, Math.round(half * 3) | 1), Math.max(4, Math.round(half * 4)));
  }
  for (let a = 0; a <= n; a++) { const u = u0 + (u1 - u0) * a / n, p = F.at(u, mid), y = F.top(u) - 0.2; piece(ctx, 'rock', p.x * C, (y + low) / 2, p.y * C, W + 0.16, y - low, pier, p.yaw, 0, hash(a, b.id, 41)); } // culées et piles
}

function monument(ctx, b, F) { // le Grand Pont : hautes arches de 14 m sur des piles à éperons, tablier de grandes dalles, parapet plein à pilastres ; la chaussée du fort, en deçà, est au sol (settle_strait.js) : le dallage la recouvre de deux cases, là où elle plonge vers l'eau
  const u0 = b.bank - 1.8, u1 = b.len - KIT.LEAD, W = (b.hl + b.hr) * C, Lm = (u1 - u0) * C, n = Math.max(1, Math.round(Lm / KIT.SPAN)), low = F.bed - 0.6, base = F.water - 0.12, rows = Math.round(Lm / 2.4), st = (u1 - u0) / rows, X = b.x0 * C, Z = (u) => F.at(u, 0).y * C;
  const slope = (u, e) => -Math.atan((F.top(u + e) - F.top(u - e)) / (2 * e * C)), yaw = F.at(0, 0).yaw;
  for (let i = 0; i < rows; i++) { const u = u0 + (i + 0.5) * st, k = 3 + (i & 1), y = F.top(u) + 0.07 * Math.min(1, Math.max(0, (b.bank + 7 - u) / 3)), pit = slope(u, st / 2); for (let j = 0; j < k; j++) { const h = hash(i, j, 11); piece(ctx, 'rock', X + ((j + 0.5) / k - 0.5) * W, y - 0.15 - h * 0.014, Z(u), W / k - 0.03, 0.26, st * C - 0.03, yaw, pit, h); } }
  for (let a = 0; a < n; a++) { const c = u0 + (u1 - u0) * (a + 0.5) / n, half = (Lm / n - 2.4) / 2, crown = F.top(c) - 0.75, foot = Math.max(base, crown - half); vault(ctx, b, F, a, c, half, foot, Math.max(0.12, crown - foot), 11, 10); }
  for (let a = 0; a <= n; a++) {
    const u = u0 + (u1 - u0) * a / n, y = F.top(u), z = Z(u), h = hash(a, b.id, 41); piece(ctx, 'rock', X, (y - 0.25 + low) / 2, z, W + 0.2, y - 0.25 - low, 2.4, yaw, 0, h);
    for (const e of [1, -1]) {
      const x = X + e * (W / 2 + 0.1), t = low + Math.max(1.4, (y - low) * 0.62); // éperon tourné vers le courant, coiffé d'une dalle ; pilastre et son chapeau au-dessus du parapet
      piece(ctx, 'rock', x, (t + low) / 2, z, 1.7, t - low, 1.7, yaw + Math.PI / 4, 0, (h * 3.1) % 1); piece(ctx, 'rock', x, t + 0.1, z, 1.9, 0.22, 1.9, yaw + Math.PI / 4, 0, (h * 5.7) % 1);
      const px = X + e * (W / 2 - 0.3); piece(ctx, 'rock', px, y + 0.65, z, 0.95, 1.8, 0.95, yaw, 0, (h * 7.3) % 1); piece(ctx, 'rock', px, y + 1.62, z, 1.2, 0.2, 1.2, yaw, 0, (h * 2.3) % 1);
    }
  }
  const m = n * 4, w = (u1 - u0) / m; for (let i = 0; i < m; i++) { const u = u0 + (i + 0.5) * w, y = F.top(u), z = Z(u), pit = slope(u, w / 2); for (const e of [1, -1]) { const x = X + e * (W / 2 - 0.3), h = hash(i, e, 43); piece(ctx, 'rock', x, y + 0.4, z, 0.5, 1.05, w * C * 1.01, yaw, pit, h); piece(ctx, 'rock', x, y + 0.98, z, 0.66, 0.14, w * C * 1.01, yaw, pit, (h * 3.7) % 1); } }
}

function steps(ctx, b, F) { // gué : pierres plates à hauteur de marche, une foulée entre deux
  const n = Math.max(2, Math.round((b.len - 0.5) * C / 0.95));
  for (let i = 0; i < n; i++) { const u = 0.25 + (b.len - 0.5) * (i + 0.5) / n, p = F.at(u, (i & 1 ? 1 : -1) * 0.09), h = hash(p.x * 16, p.y * 16, 13), y = F.top(u) - 0.01 - h * 0.03; piece(ctx, 'step', p.x * C, y, p.y * C, 0.42 + h * 0.13, y - F.bed + 0.15, 0.4 + ((h * 7) % 1) * 0.12, h * 6.28, 0, h); }
}

export function bridgeKit(ctx, b, place) { // pose l'ouvrage b ; rend (x, y) => la case est-elle sous son tablier ?
  const F = frame(ctx.grid, b), u0 = KIT.LEAD, u1 = b.len - (b.end ? -0.45 : KIT.LEAD), o = { s: 0, d: 0 }, n = b.span;
  if (b.type === BRIDGE.GRAND) { monument(ctx, b, F); return (x, y) => Math.abs(x - b.x0) <= STRAIT.HALF && bridgeAt.grand(x, y) === b; }
  if (b.type === BRIDGE.STONES) steps(ctx, b, F);
  else if (b.type === BRIDGE.STONE) { stone(ctx, b, F, u0, u1); rails(ctx, b, F, u0, u1, [1, -1], 1); }
  else if (b.type === BRIDGE.PLANK && b.w === 1 && !b.end && place) { // passerelle : le modèle à sa taille, un module tous les 2 m, retourné une fois sur deux (il a un trou de planches), les pieux dessous
    const m = Math.max(2, Math.round((u1 - u0) * C / 2) - 1), e = 2 / C; for (let i = 0; i < m; i++) { const u = u0 + e + (u1 - u0 - 2 * e) * i / (m - 1), p = F.at(u, 0), a = !getCell.fell(ctx.grid, Math.round(p.x), Math.round(p.y)) && place('bridge_wood', p.x, p.y, p.yaw + (i & 1 ? Math.PI : 0), 1, 1); if (a) { a.position.y = F.top(u) - 0.36 - (i & 1) * 0.012; (ctx.bridgeWood || (ctx.bridgeWood = [])).push(a); } }
    for (let i = 0; i <= n; i += 2) { const u = u0 + (u1 - u0) * i / Math.max(1, n), y = F.top(u); for (const d of [-0.42, 0.42]) { const p = F.at(u, d); piece(ctx, 'pile', p.x * C, y - 0.1, p.y * C, 1, Math.max(0.5, y - F.bed + 0.4), 1, 0, 0, hash(i, b.id, 7)); } }
  } else { wood(ctx, b, F, u0, u1); rails(ctx, b, F, u0, u1, b.type === BRIDGE.PLANK ? [hash(b.x0, b.y0, 1) < 0.5 ? 1 : -1] : [1, -1], 0); }
  return (x, y) => { bridgeAt.along(b, x, y, o); return o.s * b.len > 0.3 && o.s * b.len < b.len + (b.end ? 0.6 : -0.3) && o.d > -b.hl - 0.12 && o.d < b.hr + 0.12; };
}
