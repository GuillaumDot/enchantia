// www/src/gfx_bridge.js — Ponts (Three) : une route qui coupe l'eau naturelle (relief.js : on marche plus haut que l'eau) porte un
// tablier. Une suite de travées encadrée de terre le long de la route = des tabliers bridge_wood posés à hauteur de marche ; toute
// case de pont que ce tablier ne couvre pas (route qui finit dans l'eau d'un port, chaussée en escalier sur une diagonale, élargie
// au bord) reçoit son plancher : on ne marche plus jamais sur un pont invisible. Dans un bourg, la route sur l'eau est un quai plein.
import * as THREE from '../vendor/three.module.min.js';
import { ROADS } from './settlement.js';
import { reliefCell } from './relief.js';

const C = 2, DECK_TOP = 0.36, BW = 2.05, R = {}, CAP = 768, FLOOD = 400; // dessus du tablier de bridge_wood, largeur du modèle (m) ; planchers au plus
const K = (x, y) => (x + 4096) * 8192 + (y + 4096);
const span = (g, x, y) => { reliefCell(g, x, y, R); return R.water === R.water && R.walk > R.water + 0.1; };
const _o = new THREE.Object3D();

const WOOD = [0x6b5a45, 0x5f4f3c, 0x75644e, 0x574838, 0x7d6a52], _c = new THREE.Color(); // bois gris-brun patiné, une teinte par lame
function boards(ctx) { // planchers : lames et pieux, deux maillages instanciés pour toute l'île
  if (ctx.deck) return ctx.deck;
  const mk = (geo, mat, n) => { const im = new THREE.InstancedMesh(geo, mat, n); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.userData = { vr: 0 }; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); ctx.scene.add(im); return im; };
  const im = mk(new THREE.BoxGeometry(C * 1.02, 0.09, C / 5 - 0.035), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), CAP * 5);
  const pile = mk(new THREE.CylinderGeometry(0.11, 0.13, 1, 6).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), CAP);
  return (ctx.deck = { im, pile, set: new Set(), count: 0 });
}
function plank(ctx, x, y, rot) { // une case de pont : 5 lames en travers du passage, à hauteur de marche ; pieu dans l'eau au bord
  const D = boards(ctx), k = K(x, y), g = ctx.grid; if (D.set.has(k) || D.count >= CAP) return 0;
  D.set.add(k); D.count++; reliefCell(g, x, y, R); const top = R.walk - 0.04, wl = R.water, q = Math.round(rot / (Math.PI / 2)) * (Math.PI / 2); // calé sur la case : les planchers voisins se jointent
  for (let b = 0; b < 5; b++) {
    const h = hash(x, y, b), off = (b - 2) * C / 5, cz = Math.cos(q), sz = Math.sin(q);
    _o.position.set(x * C + off * sz, top - 0.045 - h * 0.025, y * C + off * cz); _o.rotation.set(0, q + (h - 0.5) * 0.05, 0); _o.scale.set(1, 1, 1); _o.updateMatrix();
    D.im.setMatrixAt(D.im.count, _o.matrix); D.im.setColorAt(D.im.count++, _c.setHex(WOOD[(h * 5) | 0]).multiplyScalar(0.9 + h * 0.2));
  }
  D.im.instanceMatrix.needsUpdate = D.im.instanceColor.needsUpdate = true;
  const edge = !span(g, x + 1, y) || !span(g, x - 1, y) || !span(g, x, y + 1) || !span(g, x, y - 1);
  if (edge && hash(x, y, 7) < 0.6 && wl === wl) { // pieux de bord, plantés dans le lit
    _o.position.set(x * C + (hash(x, y, 8) - 0.5) * 1.4, top - 0.06, y * C + (hash(x, y, 9) - 0.5) * 1.4); _o.rotation.set(0, 0, 0); _o.scale.set(1, top - wl + 0.9, 1); _o.updateMatrix();
    D.pile.setMatrixAt(D.pile.count, _o.matrix); D.pile.setColorAt(D.pile.count++, _c.setHex(0x4a3c2e)); D.pile.instanceMatrix.needsUpdate = D.pile.instanceColor.needsUpdate = true;
  }
  return 1;
}
const hash = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
let NEAR = null; // case -> route à 3 cases au plus (première venue) : un plancher ne déborde pas sur le pont d'une autre route
function nearRoads() {
  if (NEAR) return NEAR; NEAR = new Map();
  ROADS.forEach((r, ri) => { const c = r.cells; for (let k = 0; k < c.length; k += 2) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const key = K(c[k] + dx, c[k + 1] + dy); if (!NEAR.has(key)) NEAR.set(key, ri * 65536 + (k >> 1)); } }); // route, rang de la case
  return NEAR;
}
// Cases de pont reliées à la traversée (8-voisines), à 3 cases de ses cases de route, hors du tablier dessiné (inDeck) : un plancher
// chacune. Plus loin (route qui finit dans le port, sentier d'un lieu sur l'eau), sweep s'en charge.
function floorRest(ctx, ri, c, i, j, rot, inDeck) {
  const g = ctx.grid, own = new Set(), seen = new Set(), q = [];
  for (let k = Math.max(0, i - 1); k <= Math.min(c.length / 2 - 1, j); k++) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) own.add(K(c[k * 2] + dx, c[k * 2 + 1] + dy));
  const ok = (x, y, key) => !seen.has(key) && own.has(key) && span(g, x, y);
  for (let k = i; k < j; k++) { const x = c[k * 2], y = c[k * 2 + 1], key = K(x, y); if (ok(x, y, key)) { seen.add(key); q.push(x, y); } }
  for (let h = 0; h < q.length && seen.size < FLOOD; h += 2) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = q[h] + dx, y = q[h + 1] + dy, key = K(x, y); if (ok(x, y, key)) { seen.add(key); q.push(x, y); } // jusqu'au quai du port
  }
  let n = 0; for (let h = 0; h < q.length; h += 2) if (!inDeck(q[h], q[h + 1])) n += plank(ctx, q[h], q[h + 1], rot);
  return n;
}

