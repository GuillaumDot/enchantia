// www/src/cover.js — Lire le terrain comme un voleur (pur, 0 DOM ni aléa) : quels yeux portent jusqu'ici, où l'on serait vu, par où passer
// à couvert, où se cacher. La règle de vue est celle de tous (perceive.noticeR) : une case se juge en s'y supposant, dans telle posture.
// Le chemin caché n'est pas le plus court : chaque case coûte sa lumière et le regard de ceux qui la voient ; un mur, une haie, l'herbe
// haute, l'ombre d'une ruelle la rendent bon marché. Rien n'est gardé ici.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { noticeR, inCover, sensesOf } from './perceive.js';
import { lightAt } from './light.js';
import { roomAt } from './interiors.js';
import { getCell } from './grid.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, B = {}, D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
// span : fenêtre du chemin (cases de part et d'autre) ; light, eye : ce que coûtent la pleine lumière et un regard ; shade : rabais du couvert
export const COVER = Object.freeze({ span: 18, nodes: 1000, eyes: 6, look: 12, light: 2.5, eye: 5, shade: 0.45, hide: 9 });
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const wall = (s, x, y) => !!(s.blocked && s.blocked(x, y));

// Les siens ne comptent pas : même bande (repaire), même foyer, chef et recrues.
export function sides(s, i, o) {
  const a = s.ext[i] || {}, b = s.ext[o] || {};
  if (a.town >= 100 && a.town === b.town) return true;
  if (a.fam !== undefined && a.fam === b.fam && a.town === b.town) return true;
  return !!(b.follow && a.follow);
}
// Les yeux ouverts à r cases de i, les plus proches d'abord : [{ o, x, y, R (portée en plein jour), d }]. skip : celui qu'on suit de près.
export function eyesAround(s, i, r = COVER.look, skip = -1) {
  const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, out = [], d = s.dv;
  for (let o = 0, b = 0; o < s.npcCount; o++, b += 64) {
    if (o === i || o === skip || Math.abs(d.getInt16(b + 6, true) - y) > r || Math.abs(d.getInt16(b + 4, true) - x) > r) continue;
    const q = getNpc(s, o, O), rt = s.rt && s.rt[o];
    if ((q.bitFlags & (FL.ALIVE | FL.ASLEEP)) !== FL.ALIVE || (rt && rt.in) || q.bitFlags & FL.BEAST || (q.ageLife & 7) < 1 || sides(s, i, o)) continue;
    if (roomAt.apart(q.gridX, q.gridY, x, y)) continue;
    out.push({ o, x: q.gridX, y: q.gridY, d: cheb(q, x, y), R: 0 });
  }
  out.sort((a, b) => a.d - b.d || a.o - b.o); if (out.length > COVER.eyes) out.length = COVER.eyes;
  for (const k of out) k.R = sensesOf(s, k.o).day;
  return out;
}
// Marge de l'œil o sur i, supposé en (x, y) dans la posture p : 0 et plus, il le remarquerait ; négatif, il s'en faut d'autant de cases.
export function sightGap(s, o, i, x, y, p) {
  const n = getNpc(s, i, N), was = [n.gridX, n.gridY, n.posture | 0], a = getNpc(s, o, O), d = cheb(a, x, y);
  setNpc(s, i, { gridX: x, gridY: y, posture: p }); const r = noticeR(s, o, i); setNpc(s, i, { gridX: was[0], gridY: was[1], posture: was[2] });
  return r - d;
}
// La pire marge de tous ces yeux (-99 si personne) ; .by : à qui elle est.
export function exposure(s, i, x, y, p, eyes) {
  let w = -99; exposure.by = -1;
  for (const k of eyes) { const g = sightGap(s, k.o, i, x, y, p); if (g > w) { w = g; exposure.by = k.o; } }
  return w;
}
exposure.by = -1;

