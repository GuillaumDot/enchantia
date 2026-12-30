// www/src/frame.js — La charpente d'un bâtiment (pur, 0 DOM/Three/aléa) : de quelles pièces il est fait, laquelle porte laquelle, ce qui tombe quand l'une
// cède, et laquelle les ouvriers peuvent poser maintenant. Un bâtiment de w x dp cases = le tour de ses murs, n = 2(w + dp) tronçons de 2 m :
//   base[n]  le pied du mur, au fond de la tranchée       post[n] pan de bois : le poteau au début du tronçon ; pierre : la première assise du tronçon
//   plate[2L] les sablières, sur les deux murs qui portent le toit (L : cases le long du faîte)   truss[L + 1] les fermes, d'un mur à l'autre
//   wall[n]  pan de bois : le panneau entre deux poteaux ; pierre : la seconde assise           roof[w x dp] la couverture, une par case     door
// État d'une pièce : 0 absente, 1 brisée (elle tient à peine), 2 réparée (cela se voit), 3 entière. Rangé à 3 pièces par caractère : 19 à 31 en tout.
// Repère local en mètres, centre du bâtiment : x le long de la façade (vers la droite du modèle), z vers la rue ; frameOf.world le pose sur la carte.
import { FRAME_DATA } from './frame_data.js';
import { scaleOf } from './room_fit.js';

export const PARTS = Object.freeze(['base', 'post', 'plate', 'truss', 'wall', 'roof', 'door']);
// hands : bras qu'il faut ensemble ; min : minutes d'un ouvrier (de chacun) ; cost : [poutres, planches, pierres, couverture] ; who : métier (work_crew.js)
const W = (who, hands, min, cost) => Object.freeze({ who, hands, min, cost });
export const PIECE = Object.freeze({
  wood: Object.freeze({ base: W('mason', 1, 30, [0, 0, 2, 0]), post: W('carpenter', 1, 25, [1, 0, 0, 0]), plate: W('carpenter', 2, 25, [1, 0, 0, 0]), truss: W('carpenter', 3, 40, [2, 0, 0, 0]), wall: W('mason', 1, 30, [0, 2, 0, 0]), roof: W('roofer', 1, 28, [0, 0, 0, 1]), door: W('carpenter', 1, 30, [0, 2, 0, 0]) }),
  stone: Object.freeze({ base: W('mason', 1, 30, [0, 0, 2, 0]), post: W('mason', 1, 40, [0, 0, 3, 0]), plate: W('carpenter', 2, 25, [1, 0, 0, 0]), truss: W('carpenter', 3, 40, [2, 0, 0, 0]), wall: W('mason', 1, 40, [0, 0, 3, 0]), roof: W('roofer', 1, 28, [0, 0, 0, 1]), door: W('carpenter', 1, 30, [0, 2, 0, 0]) }) });
// Ordre de l'ouvrage : le pan de bois se couvre avant d'être rempli (à l'abri) ; la pierre monte d'abord jusqu'à la sablière.
export const PHASES = Object.freeze({ wood: Object.freeze(['base', 'post', 'plate', 'truss', 'roof', 'wall', 'door']), stone: Object.freeze(['base', 'post', 'wall', 'plate', 'truss', 'roof', 'door']) });

