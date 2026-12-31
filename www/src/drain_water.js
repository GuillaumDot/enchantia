// www/src/drain_water.js — L'eau des égouts, simulée (pur, 0 DOM/Three ; aucun aléa). Elle a une source et une pente : les eaux usées du bourg entrent
// en tête du collecteur (plus au lever et au souper, moins par temps de sécheresse), la pluie tombe par chaque bouche, la neige qui fond suit ; tout
// coule de case en case vers l'aval (le bout du collecteur le plus bas du pays), traverse la citerne, qui garde son fond, et sort. Une rigole que
// personne ne cure s'encrasse : l'eau y passe moins vite, monte, et finit par couvrir les quais ; l'orage les couvre toujours un peu. Sous le héros
// (et sous le bourg où il marche), chaque case a sa hauteur d'eau, pas à pas ; ailleurs le niveau se déduit du débit, sans rien calculer.
// La profondeur passe par elem_water.waterDepthAt : on y patauge, on y ralentit, on en sort trempé, un feu s'y noie, comme à un gué.
//   levelOf(s, id) -> m d'eau dans la rigole     .inflow(s, U) -> [eaux usées, pluie] (m par minute)     .clog(s, id) -> encrassement 0..1
//   .flood(s, id) -> 0 : à sec sur les quais ; 1 : on a les pieds dans l'eau ; 2 : il faut remonter (lu sur le débit : le même que le héros soit là ou non)
//   drainDepth(s, X, y) -> m d'eau au-dessus du sol de cette case du fond        flowOf(s, U) -> { ax, dir, lvl, rain } : sens du courant, pour l'écran
//   cureDrain(s, id) : la rigole vient d'être curée (drain_crew.js)              stepDrainWater(s) : à chaque minute (chores.js)
// État : transientOf(s).dwt (rien de sauvé) ; seul l'encrassement se garde, s.w.dcl { bourg : 0..100 }.
import { getNpc } from './state.js';
import { sampleBiome } from './biome.js';
import { airTemp, transientOf } from './climate.js';
import { surfX, UNDER } from './under.js';
import { DK, drainPlan } from './drain_plan.js';
import { LOW, drainUnit } from './drain_map.js';
import { waterDepthAt } from './elem_water.js';

// quay, pool : creux de la rigole et de la citerne sous le quai (m, comme drain_map) ; nook : marche d'un réduit ; base : eaux usées en tête, m par minute ;
// rain : par temps (0 clair … 2 pluie, 3 orage) ; after : ce qui ruisselle encore [m, heures] ; melt : fonte ; iter × drift = une case par minute ;
// mix : mise à niveau entre voisines ; clog : encrassement par jour, par jour de pluie, ce qu'ôte un curage, plafonds, part du courant perdue à 100 % ;
// wet, flood : niveau de la rigole où le quai se mouille, où l'on remonte ; min : sous cette hauteur, la case est sèche ; film, seep : sous film, ce que boivent les joints par minute.
export const DWATER = Object.freeze({ quay: 0.55, pool: 1.1, nook: 0.25, base: Object.freeze({ village: 0.12, town: 0.17, city: 0.22 }), rain: Object.freeze([0, 0, 0.26, 0.56, 0]), after: Object.freeze([0.2, 5]), melt: 0.1,
  iter: 6, drift: 1 / 6, mix: 0.2, clog: Object.freeze({ day: 3, rain: 5, cure: 40, max: Object.freeze({ village: 30, town: 90, city: 90 }), hold: 0.7 }), wet: 0.6, flood: 0.75, min: 0.02, film: 0.05, seep: 0.002 });
const W = DWATER, K = drainPlan.K, P = {}, B = {}, D4 = [[1, 0], [0, 1], [-1, 0], [0, -1]], DRY = { wet: 99, dry: 0, snow: 0 }, now = (s) => s.day * 1440 + s.minute;
const bump = (h, at) => Math.max(0, 1 - Math.abs(h - at) / 2), xy = (k) => [(k | 0) >> 16, (k << 16) >> 16], wet = (k) => k === DK.run || k === DK.pool;
const bedOf = (k) => (k === DK.run ? -W.quay : k === DK.pool ? -W.pool : k === DK.nook ? W.nook : 0), store = (s) => { const T = transientOf(s); return T.dwt || (T.dwt = { sim: new Map(), rev: 0 }); };

