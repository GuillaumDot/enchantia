#!/usr/bin/env node
// tools/gates.mjs — Passer chaque portail de chaque bourg comme le héros (cœur pur sous Node, vrais pas dispatchIntent, vraie simulation) :
// dehors -> dedans puis dedans -> dehors, au stick (droit devant, glisse sur l'obstacle comme input_move.js) et au tap (pathTo).
//   node tools/gates.mjs [--seed 7] [--seeds 1,2,3] [--hour 10] [--days 0] [--list] [--town brumeval]
// --days N : fait vivre le monde N jours avant (la peur des brigands ferme les portes). --list : chaque portail, sinon les échecs seuls.
// Causes : « porte » (battants clos), « décor » (case fermée dans le passage), « gens » (quelqu'un tient la case), « chemin » (aucun trajet).
import { pathToFileURL } from 'url';
import { spawnSync } from 'child_process';
import { srcDir } from './lib/repo.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
if (opt('--seeds')) { // une graine = un processus (les bourgs sont figés au chargement)
  const rest = argv.filter((a, i) => a !== '--seeds' && argv[i - 1] !== '--seeds'); let bad = 0;
  for (const q of opt('--seeds').split(',')) { const r = spawnSync(process.execPath, [process.argv[1], ...rest, '--seed', q], { encoding: 'utf8' }); process.stdout.write(r.stdout + (r.status > 1 ? r.stderr : '')); if (r.status) bad = 1; }
  process.exit(bad);
}
const seed = +opt('--seed', 7) >>> 0, hour = +opt('--hour', 10), days = +opt('--days', 0), all = argv.includes('--list'), only = (opt('--town', '') || '').toLowerCase();
globalThis.ENCHANTIA_SEED = seed;
const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const [core, state, grid, collide, town, IN, D, GR, GF, GP, CR, DW, CO] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'interiors', 'doors', 'gate_rule', 'gate_frame', 'gameplay', 'crowd', 'data_world', 'combat'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Passant' }); core.installSim(s);
const p = s.playerIdx, FL = DW.MATH_CAPS.FLAGS, N = {}, me = () => state.getNpc(s, p, N);
const tick = (n) => { for (let i = 0; i < n; i++) { core.simTick(s); s.combat = null; } state.drainSimEvents(s); };
const care = () => { const n = me(); state.setNpc(s, p, { hp: n.maxHp, hunger: 20, thirst: 20, cold: 0, fatigue: 0, bitFlags: (n.bitFlags | FL.ALIVE) & ~(FL.DEAD | FL.COMBAT | FL.ASLEEP) }); };
while (s.day < 1 + days) { tick(10); if (s.minute % 60 === 0) care(); if (s.combat) s.combat = null; }