function cost(s, x, y, eyes) { // ce que vaut une case pour qui ne veut pas être vu
  const v = lightAt(s, x, y); let c = 1 + v * COVER.light;
  for (const k of eyes) { const d = Math.max(Math.abs(k.x - x), Math.abs(k.y - y)), r = k.R * (0.3 + 0.7 * v) + 1; if (d < r) c += COVER.eye * (1 - d / r); }
  return inCover(s, x, y) ? c * COVER.shade : c;
}
// Chemin à couvert (liste plate, sans la case de départ) vers (gx, gy) ou au plus près dans la fenêtre. Dijkstra borné.
export function shadePath(s, i, x0, y0, gx, gy, eyes) {
  const R = COVER.span, W = 2 * R + 1, key = (x, y) => (y - y0 + R) * W + (x - x0 + R), G = new Float32Array(W * W).fill(1e9), from = new Int32Array(W * W).fill(-1), done = new Uint8Array(W * W), H = [];
  const up = (k, c) => { H.push([c, k]); for (let a = H.length - 1; a > 0;) { const p = (a - 1) >> 1; if (H[p][0] <= H[a][0]) break; [H[p], H[a]] = [H[a], H[p]]; a = p; } };
  const pop = () => { const t = H[0], l = H.pop(); if (H.length) { H[0] = l; for (let a = 0; ;) { let m = a; const b = 2 * a + 1; if (b < H.length && H[b][0] < H[m][0]) m = b; if (b + 1 < H.length && H[b + 1][0] < H[m][0]) m = b + 1; if (m === a) break; [H[m], H[a]] = [H[a], H[m]]; a = m; } } return t; };
  let best = key(x0, y0), bh = Math.max(Math.abs(gx - x0), Math.abs(gy - y0)), c = 0; G[best] = 0; up(best, 0);
  while (H.length && c < COVER.nodes) {
    const k = pop()[1]; if (done[k]) continue; done[k] = 1; c++;
    const x = (k % W) - R + x0, y = ((k / W) | 0) - R + y0, h = Math.max(Math.abs(gx - x), Math.abs(gy - y)); if (h < bh) { bh = h; best = k; } if (!h) break;
    for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy; if (Math.abs(nx - x0) > R || Math.abs(ny - y0) > R) continue;
      const nk = key(nx, ny); if (done[nk] || (wall(s, nx, ny) && !(nx === gx && ny === gy)) || (dx && dy && (wall(s, x + dx, y) || wall(s, x, y + dy)))) continue;
      const g = G[k] + cost(s, nx, ny, eyes) * (dx && dy ? 1.3 : 1); if (g < G[nk]) { G[nk] = g; from[nk] = k; up(nk, g + h * 0.5); }
    }
  }
  const out = []; for (let k = best; from[k] >= 0; k = from[k]) out.unshift((k % W) - R + x0, ((k / W) | 0) - R + y0);
  return out;
}

// L'herbe haute, les roseaux, un buisson : on peut s'y coucher et disparaître ; sinon on s'accroupit derrière quelque chose.
export const lowCover = (s, x, y) => !!s.grid && ((getCell(s.grid, x, y) >> 10) & 3) === 1;
// La meilleure cachette à r cases de (x, y) pour échapper à ces yeux ([{ x, y }]) : à couvert, l'obstacle entre eux et lui, loin d'eux, près de
// lui. o.min : cases au moins entre elle et eux ; o.taken : cases déjà prises ('x,y') ; o.spin : chacun commence d'un autre côté.
export function hideNear(s, i, x, y, eyes, o = {}) {
  const r = o.r || COVER.hide; let best = null, bv = -1e9;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const cx = x + dx, cy = y + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if (d < (o.near || 1) || wall(s, cx, cy) || !inCover(s, cx, cy) || roomAt(cx, cy) || (o.taken && o.taken.has(cx + ',' + cy))) continue;
    let v = (lowCover(s, cx, cy) ? 2.5 : 0) - d * (o.lazy ?? 0.35), bad = false;
    for (const e of eyes) {
      const ed = Math.max(Math.abs(e.x - cx), Math.abs(e.y - cy)); if (ed < (o.min || 2)) { bad = true; break; }
      v += Math.min(ed, 10) * 0.35; const ux = Math.sign(e.x - cx), uy = Math.sign(e.y - cy); if (wall(s, cx + ux, cy + uy)) v += 4; // l'obstacle est du bon côté
    }
    if (bad) continue; if (o.spin) v += (((cx * 7 + cy * 13 + o.spin * 5) % 11) + 11) % 11 * 0.25;
    if (v > bv && !(s.dv && busy(s, cx, cy, i))) { bv = v; best = { x: cx, y: cy, low: lowCover(s, cx, cy) ? 1 : 0 }; }
  }
  return best;
}
function busy(s, x, y, i) { const d = s.dv; for (let j = 0, b = 0; j < s.npcCount; j++, b += 64) if (j !== i && d.getInt16(b + 4, true) === x && d.getInt16(b + 6, true) === y && getNpc(s, j, B).bitFlags & FL.ALIVE) return true; return false; }