// Cases de pont loin des grandes routes (sentier d'un lieu, rue d'un port, bout de route dans l'eau) : planchers, par blocs de 8 x 8
// autour du joueur (6 blocs neufs au plus par passage) ; une case qui attend l'autre rive d'une traversée est reprise ensuite.
function sweep(ctx, cx, cy) {
  const S = ctx.deckScan || (ctx.deckScan = new Set()), NR = nearRoads(), g = ctx.grid, X = Math.floor(cx / 8), Y = Math.floor(cy / 8), W = ctx.deckWait || []; let n = 0, b = 0;
  for (let by = Y - 3; by <= Y + 3; by++) for (let bx = X - 3; bx <= X + 3; bx++) {
    const k = K(bx, by); if (b >= 6 || S.has(k)) continue; S.add(k); b++;
    for (let y = by * 8; y < by * 8 + 8; y++) for (let x = bx * 8; x < bx * 8 + 8; x++) if (span(g, x, y)) W.push(x, y);
  }
  const W2 = []; // près d'une grande route : seulement quand sa traversée est réglée (terre, ou tablier posé), hors des tabliers
  for (let h = 0; h < W.length; h += 2) {
    const x = W[h], y = W[h + 1], v = NR.get(K(x, y)), st = v === undefined ? 1 : ctx.bridgeScan[v >> 16][v & 65535];
    if (st === 0 || st === 2) { W2.push(x, y); continue; }
    if (!(ctx.deckRects || []).some((f) => f(x, y))) n += plank(ctx, x, y, span(g, x - 1, y) || span(g, x + 1, y) ? Math.PI / 2 : 0);
  }
  ctx.deckWait = W2; return n;
}

