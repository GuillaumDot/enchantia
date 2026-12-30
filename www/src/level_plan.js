// www/src/level_plan.js — Le plan d'un étage ou d'une cave (pur) : tout part de la cage d'escalier, la même case à tous les niveaux. Un petit
// niveau se coupe en deux (le palier et une chambre) ; un grand s'ouvre sur un couloir qui passe devant l'escalier, avec des pièces de part et
// d'autre, chacune sa porte. Les cloisons sont minces : elles courent entre deux cases et n'en prennent aucune. Chaque pièce se meuble ensuite
// selon ce qu'elle est (level_kind.js) ; un meuble n'est posé que si l'on atteint encore tout depuis le devant de l'escalier : cases, portes et meubles.
// levelPlan({ w, dp, st: [lx, lz] (la cage), fr: [lx, lz] (la case d'où on la prend), spec, seed }) -> { items (comme room_plan), walls: [[lx, lz, axe]], doors: [[lx, lz, axe]], rooms }.
// Repère de la pièce : lx le long de la façade, lz = 1 rangée de la porte ; une cloison d'axe 0 sépare (lx, lz) de (lx + 1, lz), d'axe 1 de (lx, lz + 1).
import { FOOT_DATA } from './foot_data.js';

const D4 = [[0, 1], [1, 0], [-1, 0], [0, -1]], D8 = [...D4, [1, 1], [-1, 1], [1, -1], [-1, -1]], GAP = 0.05; // jeu entre un meuble et son mur (cases) : la demi-épaisseur d'une cloison
const back = (k, sc) => { const f = FOOT_DATA[k]; return f ? (-f[2] * sc) / 2 : 0.25; }, half = (k, sc) => { const f = FOOT_DATA[k]; return f ? (Math.max(-f[0], f[1]) * sc) / 2 : 0.3; };
const RQ = (nx, nz) => (nz > 0 ? 0 : nx > 0 ? 1 : nx < 0 ? -1 : 2);
const hash = (a, b) => { let h = Math.imul(a ^ 0x5bd1e995, 73856093) ^ Math.imul(b + 1, 19349663); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

// Longueur L partagée en n morceaux presque égaux : [[début, fin], …]
const cutUp = (L, n) => { const out = []; for (let k = 0, a = 0; k < n; k++) { const b = Math.round(((k + 1) * L) / n); out.push([a, b - 1]); a = b; } return out; };

// Tout se parcourt-il depuis la case de devant (fi, fj), sans passer par la cage (si, sj) ? part : la pièce de chaque case ; D : les portes.
function linked(w, dp, si, sj, fi, fj, part, D) {
  const at = (i, j) => j * w + i, G = new Set(D.map(([i, j, ax]) => at(i, j) * 2 + ax)), seen = new Set([at(si, sj), at(fi, fj)]), q = [[fi, fj]]; if (part[at(si, sj)] !== part[at(fi, fj)]) return false;
  while (q.length) { const [i, j] = q.pop(); for (const [a, b] of D4) { const u = i + a, v = j + b, c = at(u, v); if (u < 0 || v < 0 || u >= w || v >= dp || seen.has(c) || (part[at(i, j)] !== part[c] && !G.has(at(Math.min(i, u), Math.min(j, v)) * 2 + (b ? 1 : 0)))) continue; seen.add(c); q.push([u, v]); } }
  return seen.size === w * dp;
}
const parts = (w, dp, R, s) => { const P = new Int8Array(w * dp).fill(-1); R.forEach((r, k) => { for (let j = r[1]; j <= r[3]; j++) for (let i = r[0]; i <= r[2]; i++) P[j * w + i] = k; }); P[s] = 0; return P; }; // la cage est toujours du côté du palier

// Découpe w x dp cases (i, j comptés du coin du fond à gauche) autour de la cage d'escalier (si, sj), qui se prend de la case (fi, fj) : pièces
// [i0, j0, i1, j1], la première est le palier, et portes [i, j, axe]. Un découpage qui couperait le passage est écarté ; à défaut, une seule pièce.
function carve(w, dp, si, sj, fi, fj, spec, rnd) {
  const all = [0, 0, w - 1, dp - 1], one = { R: [all], D: [] }, ok = (q) => linked(w, dp, si, sj, fi, fj, parts(w, dp, q.R, sj * w + si), q.D);
  if (spec.open) return one;
  if (w * dp < 15) { // une cloison : le palier garde l'escalier et une case au moins, la chambre a le reste
    const L = [];
    for (let ax = 0; ax < 2; ax++) for (let c = 0; c < (ax ? dp : w) - 1; c++) {
      const A = ax ? [0, 0, w - 1, c] : [0, 0, c, dp - 1], B = ax ? [0, c + 1, w - 1, dp - 1] : [c + 1, 0, w - 1, dp - 1], inA = ax ? sj <= c : si <= c, land = inA ? A : B, bed = inA ? B : A;
      const a = (bed[2] - bed[0] + 1) * (bed[3] - bed[1] + 1), sc = -Math.abs(a - w * dp * 0.62) + rnd(40 + ax * 9 + c) * 0.5; if (w * dp - a >= 3 && a >= 4) L.push({ land, bed, ax, c, sc });
    }
    L.sort((a, b) => b.sc - a.sc);
    for (const q of L) { // la porte n'est pas en face de l'escalier
      const n = q.ax ? w : dp, o = q.ax ? si : sj, at0 = o + 1 + ((rnd(7) * (n - 1)) | 0);
      for (let k = 0; k < n; k++) { const at = (at0 + k) % n, P = { R: [q.land, q.bed], D: [q.ax ? [at, q.c, 1] : [q.c, at, 0]] }; if (ok(P)) return P; }
    }
    return one;
  }
  // Le couloir passe par la cage et la case de devant (la cage au bout) ; si elle le barrait, il passe devant elle, en alcôve.
  const row = fj === sj; for (const [H, c] of row ? [[true, sj], [false, fi]] : [[false, si], [true, fj]]) { const P = halls(w, dp, H, c, H ? si : sj, spec, rnd); if (ok(P)) return P; }
  return one;
}
function halls(w, dp, H, c, no, spec, rnd) { // couloir le long de la façade (H) ou du fond à la façade, sur la ligne c ; no : pas de porte au droit de la cage
  const R = [H ? [0, c, w - 1, c] : [c, 0, c, dp - 1]], D = [];
  for (const s of [0, 1]) {
    const L = H ? w : dp, d = s ? (H ? dp : w) - 1 - c : c; if (!d) continue;
    for (const [a, b] of cutUp(L, Math.max(1, Math.round(L / (d === 1 ? 3 : spec.wide || 2.5))))) {
      let at = Math.min(b, a + ((rnd(11 + s * 5 + a) * (b - a + 1)) | 0)); if (at === no) at = at < b ? at + 1 : Math.max(a, at - 1);
      const box = (p, q) => (H ? [a, p, b, q] : [p, a, q, b]), gate = (e) => D.push(H ? [at, e, 1] : [e, at, 0]), lo = s ? c + 1 : 0, hi = lo + d - 1;
      if (d >= 4 && (b - a + 1) * d >= 8 && !spec.long) { const m = s ? lo + (d >> 1) - 1 : hi - (d >> 1); R.push(s ? box(lo, m) : box(m + 1, hi), s ? box(m + 1, hi) : box(lo, m)); gate(m); } else R.push(box(lo, hi)); // une pièce profonde a son antichambre
      gate(s ? lo - 1 : hi);
    }
  }
  return { R, D };
}

export function levelPlan({ w, dp, st, fr, spec, seed = 0 }) {
  const hw = (w - 1) >> 1, z0 = 2 - dp, si = st[0] + hw, sj = st[1] - z0, fi = fr[0] + hw, fj = fr[1] - z0, rnd = (k) => hash(seed, k), { R, D } = carve(w, dp, si, sj, fi, fj, spec, rnd);
  const at = (i, j) => (i >= 0 && j >= 0 && i < w && j < dp ? j * w + i : -1), S = at(si, sj), part = parts(w, dp, R, S), keep = new Set([S, at(fi, fj)]), gates = new Set(), cut = new Set(), walls = [], full = new Map(), items = [];
  for (const [i, j, ax] of D) { gates.add(at(i, j) * 2 + ax); keep.add(at(i, j)); keep.add(ax ? at(i, j + 1) : at(i + 1, j)); }
  for (let j = 0; j < dp; j++) for (let i = 0; i < w; i++) for (let ax = 0; ax < 2; ax++) { const a = at(i, j), b = ax ? at(i, j + 1) : at(i + 1, j); if (b >= 0 && b !== a && (ax || i < w - 1) && part[a] !== part[b] && !gates.has(a * 2 + ax)) { cut.add(a * 2 + ax); walls.push([i - hw, j + z0, ax]); } }
  const shut = (i, j, di, dj) => cut.has((di + dj > 0 ? at(i, j) : at(i + di, j + dj)) * 2 + (dj ? 1 : 0)); // cloison entre (i, j) et sa voisine en croix
  const sees = (i, j, di, dj) => (di && dj ? !shut(i, j, di, 0) && !shut(i, j, 0, dj) && !shut(i + di, j, 0, dj) && !shut(i, j + dj, di, 0) : !shut(i, j, di, dj));
  const ok = () => { // tout s'atteint depuis la case de devant, sans marcher dans la cage : les cases libres (en croix), puis chaque meuble utile depuis l'une d'elles
    const seen = new Set([at(fi, fj)]), q = [[fi, fj]];
    while (q.length) { const [i, j] = q.pop(); for (const [a, b] of D4) { const c = at(i + a, j + b); if (c >= 0 && c !== S && !seen.has(c) && !full.has(c) && !shut(i, j, a, b)) { seen.add(c); q.push([i + a, j + b]); } } }
    if (seen.size !== w * dp - 1 - full.size) return false;
    return items.every((it) => !it.use || it.use === 'table' || D8.some(([a, b]) => { const c = at(it.i + a, it.j + b); return c >= 0 && seen.has(c) && sees(it.i, it.j, a, b); }));
  };
  const drop = (it) => { items.splice(items.indexOf(it), 1); full.delete(at(it.i, it.j)); };
  const put = (k, use, sc, i, j, nx, nz, mid, loose) => {
    const lx = i - hw, lz = j + z0, bk = 0.5 - back(k, sc) - GAP, wallAt = (a, b) => at(i + a, j + b) < 0 || shut(i, j, a, b), sx = nz && !mid ? (wallAt(-1, 0) ? -1 : wallAt(1, 0) ? 1 : 0) : 0, sz = nx && !mid ? (wallAt(0, -1) ? -1 : wallAt(0, 1) ? 1 : 0) : 0, sd = Math.max(0, 0.5 - half(k, sc) - GAP); // contre son mur, et contre celui d'à côté dans un coin
    const it = { k, use, sc, lx, lz, px: mid ? lx : lx - nx * bk + sx * sd, pz: mid ? lz : lz - nz * bk + sz * sd, rq: RQ(nx, nz), i, j, room: part[at(i, j)] };
    items.push(it); if (use) full.set(at(i, j), it); if (!loose && !ok()) { drop(it); return null; } return it;
  };
  const seats = (t, n) => { let m = 0; for (const [a, b] of D4) { const i = t.i + a, j = t.j + b, c = at(i, j); if (m >= n || c < 0 || full.has(c) || keep.has(c) || shut(t.i, t.j, a, b)) continue; const it = put('int_chair_wood', 'seat', 1, i, j, -a, -b, 1); if (it) { it.px = it.lx - a * 0.18; it.pz = it.lz - b * 0.18; it.tx = t.px; it.tz = t.pz; m++; } } return m; };
  // Meuble les pièces : la plus grande prend le premier programme, ainsi de suite ; celle de l'escalier a le sien.
  const area = (r) => (r[2] - r[0] + 1) * (r[3] - r[1] + 1), order = R.map((r, k) => k).slice(1).sort((a, b) => area(R[b]) - area(R[a]) || a - b), names = [spec.land ? spec.land[0] : spec.name];
  const furnish = (k, wishes, share) => {
    const r = R[k], cells = []; for (let j = r[1]; j <= r[3]; j++) for (let i = r[0]; i <= r[2]; i++) cells.push([i, j]);
    const cap = Math.floor(cells.length * share); let used = 0;
    for (const [m, use, where, sc = 1, n = 0] of wishes) {
      if (where === 'R') { items.push({ k: m, use: '', sc, lx: (r[0] + r[2]) / 2 - hw, lz: (r[1] + r[3]) / 2 + z0, px: (r[0] + r[2]) / 2 - hw, pz: (r[1] + r[3]) / 2 + z0, rq: r[2] - r[0] > r[3] - r[1] ? 1 : 0, i: -9, j: -9, room: k }); continue; }
      if (use && used >= cap) continue;
      const slots = [];
      for (const [i, j] of cells) {
        const c = at(i, j); if (full.has(c) || keep.has(c) || (!use && items.some((q) => q.i === i && q.j === j))) continue;
        const W = D4.filter(([a, b]) => at(i + a, j + b) < 0 || shut(i, j, a, b)), out = (a, b) => at(i + a, j + b) < 0; if (where === 'M' ? W.length : !W.length) continue;
        if (where === 'M') { slots.push([i, j, 0, 1, rnd(c * 3 + 5), 1]); continue; }
        for (const [a, b] of W) { const f = at(i - a, j - b), face = f >= 0 && f !== S && !shut(i, j, -a, -b) && !full.has(f); slots.push([i, j, -a, -b, (where === 'C' ? W.length * 2 : 0) + (out(a, b) ? 1.5 : 0) + (face ? 2 : 0) + rnd(c * 7 + a * 2 + b + 9), 0]); } // de face sur une case libre, adossé au mur de la maison plutôt qu'à une cloison
      }
      slots.sort((a, b) => b[4] - a[4]);
      for (const [i, j, nx, nz, , mid] of slots) { const it = put(m, use, sc, i, j, nx, nz, mid, n > 0); if (!it) continue; if (n && !seats(it, n)) { drop(it); continue; } if (n && !ok()) { items.filter((q) => q.tx === it.px && q.tz === it.pz).forEach(drop); drop(it); continue; } used += use ? 1 : 0; break; }
    }
  };
  const L = spec.rooms || []; order.forEach((k, n) => { const p = L.length ? L[n < L.length ? n : L.length - 1 - ((n - L.length) % Math.max(1, Math.min(L.length, spec.again || 1)))] : ['', []]; names[k] = p[0]; furnish(k, p[1], 0.62); }); // plus de pièces que de programmes : les derniers se répètent
  furnish(0, spec.land ? spec.land[1] : [], spec.open ? spec.share || 0.5 : R.length > 1 && w * dp >= 15 ? 0.34 : 0.5);
  const e = ([i, j, ax]) => [i - hw, j + z0, ax]; return { items, walls, doors: D.map(e), rooms: R.map((r, k) => ({ x0: r[0] - hw, z0: r[1] + z0, x1: r[2] - hw, z1: r[3] + z0, name: names[k] || '' })) };
}