const MEMO = new Map();
// Plan d'un bâtiment : k modèle, w x dp cases, c colonne de la porte (0 : le milieu). Toujours le même objet pour le même plan.
export function frameOf(k, w, dp, c = 0) {
  const id = k + '/' + w + '/' + dp + '/' + c, had = MEMO.get(id); if (had) return had;
  const m = FRAME_DATA[k]; if (!m) return null;
  const n = 2 * (w + dp), axis = m[2], L = axis ? dp : w, A = axis ? w : dp, sc = scaleOf(k, w, dp), sy = sc[1], F = { k, w, dp, c, n, axis, L, A, stone: !!m[3], mat: m[3] ? 'stone' : 'wood', eave: m[0] * sy, ridge: m[1] * sy, hx: Math.min(w, m[4] * sc[0]), hz: Math.min(dp, m[5] * sc[2]), door: Math.min(w - 1, Math.max(0, c + ((w - 1) >> 1))), off: {}, len: {} };
  let o = 0; for (const [p, q] of [['base', n], ['post', n], ['plate', 2 * L], ['truss', L + 1], ['wall', n], ['roof', w * dp], ['door', 1]]) { F.off[p] = o; F.len[p] = q; o += q; }
  F.N = o; F.part = new Array(o); for (const p of PARTS) for (let i = 0; i < F.len[p]; i++) F.part[F.off[p] + i] = p;
  // Tronçon sous la sablière p, sommet du tour au bout de la ferme t (côté 0 : la rue ou la droite, 1 : en face)
  F.under = (p) => (p < L ? (axis ? w + p : p) : axis ? n - 1 - (p - L) : 2 * w + dp - 1 - (p - L));
  F.foot = (t, side) => (side ? (axis ? (n - t) % n : 2 * w + dp - t) : axis ? w + t : t);
  MEMO.set(id, F); return F;
}
// Sommet v du tour (m) : part de l'angle gauche de la façade, longe la rue, puis le côté droit, le fond, le côté gauche.
frameOf.corner = (F, v) => { const { w, dp, n } = F, i = ((v % n) + n) % n; return i <= w ? [2 * i - w, dp] : i <= w + dp ? [w, dp - 2 * (i - w)] : i <= 2 * w + dp ? [w - 2 * (i - w - dp), -dp] : [-w, 2 * (i - 2 * w - dp) - dp]; };
// Milieu d'une pièce (m, repère local) et sa hauteur ; [x, y, z, nx, nz] : n = vers le dehors (0, 0 pour le toit et les fermes).
frameOf.at = (F, i) => {
  const p = F.part[i], q = i - F.off[p], slot = (s) => { const a = frameOf.corner(F, s), b = frameOf.corner(F, s + 1); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, s < F.w ? 0 : s < F.w + F.dp ? 1 : s < 2 * F.w + F.dp ? 0 : -1, s < F.w ? 1 : s >= F.w + F.dp && s < 2 * F.w + F.dp ? -1 : 0]; };
  if (p === 'truss') { const c = 2 * q - F.L, e = F.axis ? [0, -c] : [c, 0]; return [e[0], F.eave, e[1], 0, 0]; }
  if (p === 'roof') { const a = (q / F.A) | 0, b = q % F.A, u = F.axis ? [2 * b - F.w + 1, F.dp - 1 - 2 * a] : [2 * a - F.w + 1, F.dp - 1 - 2 * b]; return [u[0], F.eave + (F.ridge - F.eave) * (1 - Math.abs(2 * b - F.A + 1) / F.A), u[1], 0, 0]; }
  if (p === 'post' && !F.stone) { const a = frameOf.corner(F, q), e = slot(q); return [a[0], F.eave / 2, a[1], e[2], e[3]]; }
  const e = slot(p === 'plate' ? F.under(q) : p === 'door' ? F.door : q), y = p === 'base' ? 0 : p === 'plate' ? F.eave : p === 'door' ? 1 : F.stone ? (p === 'post' ? F.eave * 0.25 : F.eave * 0.75) : F.eave / 2;
  return [e[0], y, e[1], e[2], e[3]];
};
// Repère local (m) -> carte (cases) : at = { x, y (case de la parcelle), d (vers la rue) }.
frameOf.world = (F, at, mx, mz) => { const [a, b] = at.d, cx = at.x - (a * (F.dp - 3)) / 2, cy = at.y - (b * (F.dp - 3)) / 2; return [cx + (mx * b + mz * a) / 2, cy + (-mx * a + mz * b) / 2]; };
frameOf.local = (F, at, x, y) => { const [a, b] = at.d, ex = x - at.x + (a * (F.dp - 3)) / 2, ey = y - at.y + (b * (F.dp - 3)) / 2; return [2 * (ex * b - ey * a), 2 * (ex * a + ey * b)]; };
frameOf.slot = (F, px, pz) => { // tronçon du mur le plus proche du point (m, repère local)
  const cl = (v, m) => Math.max(0, Math.min(m - 1, Math.floor(v))), dx = F.w - Math.abs(px), dz = F.dp - Math.abs(pz);
  if (dz <= dx) return pz > 0 ? cl((px + F.w) / 2, F.w) : F.w + F.dp + cl((F.w - px) / 2, F.w); return px > 0 ? F.w + cl((F.dp - pz) / 2, F.dp) : 2 * F.w + F.dp + cl((pz + F.dp) / 2, F.dp);
};
frameOf.deck = (F, p) => (p === 'plate' || p === 'truss' || p === 'roof' ? F.eave - 1 : p === 'wall' && F.stone ? F.eave / 2 - 0.2 : 0); // plancher de l'échafaudage (m) pour poser une pièce p ; 0 : on travaille du sol
frameOf.id = (F, part, i) => F.off[part] + i;

