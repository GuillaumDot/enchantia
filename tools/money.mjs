#!/usr/bin/env node
// tools/money.mjs — L'argent total de l'île, jour par jour : il ne doit ni fondre ni gonfler sans raison (fuite = un paiement qui
// détruit des pièces, création = une paye tirée de nulle part). Monde complet sous Node (sim_core), voyageur nourri qui change de bourg
// comme scripts/soak.mjs. Total = bourses (êtres vivants, héros compris) + caisses des bourgs (s.w.eco.t[].c) + trésor du roi
// (s.w.rk.c) + charrettes (s.w.carts[].c) + bandes et groupes (s.w.cz.g[].c). Les pièces des morts sortent du compte : colonne « morts ».
//   node tools/money.mjs [graine=7] [jours=20] [--every 1]
//   node tools/money.mjs 7 20 --www /chemin/autre/www     même mesure sur une autre copie (ex. git worktree de main) pour comparer
import path from 'path';
import { pathToFileURL } from 'url';
import { www } from './lib/repo.mjs';

const pos = process.argv.slice(2).filter((a) => !a.startsWith('--')), opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 20), every = +opt('--every', 1), WWW = path.resolve(opt('--www', www()));
const imp = (m) => import(pathToFileURL(path.join(WWW, 'src', m + '.js')).href);
const [core, state, grid, collide, town] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0), N = {};

function tend(hour) { // même voyageur que scripts/soak.mjs : nourri, et il change de bourg toutes les deux heures
  const p = s.playerIdx, n = state.getNpc(s, p); if (!(n.bitFlags & 1)) return;
  state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2 || !TOWNS.length) return;
  const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) { const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, p)) { state.setNpc(s, p, { gridX: x, gridY: y }); return; } }
}

const sum = (o, f) => Object.values(o || {}).reduce((a, v) => a + (+f(v) || 0), 0);
function tally() {
  let purse = 0, dead = 0, alive = 0;
  for (let i = 0; i < s.npcCount; i++) { const n = state.getNpc(s, i, N); if (n.bitFlags & 1) { purse += n.copper; alive++; } else dead += n.copper; }
  const w = s.w || {}, towns = sum(w.eco && w.eco.t, (t) => t.c), crown = w.rk ? +w.rk.c || 0 : 0;
  const carts = (w.carts || []).reduce((a, c) => a + (+c.c || 0), 0), bands = sum(w.cz && w.cz.g, (g) => g.c);
  return { purse, towns, crown, carts, bands, dead, alive, total: Math.round(purse + towns + crown + carts + bands) };
}

const f = (v) => String(Math.round(v)).padStart(7);
console.log(`graine ${seed}, ${days} jours, ${WWW}\n  jour  bourses  caisses   trésor  charret.   bandes    morts |   TOTAL  écart  vivants`);
let t0 = null;
const line = () => { const t = tally(); if (!t0) t0 = t; console.log(`  ${String(s.day).padStart(4)} ${f(t.purse)}  ${f(t.towns)}  ${f(t.crown)}  ${f(t.carts)}  ${f(t.bands)}  ${f(t.dead)} | ${f(t.total)} ${((t.total / t0.total - 1) * 100).toFixed(1).padStart(5)} %  ${t.alive}`); };
const d0 = s.day; line();
while (s.day < d0 + days) {
  const clk = core.simTick(s); state.drainSimEvents(s);
  if (s.combat) { let g = 0; const combat = await imp('combat'); while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  if (clk && s.minute % 60 === 0) tend(s.minute / 60);
  if (clk === 2 && (s.day - d0) % every === 0) line();
}