const lvlOf = (id) => GR.filterOf(s, id), T = (id) => town.SETTLEMENTS[id];
const clear = (f, x, y) => { const L = Math.max(1, Math.ceil(Math.hypot(x - f.x, y - f.y) * 2)); for (let k = 0; k < L; k++) { const a = Math.round(x + (f.x - x) * k / L), b = Math.round(y + (f.y - y) * k / L); if (s.blocked(a, b) && Math.hypot(a - f.x, b - f.y) > 1.6) return false; } return true; }; // la porte se voit d'ici
function spot(f, sg, see) { // une case libre dans l'axe de la porte, à 5-7 cases, d'où la porte est atteignable
  for (const d of [6, 5, 4, 3, 7, 2, 8]) for (const w of [0, 1, -1, 2, -2]) { const x = Math.round(f.x + f.nx * sg * d + f.tx * w), y = Math.round(f.y + f.ny * sg * d + f.ty * w); if (!s.blocked(x, y) && (!see || clear(f, x, y)) && !IN.gateAt(x, y) && !IN.roomAt(x, y) && collide.occupantAt(s, x, y, p) < 0) return [x, y]; }
  return null;
}
function why(g, dx, dy) { // ce qui arrête le pas
  const n = me(), at = [[dx, dy], [dx, 0], [0, dy]].map(([a, b]) => [n.gridX + a, n.gridY + b]).filter(([x, y]) => x !== n.gridX || y !== n.gridY);
  if (at.some(([x, y]) => { const q = IN.gateAt(x, y); return q && !D.isOpen(s, 'g' + q.id); })) return 'porte';
  if (at.some(([x, y]) => collide.occupantAt(s, x, y, p) >= 0)) return 'gens';
  return 'décor';
}
function step(dx, dy) {
  for (const [a, b] of [[dx, dy], [dx, 0], [0, dy]]) { if (!a && !b) continue; const r = state.dispatchIntent ? state.dispatchIntent(s, { type: 'move', idx: p, dx: a, dy: b }) : GP.dispatchIntent(s, { type: 'move', idx: p, dx: a, dy: b }); if (r && r.t !== 'reject') return true; }
  const n = me(); if (D.bumpDoor(s, p, dx, dy)) return false;
  const [ex, ey] = CR.makeWay.on(s, p, dx, dy), w = CR.makeWay(s, p, n.gridX + ex, n.gridY + ey), hk = n.gridX + ',' + n.gridY + ',' + ex + ',' + ey; if (w) return w === 'swap'; // comme input_move.js : « Pardon ! », puis on passe à côté
  const q = step.hk === hk ? CR.makeWay.past(s, p, n.gridX + ex, n.gridY + ey) : null, o = step.hk === hk && !q ? CR.makeWay.round(s, p, ex, ey) : null; step.hk = hk; if (o) { const r = GP.dispatchIntent ? GP.dispatchIntent(s, { type: 'move', idx: p, dx: o[0], dy: o[1] }) : state.dispatchIntent(s, { type: 'move', idx: p, dx: o[0], dy: o[1] }); return !!r && r.t !== 'reject'; } return !!q;
}
function walk(g, from, sg, tap) { // sg = +1 : on finit dehors ; -1 : dedans
  const f = g.f, to = spot(f, sg), stop = {}; state.setNpc(s, p, { gridX: from[0], gridY: from[1] }); tick(6); if (!to) return { ok: false, why: 'chemin' };
  const side = () => { const n = me(); return ((n.gridX - f.x) * f.nx + (n.gridY - f.y) * f.ny) * sg; };
  for (let k = 0; k < 60; k++) {
    care(); { const q = me(); if (side() > 0.9 && !IN.gateAt(q.gridX, q.gridY)) return { ok: true, n: k }; } // de l'autre côté, hors de la voûte
    const n = me(); let dx, dy;
    if (tap) { const P = collide.pathTo(s, n.gridX, n.gridY, to[0], to[1]); if (!P.length) return { ok: false, why: 'chemin', at: [n.gridX, n.gridY] }; dx = P[0][0] - n.gridX; dy = P[0][1] - n.gridY; } else { // le joueur vise le milieu de la voûte, puis droit devant
      const v = side(), ax = v < -0.6 ? f.x - n.gridX : f.nx * sg, ay = v < -0.6 ? f.y - n.gridY : f.ny * sg, o = Math.round(Math.atan2(ay, ax) / (Math.PI / 4)) * Math.PI / 4; dx = Math.round(Math.cos(o)); dy = Math.round(Math.sin(o));
    }
    if (!step(dx, dy)) { const w = why(g, dx, dy); stop[w] = (stop[w] | 0) + 1; }
    tick(3);
  }
  const n = me(); return { ok: false, why: Object.entries(stop).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', ') || 'chemin', at: [n.gridX, n.gridY] };
}
let ko = 0, n = 0; const lines = [];
for (const g of IN.GATES) {
  const t = T(g.town); if (only && !(t.name + ' ' + t.key).toLowerCase().includes(only)) continue;
  const post = g.cells.length <= 2, row = [];
  for (const sg of [-1, 1]) for (const tap of [false, true]) {
    s.minute = hour * 60; const from = spot(g.f, -sg, true) || spot(g.f, -sg); n++;
    const r = from ? walk(g, from, sg, tap) : { ok: false, why: 'départ' }; if (!r.ok) ko++;
    row.push((sg < 0 ? 'entrer' : 'sortir') + (tap ? ' tap ' : ' stick ') + (r.ok ? 'ok' : '✗ ' + r.why + (r.at ? ' en ' + r.at : '')));
  }
  if (all || row.some((q) => q.includes('✗'))) lines.push(`  ${t.name} g${g.id}${post ? ' (poterne)' : ''} ${g.f.x.toFixed(1)},${g.f.y.toFixed(1)} filtre ${lvlOf(g.town)} : ${row.join(' · ')}`);
}
console.log(`graine ${seed}, ${days} j, ${hour} h : ${n - ko}/${n} passages\n` + lines.join('\n'));
process.exit(ko ? 1 : 0);