// ---- état : tableau d'octets <-> chaîne
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', INV = new Int8Array(128).fill(-1); for (let i = 0; i < 64; i++) INV[B64.charCodeAt(i)] = i;
export const packState = (a) => { let o = ''; for (let i = 0; i < a.length; i += 3) o += B64[a[i] | ((a[i + 1] | 0) << 2) | ((a[i + 2] | 0) << 4)]; return o; };
export const unpackState = (t, N) => { const a = new Uint8Array(N); for (let i = 0; i < N; i++) { const c = INV[(t || '').charCodeAt((i / 3) | 0) & 127] | 0; a[i] = c < 0 ? 0 : (c >> ((i % 3) * 2)) & 3; } return a; };

// ---- ce qui porte quoi
// La pièce i tiendrait-elle là, vu l'état a ? (elle-même n'est pas regardée)
export function holds(F, a, i) {
  const { off, n } = F, p = F.part[i], q = i - off[p], on = (k, j) => a[off[k] + j] > 0, up = (v) => on('post', ((v % n) + n) % n); if (p === 'base') return true;
  if (p === 'post') return on('base', q) || (!F.stone && on('base', (q + n - 1) % n));
  if (p === 'wall') return on('base', q) && (F.stone ? on('post', q) : up(q) || up(q + 1));
  if (p === 'door') return F.stone ? on('wall', F.door) : on('wall', F.door) || (up(F.door) && up(F.door + 1));
  if (p === 'plate') { // portée à ses deux bouts ; un bout dans le vide si la sablière voisine continue, elle-même portée
    const s = F.under(q), k = q % F.L, side = q - k, near = (j) => j >= 0 && j < F.L && on('plate', side + j);
    if (F.stone) return on('wall', s) || ((k === 0 || on('wall', F.under(q - 1))) && (k === F.L - 1 || on('wall', F.under(q + 1))) && F.L > 1);
    const l = up(s), r = up(s + 1), a0 = q < F.L ? l : r, a1 = q < F.L ? r : l; return (a0 && a1) || (a0 && near(k + 1)) || (a1 && near(k - 1));
  }
  if (p === 'truss') { const side = (o) => (q > 0 && on('plate', o + q - 1)) || (q < F.L && on('plate', o + q)); return side(0) && side(F.L); }
  const t = (q / F.A) | 0; return on('truss', t) && on('truss', t + 1);
}
// Pièces que plus rien ne porte (indices) ; appliqué de proche en proche par settle, qui rend les vagues de la chute : [[pièces], [pièces]…].
export const loose = (F, a) => { const o = []; for (let i = 0; i < F.N; i++) if (a[i] && !holds(F, a, i)) o.push(i); return o; };
export function settle(F, a) { const W = []; for (let g = 0; g < 12; g++) { const l = loose(F, a); if (!l.length) break; for (const i of l) a[i] = 0; W.push(l); } return W; }

// Pièces à poser ou à reprendre maintenant, dans l'ordre de l'ouvrage : la première phase qui n'est pas finie, et dans celle-ci ce qui tient déjà.
export function nextPieces(F, a, out = []) {
  out.length = 0; for (const p of PHASES[F.mat]) {
    let left = 0; for (let j = 0; j < F.len[p]; j++) { const i = F.off[p] + j; if (a[i] >= 2) continue; left++; if (holds(F, a, i)) out.push(i); }
    if (left && out.length) { if (p === 'roof') out.sort((x, y) => rank(F, x) - rank(F, y)); return out; }
  }
  return out;
}
const rank = (F, i) => { const b = (i - F.off.roof) % F.A; return Math.min(b, F.A - 1 - b) * 100 + (i - F.off.roof); }; // couvrir de la rive au faîte
nextPieces.phase = (F, a) => { for (const p of PHASES[F.mat]) for (let j = 0; j < F.len[p]; j++) if (a[F.off[p] + j] < 2) return p; return ''; };
nextPieces.done = (F, a) => { let k = 0; for (let i = 0; i < F.N; i++) if (a[i] >= 2) k++; return k / F.N; };
nextPieces.bill = (F, a) => { const o = [0, 0, 0, 0]; for (let i = 0; i < F.N; i++) if (a[i] < 2) PIECE[F.mat][F.part[i]].cost.forEach((c, j) => { o[j] += c; }); return o; }; // matériaux qui restent à livrer
