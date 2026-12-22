#!/usr/bin/env node
// tools/ramparts.mjs — Marche-t-on d'un bout à l'autre des remparts ? (Node, sur les triangles des modèles posés, sans rendu.) Le long de chaque
// ronde (rampart.routeTo), tous les 10 cm : y a-t-il un dallage sous les pieds (à 25 cm près), et rien au travers du corps (torse : 0,15 m de rayon) ?
//   node tools/ramparts.mjs                    tous les lieux de la graine 7
//   node tools/ramparts.mjs --seeds 7,11,4242 [--town brumeval] [--list]     --list : chaque défaut, en repère de sa pièce
// Sol plat : la pente ne change que la hauteur des pièces. Code de sortie 1 au premier trou de plus de 45 cm ou corps dans la pierre.
import { pathToFileURL, fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
import path from 'path';
import { ROOT } from './lib/repo.mjs';
import { glb, tris } from './lib/glb.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, seeds = opt('--seeds', '7').split(',').map(Number), list = argv.includes('--list');
if (seeds.length > 1) { let ko = 0; for (const s of seeds) try { process.stdout.write(execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--seeds', String(s), ...(list ? ['--list'] : []), ...(opt('--town') ? ['--town', opt('--town')] : [])])); } catch (e) { process.stdout.write(e.stdout || ''); ko = 1; } process.exit(ko); }
globalThis.ENCHANTIA_SEED = seeds[0];
const imp = (m) => import(pathToFileURL(path.join(ROOT, 'www/src', m + '.js')).href), [town, R] = await Promise.all(['settlement', 'rampart'].map(imp));
const G = new Map(), geo = (k) => { if (!G.has(k)) G.set(k, tris(glb(path.join(ROOT, 'www/models', k + '.glb')))); return G.get(k); };
const flat = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Triangles de la pièce p dans le monde (m) : étirés, tournés, posés.
function placed(p) {
  if (p.tri) return p.tri; const c = Math.cos(p.rot), s = Math.sin(p.rot), sy = p.sy || (p.k === 'gate' ? 1 + (p.sx - 1) * 0.45 : 1);
  return (p.tri = geo(p.key).map((t) => t.map(([x, y, z]) => { x *= p.sx; if (p.k === 'gate') z *= 1.25; return [p.x * 2 + x * c + z * s, y * sy, p.y * 2 - x * s + z * c]; })));
}
function yAt(T, x, z) { // hauteur du triangle à l'aplomb de (x, z), ou null
  const [a, b, c] = T, d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) return null;
  const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; return u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6 ? null : u * a[1] + v * b[1] + (1 - u - v) * c[1];
}
const seg = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l)) : 0; return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); };
function clip(T, y0, y1) { let P = T; for (const [y, s] of [[y0, 1], [y1, -1]]) { const Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = (a[1] - y) * s, db = (b[1] - y) * s; if (da >= 0) Q.push(a); if (da * db < 0) { const k = da / (da - db); Q.push(a.map((v, j) => v + (b[j] - v) * k)); } } P = Q; if (!P.length) return P; } return P; }
let ko = 0;
for (const t of town.SETTLEMENTS) {
  if (opt('--town') && !flat(t.name).includes(flat(opt('--town')))) continue; const M = R.rampartOf(t); if (!M) continue;
  for (const b of M.planks) M.L.push({ k: 'plank', key: 'rampart_plank', x: b.x, y: b.y, rot: b.rot, sx: b.len, sy: b.h, z: 0 });
  const bad = {}, note = (what, p, x, z, h) => { const c = Math.cos(p.rot), s = Math.sin(p.rot), dx = x - p.x * 2, dz = z - p.y * 2, k = `${what} ${p.key}`; (bad[k] || (bad[k] = [])).push(`${(dx * c - dz * s).toFixed(2)},${h.toFixed(2)},${(dx * s + dz * c).toFixed(2)}${leg}`); };
  let n = 0, hole = 0, body = 0;
  let leg = ''; const probe = (x, z, h, own, foot) => { // foot : pieds au sol exigés (sauf au-dessus d'une trappe qu'on enjambe)
    n++; const c = Math.cos(own.rot), s = Math.sin(own.rot), dx = x - own.x * 2, dz = z - own.y * 2, lz = dx * s + dz * c; let ok = !foot || (own.k === 'tower' && h > 4.5 && Math.abs(dx * c - dz * s) < 0.34 && lz > 0.4 && lz < 1.13), hit = null;
    for (const p of M.L) { if (Math.hypot(p.x * 2 - x, p.y * 2 - z) > 6.5) continue; for (const T of placed(p)) {
      const lo = Math.min(T[0][1], T[1][1], T[2][1]), hi = Math.max(T[0][1], T[1][1], T[2][1]); if (hi < h - 0.3 || lo > h + 1.75) continue; if (Math.min(T[0][0], T[1][0], T[2][0]) > x + 0.2 || Math.max(T[0][0], T[1][0], T[2][0]) < x - 0.2 || Math.min(T[0][2], T[1][2], T[2][2]) > z + 0.2 || Math.max(T[0][2], T[1][2], T[2][2]) < z - 0.2) continue;
      if (!ok) { const y = yAt(T, x, z); if (y !== null && Math.abs(y - h) < 0.25) ok = true; }
      if (!hit && hi > h + 0.45 && lo < h + 1.65) { const P = clip(T, h + 0.45, h + 1.65); for (let i = 0; i < P.length && !hit; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (seg(x, z, [a[0], a[2]], [b[0], b[2]]) < 0.15) hit = p; } }
    } }
    if (!ok) { hole++; note('trou', own, x, z, h); } if (hit) { body++; note('corps', hit, x, z, h); } return ok;
  };
  const walk = (from, W, own) => { let [x0, y0, h0] = from, run = 0; for (const [x, y, h, m] of W) { const d = Math.hypot(x - x0, y - y0) * 2, k = Math.max(1, Math.ceil(d / 0.1)); if (m === 'climb') { x0 = x; y0 = y; h0 = h; continue; } for (let j = 1; j <= k; j++) { const u = j / k, ok = probe((x0 + (x - x0) * u) * 2, (y0 + (y - y0) * u) * 2, h, own, true); run = ok ? 0 : run + d / k; if (run > 0.45) ko = 1; } x0 = x; y0 = y; h0 = h; } };
  for (const a of M.arcs) for (const k of a.ks) { const q = M.nx[k]; if (q < 0) continue; const A = M.pos[k], B = M.pos[q]; leg = `<${k} ${A.p.k}-${q} ${B.p.k}>`; walk([A.x, A.y, A.h], R.routeTo(A, B), B.p.k === 'tower' ? B.p : A.p); }
  for (const A of M.acc) { const o = M.pos[A.k]; walk([A.land[0], A.land[1], A.h], [[o.x, o.y, o.h, '']], A.p); }
  if (body > 2) ko = 1;
  console.log(`${seeds[0]} ${t.name.padEnd(18)} ${M.pos.length} places, ${n} points : ${hole} sans dallage, ${body} dans la pierre ; ${M.planks.length} passerelle(s), ${M.arcs.length} tronçon(s)${M.arcs.every((a) => a.loop) ? ' bouclé(s)' : ''}`);
  for (const k in bad) console.log(`     ${k} ×${bad[k].length}${list ? ' ' + bad[k].slice(0, 12).join(' | ') : ''}`);
}
process.exit(ko);