function inflow(s, U) {
  const cl = (s.w && s.w.cl) || DRY, h = s.minute / 60, wx = s.weather | 0, use = 0.8 + 0.5 * bump(h, 7.5) + 0.4 * bump(h, 19), dry = Math.max(0.35, 1 - (cl.dry | 0) * 0.08);
  const rain = W.rain[wx] || (W.after[0] * Math.max(0, 1 - (cl.wet ?? 99) / W.after[1])), melt = cl.snow > 0 && airTemp(s) > 2 ? W.melt : 0;
  return [W.base[U.T.kind] * use * dry, (rain + melt) * (U.T.kind === 'village' ? 0.7 : 1)];
}
const clog = (s, id) => (((s.w && s.w.dcl && s.w.dcl[id]) | 0) / 100), hold = (s, id) => 1 - W.clog.hold * clog(s, id);

// Le sens du courant dans le réseau U : les deux bouts du collecteur, l'aval est le plus bas du pays (lu sur la graine : il ne change jamais).
function ends(s, U) {
  if (U.wEnds) return U.wEnds; const at = U.plan.at, R = [...at].filter(([, v]) => wet(v)).map(([k]) => k).sort((a, b) => a - b), tip = [];
  for (const k of R) { const [x, y] = xy(k); if (at.get(k) === DK.run && D4.filter(([a, b]) => wet(at.get(K(x + a, y + b)))).length <= 1) tip.push(k); }
  const low = (k) => { const [x, y] = xy(k); return sampleBiome(s.seed, x, y, B).e; }, out = tip.length ? tip.reduce((m, k) => (low(k) < low(m) ? k : m)) : R[0], rank = new Map([[out, 0]]), Q = [out];
  for (let h = 0; h < Q.length; h++) { const [x, y] = xy(Q[h]), r = rank.get(Q[h]); for (const [a, b] of D4) { const k = K(x + a, y + b); if (wet(at.get(k)) && !rank.has(k)) { rank.set(k, r + 1); Q.push(k); } } }
  const src = Q.length ? Q.filter((k) => at.get(k) === DK.run).reduce((m, k) => (rank.get(k) > rank.get(m) ? k : m), out) : out, a = xy(out), b = xy(src), ax = U.plan.ax;
  return (U.wEnds = { out, src, rank, ax, dir: Math.sign(a[ax] - b[ax]) || 1 });
}

// Le niveau sans rien calculer : ce qui entre sort au même pas, freiné par ce qui encombre la rigole.
const calm = (s, id) => { const U = drainUnit(s, id); if (!U) return 0; const q = inflow(s, U); return (q[0] + q[1]) / hold(s, id); };
export function levelOf(s, id) { const S = store(s).sim.get(id); return S && S.t === now(s) ? S.lvl : calm(s, id); }
levelOf.inflow = inflow; levelOf.clog = clog;
levelOf.flood = (s, id) => { const l = calm(s, id); return l >= W.flood ? 2 : l >= W.wet ? 1 : 0; };
const still = (k, l) => { const d = k === DK.run ? l : k === DK.pool ? l + W.pool - W.quay : l - W.quay - bedOf(k); return d > W.min ? d : 0; }; // une case au repos, pour ce niveau de la rigole

function build(s, U) {
  const at = U.plan.at, E = ends(s, U), C = [...at.keys()].sort((a, b) => a - b), I = new Map(C.map((k, i) => [k, i])), n = C.length, kind = new Uint8Array(n), bed = new Float32Array(n), nb = new Int32Array(n * 4).fill(-1), down = new Int32Array(n).fill(-1), run = [];
  C.forEach((k, i) => {
    const [x, y] = xy(k), v = at.get(k); kind[i] = v; bed[i] = bedOf(v); if (v === DK.run) run.push(i); let r = E.rank.get(k);
    D4.forEach(([a, b], j) => { const q = K(x + a, y + b), o = I.get(q); if (o === undefined) return; nb[i * 4 + j] = o; const ro = E.rank.get(q); if (r !== undefined && ro !== undefined && ro < r) { r = ro; down[i] = o; } });
  });
  const drop = U.mouths.map((m) => run.reduce((b, i) => { const [x, y] = xy(C[i]), [u, v] = xy(C[b]); return Math.max(Math.abs(x - m.x), Math.abs(y - m.y)) < Math.max(Math.abs(u - m.x), Math.abs(v - m.y)) ? i : b; }, run[0])).filter((i) => i !== undefined);
  const S = { id: U.id, I, n, kind, bed, nb, down, run, drop, src: I.get(E.src), out: I.get(E.out), d: new Float32Array(n), f: new Float32Array(n), t: -1, lvl: 0 }, l = calm(s, U.id);
  for (let i = 0; i < n; i++) S.d[i] = still(kind[i], l); return S;
}

