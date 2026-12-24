// www/src/settle_trail.js — Sentier d'un lieu (camp, cabane, ruine…) vers la grande route, qui respecte l'eau (pur). À sec, c'est le
// trait tremblé de settle_grid.track, inchangé. S'il trempe : d'abord une autre courbure entre les deux mêmes points ; sinon le chemin
// le plus court par la terre ferme jusqu'à une route, qui ne passe une rivière qu'au plus étroit, sur une case de large (la passerelle
// ou le gué du plan des ponts, bridge_plan.js). Le lieu, lui, ne bouge pas : il garde son orientation et sa première direction.
import { TC, hf, at, put, track } from './settle_grid.js';
import { wetAt } from './settle_land.js';
import { fordPts } from './settle_ford.js';

const K = (x, y) => (x + 4096) * 8192 + (y + 4096), WET = 9, NODES = 14000; // ce que coûte une case d'eau (terre = 1) ; noeuds explorés au plus
const bow = (x0, y0, x1, y1, amp) => { // les cases du trait courbé, comme track
  const l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / (l || 1), ny = (x1 - x0) / (l || 1), P = [];
  for (let u = 0; u <= l; u += 0.4) { const t = u / Math.max(1, l), w = Math.sin(Math.PI * t) * amp * l; P.push([x0 + (x1 - x0) * t + nx * w, y0 + (y1 - y0) * t + ny * w]); }
  return P;
};
let pool = () => false; // eau creusée par un bourg (mare, port), connue une fois tout posé
const wets = (P) => { let n = 0, lx = NaN, ly = NaN; for (const p of P) { const x = Math.round(p[0]), y = Math.round(p[1]); if (x === lx && y === ly) continue; lx = x; ly = y; if (wetAt(x, y) || pool(x, y)) n++; } return n; };

function land(roads, x0, y0) { // plus court chemin (pas de 2 cases) jusqu'à une route : [[x, y], …] ou null
  const goal = new Set(); for (const r of roads) for (let i = 0; i < r.cells.length; i += 2) goal.add(K(r.cells[i] & ~1, r.cells[i + 1] & ~1));
  const sx = Math.round(x0) & ~1, sy = Math.round(y0) & ~1, D = new Map([[K(sx, sy), 0]]), F = new Map(), B = [[[sx, sy, 0]]]; let n = 0; // file à seaux : un seau par unité de coût
  for (let b = 0; b < B.length && n < NODES; b++) for (let i = 0; B[b] && i < B[b].length; i++) {
    const [x, y, d] = B[b][i], k = K(x, y); if (D.get(k) < d) continue; n++;
    if (goal.has(k)) { const P = []; for (let c = [x, y]; c; c = F.get(K(c[0], c[1]))) P.unshift(c); return P; }
    for (let m = 0; m < 8; m++) {
      const dx = [2, -2, 0, 0, 2, 2, -2, -2][m], dy = [0, 0, 2, -2, 2, -2, 2, -2][m], X = x + dx, Y = y + dy, c = at(X, Y); if (c === TC.LOT || c === TC.WALL || c === TC.YARD || c === TC.FARM || pool(X, Y)) continue;
      const w = (wetAt(X, Y) ? 1 : 0) + (wetAt(x + dx / 2, y + dy / 2) ? 1 : 0), e = d + (m < 4 ? 2 : 2.83) + w * (m < 4 ? WET : WET * 1.8) + hf(X >> 2, Y >> 2, 0x7a) * 0.8, q = K(X, Y); // en biais, une passerelle fait un escalier
      if (D.has(q) && D.get(q) <= e) continue; D.set(q, e); F.set(q, [x, y]); (B[e | 0] || (B[e | 0] = [])).push([X, Y, e]);
    }
  }
  return null;
}

const ASK = [];
export function trail(roads, x0, y0, x1, y1, seed, wide = 0) { // pose le sentier et rend ses cases [x, y, …]
  const a0 = (hf(seed, 5) - 0.5) * 0.3, w0 = wets(bow(x0, y0, x1, y1, a0)); if (!w0) return track(x0, y0, x1, y1, seed, TC.ROAD, wide);
  put.hold = true; const out = track(x0, y0, x1, y1, seed, TC.ROAD, wide); put.hold = false; ASK.push([out, roads, x0, y0, x1, y1, wide, a0, w0, seed]); return out;
}

