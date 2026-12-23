// www/src/mine_plan.js — Le plan d'une mine (pur ; aléa = graine). On n'y trouve pas des salles jetées au hasard : une galerie de roulage entre
// droit dans la roche, large de deux cases pour la berline, jusqu'à la salle du puits ; de là, des tailles partent de chaque côté à la suite du
// filon et finissent en chambre ; une descenderie mène à l'étage du dessous, qui se creuse de même. Le plan est une suite ordonnée de cases :
// les n premières sont creusées, les suivantes sont ce que l'équipe creusera. Faire grandir une mine, c'est donc ajouter 1 à n : la sauvegarde
// n'en garde que ce nombre. Entre deux galeries, il reste toujours un pilier de roche.
// Repère : a = vers le fond (a = 0 : la bouche), b = de côté ; planCell(m, a, b) rend la case du jour (sous laquelle on se trouve).
import { hash2D } from './state.js';

export const PLAN = Object.freeze({ A: 46, B: 24, cap: [0, 380, 220], deep: 6 }); // profondeur et demi-largeur du permis (cases), cases au plus par étage, rang du chantier où s'ouvre la descenderie
export const CK = Object.freeze({ way: 1, hall: 2, shaft: 3, cut: 4 }); // galerie, salle ou chambre, descenderie, percée hors plan (héros)
const L = PLAN.B * 2 + 1, id = (a, b) => (b + PLAN.B) + a * L;
export const planCell = (m, a, b) => [m.cave[0] + m.in[0] * a - m.in[1] * b, m.cave[1] + m.in[1] * a + m.in[0] * b];
export const planAt = (m, x, y) => { const dx = x - m.cave[0], dy = y - m.cave[1]; return [dx * m.in[0] + dy * m.in[1], dy * m.in[0] - dx * m.in[1]]; }; // -> [a, b]