// Une minute : ce qui entre, le courant (une case par minute dans la rigole, et dans la citerne ce qui dépasse le seuil), la mise à niveau entre voisines.
function step(s, S, U) {
  const [a, b] = inflow(s, U), h = hold(s, U.id), { d, f, bed, nb, down, kind, n } = S, lip = W.pool - W.quay;
  for (let it = 0; it < W.iter; it++) {
    f.fill(0); if (S.src !== undefined) f[S.src] += a / W.iter; for (const i of S.drop) f[i] += b / W.iter / S.drop.length;
    for (let i = 0; i < n; i++) {
      const di = d[i]; if (di <= 0) continue; const live = kind[i] === DK.run ? di : kind[i] === DK.pool ? di - lip : 0, e = bed[i] + di;
      if (live > 0 && (down[i] >= 0 || i === S.out)) { const m = live * W.drift * h, j = down[i]; f[i] -= m; if (j >= 0) f[j] += m; } // un bout de rigole coupé du collecteur par une échelle : une eau morte
      for (let k = 0; k < 4; k++) { const o = nb[i * 4 + k]; if (o < 0) continue; const eo = bed[o] + d[o]; if (e <= eo) continue; const m = Math.min(e - eo, e - Math.max(bed[i], bed[o])) * W.mix * (live > 0 ? 1 - W.drift : 1); if (m > 0) { f[i] -= m; f[o] += m; } }
    }
    for (let i = 0; i < n; i++) d[i] = Math.max(0, d[i] + f[i]);
  }
  let sum = 0; for (const i of S.run) sum += d[i]; S.lvl = S.run.length ? sum / S.run.length : 0; S.t = now(s);
  if (S.lvl < W.quay - 0.03) for (let i = 0; i < n; i++) if (bed[i] >= 0 && d[i] > 0 && d[i] < W.film) d[i] = Math.max(0, d[i] - W.seep); // la rigole rentrée dans son lit, les flaques des dalles s'en vont par les joints
}

export function drainDepth(s, X, y) {
  if (X >= LOW) return 0; const U = drainUnit.at(s, X, y); if (!U) return 0; const k = K(surfX(X), y), S = store(s).sim.get(U.id);
  if (S && S.t === now(s)) { const i = S.I.get(k), d = i === undefined ? 0 : S.d[i]; return d > W.min ? d : 0; }
  return still(U.plan.at.get(k), calm(s, U.id));
}
export function flowOf(s, U) { const E = ends(s, U); return { ax: E.ax, dir: E.dir, lvl: levelOf(s, U.id), rain: inflow(s, U)[1] }; }
flowOf.rev = (s) => store(s).rev;
export function cureDrain(s, id, k = W.clog.cure) { if (!s.w || !s.w.dcl || !s.w.dcl[id]) return 0; const v = Math.max(0, s.w.dcl[id] - k); if (v) s.w.dcl[id] = v; else delete s.w.dcl[id]; return v; }

// À chaque minute. Le héros sur un bourg ou dessous : son réseau se calcule case par case ; il s'en va : on l'oublie.
export function stepDrainWater(s) {
  const T = store(s), D = drainUnit.reg(s); T.rev++;
  if (s.minute === 0 && s.w) { const wet = ((s.w.cl && s.w.cl.wet) ?? 99) < 24, C = s.w.dcl || (s.w.dcl = {}); for (const q of D.L) { const v = Math.min(W.clog.max[q.T.kind], (C[q.id] | 0) + W.clog.day + (wet ? W.clog.rain : 0)); if (v) C[q.id] = v; } } // un jour de plus sans curage
  if (!(s.playerIdx >= 0)) { T.sim.clear(); return 0; } const p = getNpc(s, s.playerIdx, P), mine = p.gridX < UNDER.EDGE && p.gridX >= LOW, x = p.gridX < LOW ? surfX(p.gridX) : p.gridX, y = p.gridY; let n = 0;
  for (const q of D.L) {
    if (mine || x < q.x0 || x > q.x1 || y < q.y0 || y > q.y1) { T.sim.delete(q.id); continue; } const U = drainUnit(s, q.id); if (!U) continue;
    let S = T.sim.get(q.id); if (!S || S.t < now(s) - 1) T.sim.set(q.id, (S = build(s, U))); step(s, S, U); n++;
  }
  return n;
}
waterDepthAt.under = drainDepth;