// Les sentiers mouillés, une fois tout posé : leur ancien trait a tenu la place pendant la pose (mare, port, cimetière et chantiers restent
// où ils étaient), le vrai se trace ici, dans le même tableau (t.path) ; after(t) déplace le poteau de l'embranchement.
trail.all = (sites, after, wet) => {
  put.late = true; pool = (x, y) => wet(x, y) === 1;
  for (const q of ASK.splice(0)) if (redo(...q)) { const t = sites.find((s) => s.path === q[0]); if (t) after(t); }
};
function redo(out, roads, x0, y0, x1, y1, wide, a0, w0, seed) { // vrai si le tracé a changé
  const lay = (x, y) => { const o = at(x, y); if (o === TC.LOT || o === TC.YARD) return false; put(x, y, o === TC.WALL ? TC.STREET : TC.ROAD); return true; };
  let P = null, best = w0; for (const a of [-a0, a0 / 2, 0.12, -0.12, 0.22, -0.22, 0.34, -0.34]) { const Q = bow(x0, y0, x1, y1, a), w = wets(Q); if (w < best) { best = w; P = Q; if (!w) break; } }
  if (best > 0) { // au moins une rivière en travers : par la terre ferme si c'est mieux
    const L = land(roads, x0, y0); if (L) { let Q = [[x0, y0], ...L.slice(1)]; for (let n = 0; n < 2; n++) Q = Q.map((p, i) => (i && i < Q.length - 1 && !wetAt(p[0], p[1]) && !wetAt(Q[i - 1][0], Q[i - 1][1]) && !wetAt(Q[i + 1][0], Q[i + 1][1]) ? [(Q[i - 1][0] + p[0] * 2 + Q[i + 1][0]) / 4, (Q[i - 1][1] + p[1] * 2 + Q[i + 1][1]) / 4] : p));
      const R = []; for (let i = 0; i + 1 < Q.length; i++) { const l = Math.hypot(Q[i + 1][0] - Q[i][0], Q[i + 1][1] - Q[i][1]), m = Math.max(1, Math.ceil(l / 0.4)); for (let u = 0; u < m; u++) R.push([Q[i][0] + (Q[i + 1][0] - Q[i][0]) * u / m, Q[i][1] + (Q[i + 1][1] - Q[i][1]) * u / m]); } R.push(Q[Q.length - 1]);
      if (wets(R) < best) P = R;
    }
  }
  if (!P) { track(x0, y0, x1, y1, seed, TC.ROAD, wide); return false; }
  P = fordPts.bank(P); // jamais dans le lit du Fleuve commun : sur la berge, ou d'une rive à l'autre tout droit
  out.length = 0; for (let i = 0; i < P.length; i++) {
    const x = Math.round(P[i][0]), y = Math.round(P[i][1]), lx = i ? Math.round(P[i - 1][0]) : x, ly = i ? Math.round(P[i - 1][1]) : y;
    if (x !== lx && y !== ly && (wetAt(x, y) || wetAt(lx, ly))) { const c = wetAt(x, ly) && !wetAt(lx, y) ? [lx, y] : [x, ly]; if (lay(c[0], c[1])) out.push(c[0], c[1]); } // un pas en biais sur l'eau : personne ne coupe un coin d'eau, une case fait le coude
    if (!lay(x, y)) continue; out.push(x, y); if (!wide || wetAt(x, y)) continue; // sur l'eau : une case de large
    const p = P[Math.max(0, i - 2)], q = P[Math.min(P.length - 1, i + 2)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, X = Math.round(P[i][0] - (q[1] - p[1]) / l), Y = Math.round(P[i][1] + (q[0] - p[0]) / l); if (at(X, Y) < TC.YARD && !wetAt(X, Y)) put(X, Y, TC.ROAD);
  }
  return true;
}