// { cells: [[a, b, k, genre, chantier]…], parts: [{ k, kind, a, b, da, db, w, n, from }], shaft: [a, b] }
export function minePlan(m, seed = 0) {
  const occ = [null, new Set(), new Set()], cells = [], parts = [], count = [0, 0, 0], h = (i, s) => hash2D(m.cave[0] * 31 + i, m.cave[1] * 17 + s, seed ^ 0x6a1e) >>> 0; let t = 0;
  const free = (k, a, b, own) => { // la case et ses voisines : rien d'autre que le chantier d'où l'on part
    if (a < 0 || a >= PLAN.A || Math.abs(b) > PLAN.B - 1) return false; if (occ[k].has(id(a, b))) return false;
    for (let q = 0; q < 9; q++) { const u = a + (q % 3) - 1, v = b + ((q / 3) | 0) - 1; if (u >= 0 && Math.abs(v) <= PLAN.B && occ[k].has(id(u, v)) && !own(u, v)) return false; }
    return true;
  };
  const put = (k, kind, list, extra) => { const p = { k, kind, n: list.length, at: cells.length, ...extra }; for (const [a, b] of list) { occ[k].add(id(a, b)); cells.push([a, b, k, kind, parts.length]); } count[k] += list.length; parts.push(p); return p; };
  // Une galerie de n cases de long, w de large, depuis (a, b) dans le sens (da, db). root : on part d'une case creusée, les deux premières rangées la touchent.
  const way = (k, a, b, da, db, n, w, extra = {}) => {
    const list = [], pa = db ? 1 : 0, pb = da ? 1 : 0; if (count[k] + n * w > PLAN.cap[k]) return null;
    for (let i = 0; i < n; i++) for (let j = 0; j < w; j++) { const u = a + da * i + pa * j, v = b + db * i + pb * j; if (!free(k, u, v, (x, y) => (extra.root === undefined ? false : i === 0) && (x - u) * da + (y - v) * db < 0)) return null; list.push([u, v]); }
    return put(k, CK.way, list, { a, b, da, db, w, len: n, ...extra });
  };
  // Une salle de l x p au bout de la galerie g (l : dans l'axe, p : en travers).
  const hall = (g, l, p, kind = CK.hall) => {
    const list = [], k = g.k, ea = g.a + g.da * g.len, eb = g.b + g.db * g.len, off = -((p - g.w) >> 1), pa = g.db ? 1 : 0, pb = g.da ? 1 : 0; if (count[k] + l * p > PLAN.cap[k]) return null;
    for (let i = 0; i < l; i++) for (let j = 0; j < p; j++) { const u = ea + g.da * i + pa * (j + off), v = eb + g.db * i + pb * (j + off); if (!free(k, u, v, (x, y) => i === 0 && (x - u) * g.da + (y - v) * g.db < 0)) return null; list.push([u, v]); }
    const far = (c) => { const j = (c[0] - ea) * pa + (c[1] - eb) * pb; return Math.abs((c[0] - ea) * g.da + (c[1] - eb) * g.db) * 100 + Math.max(0, -j, j - g.w + 1); }; list.sort((c, d) => far(c) - far(d)); // on élargit depuis la galerie : jamais une case ouverte dont on ne sort pas
    return put(k, kind, list, { a: ea + (off * pa), b: eb + (off * pb), da: g.da, db: g.db, w: p, len: l, from: g });
  };
  const branch = (k) => { // une taille de plus, au flanc d'une galerie ou d'une salle de l'étage k ; rend vrai si elle tient
    const P = parts.filter((p) => p.k === k && p.kind !== CK.shaft && p.len >= 4 - (p.kind === CK.hall ? 1 : 0)); if (!P.length) return false;
    const r = h(++t, 7), g = P[Math.min(P.length - 1, Math.floor(((r % 1000) / 1000) ** 1.4 * P.length))], sd = r >>> 10 & 1 ? 1 : -1, i = 1 + ((r >>> 11) % Math.max(1, g.len - 2)), w = (r >>> 17) % 3 ? 2 : 1, n = 5 + ((r >>> 20) % 6);
    const da = g.db ? sd : 0, db = g.da ? sd : 0, a = g.a + g.da * i + (g.db ? (sd > 0 ? g.w : -1) : 0), b = g.b + g.db * i + (g.da ? (sd > 0 ? g.w : -1) : 0), q = way(k, a, b, da, db, n, w, { root: parts.indexOf(g) }); if (!q) return false;
    if ((r >>> 24) % 5 < 3) hall(q, 3 + ((r >>> 27) & 1), 3 + ((r >>> 28) & 1)); return true;
  };
  const n0 = 6 + (h(0, 1) % 4), g0 = way(1, 0, 0, 1, 0, n0, 2), h0 = hall(g0, 4, 4 + (h(0, 2) & 1)); // la galerie de roulage, puis la salle du puits
  const g1 = way(1, h0.a + 4, 0, 1, 0, 6 + (h(0, 3) % 5), 2, { root: 1 }); if (g1) hall(g1, 3, 4);
  let shaft = null; const sink = () => { // la descenderie : au coin du fond de la salle ; en bas, une chambre, et l'étage repart
    const sa = h0.a + 3, sb = h0.b + (h(0, 4) & 1 ? 0 : h0.w - 1), c = cells.find((q) => q[2] === 1 && q[0] === sa && q[1] === sb); c[3] = CK.shaft; shaft = [sa, sb];
    const s = sb > 0 ? 1 : -1, list = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) list.push([sa - 1 + i, sb - (s > 0 ? 0 : 3) + j]); list.sort((p, q) => Math.max(Math.abs(p[0] - sa), Math.abs(p[1] - sb)) - Math.max(Math.abs(q[0] - sa), Math.abs(q[1] - sb)));
    const b0 = Math.min(...list.map((q) => q[1])), p = put(2, CK.hall, list, { a: sa - 1, b: b0, da: 1, db: 0, w: 4, len: 4 }), e = cells.find((q) => q[2] === 2 && q[0] === sa && q[1] === sb); e[3] = CK.shaft; way(2, sa + 3, b0 + 1, 1, 0, 7, 2, { root: parts.indexOf(p) });
  };
  for (let q = 0, miss = 0; miss < 260 && parts.length < 90; q++) { if (!shaft && parts.length >= PLAN.deep) sink(); if (!branch(shaft && q % 5 > 2 ? 2 : 1)) miss++; }
  if (!shaft) sink();
  return { cells, parts, shaft };
}
// Dessin (outil, tests) : # roche, . galerie, o salle, v descenderie ; n : cases creusées.
minePlan.draw = (P, k = 1, n = P.cells.length) => { const G = Array.from({ length: PLAN.A }, () => Array(L).fill(' ')); P.cells.slice(0, n).forEach(([a, b, q, c]) => { if (q === k) G[a][b + PLAN.B] = ' .ov'[c]; }); return G.map((r) => r.join('')).join('\n').trimEnd(); };