const no = () => false;
// Traversée encadrée de terre (rangs i..j-1 de la route c) : tablier bridge_wood en travées de 4 m (pas un seul modèle étiré), aussi
// large que la chaussée mais jamais au-dessus d'une case d'eau où l'on ne marche pas (on le rétrécit, sinon pas de tablier : null).
function deck(ctx, c, i, j, place) {
  const g = ctx.grid, x0 = c[i * 2 - 2], y0 = c[i * 2 - 1], x1 = c[j * 2], y1 = c[j * 2 + 1], len = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / len, dy = (y1 - y0) / len, ux = dy, uy = -dx;
  const k0 = (i + j) >> 1, mx = c[k0 * 2], my = c[k0 * 2 + 1];
  let wp = 0, wn = 0, hy = 0; while (wp < 2 && span(g, Math.round(mx + ux * (wp + 1)), Math.round(my + uy * (wp + 1)))) wp++; while (wn < 2 && span(g, Math.round(mx - ux * (wn + 1)), Math.round(my - uy * (wn + 1)))) wn++;
  const inside = (x, y) => { const rx = x - x0, ry = y - y0, t = rx * dx + ry * dy, w = rx * ux + ry * uy; return t >= -0.3 && t <= len + 0.3 && w >= -wn - 0.45 && w <= wp + 0.45; };
  const wet = () => { // une case d'eau sous le tablier : on la verrait praticable
    for (let y = Math.floor(Math.min(y0, y1)) - 3; y <= Math.max(y0, y1) + 3; y++) for (let x = Math.floor(Math.min(x0, x1)) - 3; x <= Math.max(x0, x1) + 3; x++) {
      if (!inside(x, y) || span(g, x, y)) continue; reliefCell(g, x, y, R); if (R.water === R.water) return true;
    }
    return false;
  };
  while (wet()) { if (!wp && !wn) return null; if (wp >= wn) wp--; else wn--; }
  for (let k = i; k < j; k++) hy += reliefCell(g, c[k * 2], c[k * 2 + 1], R).walk / (j - i);
  const m = Math.max(2, Math.round(len * C / 4)), ox = ux * (wp - wn) / 2, oy = uy * (wp - wn) / 2, rot = Math.atan2(x1 - x0, y1 - y0); // la chaussée fait 2 ou 3 cases : le tablier la couvre toute
  for (let q = 0; q < m; q++) { const a = place('bridge_wood', x0 + (x1 - x0) * (q + 0.5) / m + ox, y0 + (y1 - y0) * (q + 0.5) / m + oy, rot + (q ? 0 : Math.PI), (wp + wn + 1) * C / BW, len * C / 4 / m * 1.8); if (a) a.position.y = hy - DECK_TOP; } // le modèle a un trou de planches au premier tiers : travées allongées de 80 % qui se chevauchent, la première retournée
  (ctx.deckRects || (ctx.deckRects = [])).push(inside); // ce que couvrent les tabliers (planchers ailleurs, tests)
  return inside;
}

// Toutes les 20 images (gfx_town.townTick) : lit les routes autour du joueur, pose tabliers et planchers des ponts complets.
// place(key, x, y, rot, sx, sz) pose un modèle (gfx_town.put).
export function bridgeTick(ctx, cx, cy, place) {
  const g = ctx.grid; let n = 0;
  ROADS.forEach((r, ri) => {
    const st = ctx.bridgeScan[ri], c = r.cells, L = st.length;
    for (let i = 0; i < L; i++) {
      if (st[i] || Math.abs(c[i * 2] - cx) > 30 || Math.abs(c[i * 2 + 1] - cy) > 30) continue;
      st[i] = span(g, c[i * 2], c[i * 2 + 1]) ? 2 : 1;
    }
    for (let i = 0; i < L; i++) {
      if (st[i] !== 2 || (i > 0 && st[i - 1] !== 1)) continue; // début d'une traversée (ou route qui part de l'eau)
      let j = i; while (j < L && st[j] === 2) j++;
      if (j < L && st[j] !== 1) continue; // l'autre rive n'est pas encore lue
      const a = Math.max(0, i - 1), b = Math.min(L - 1, j), rot = Math.atan2(c[b * 2] - c[a * 2], c[b * 2 + 1] - c[a * 2 + 1]);
      const inDeck = i > 0 && j < L ? deck(ctx, c, i, j, place) || no : no; // route qui finit dans l'eau (port), ou tablier qui couvrirait l'eau : planchers seuls
      floorRest(ctx, ri, c, i, j, rot, inDeck);
      for (let k = i; k < j; k++) st[k] = 3; n++;
    }
  });
  sweep(ctx, cx, cy);
  return n;
}
