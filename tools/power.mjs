#!/usr/bin/env node
// tools/power.mjs — Économie et politique des puissances (bourgs, camps, bandes) sur N jours, monde complet sous Node, voyageur nourri comme
// scripts/soak.mjs. Par période : habitants, bourgs affamés, caisses, courants, camps en grève, clans fâchés, décrets, embargos, guerres ; à la
// fin : qui vit de qui, la chaîne de chaque pénurie, les événements comptés, le poids sauvé de s.w.pw. Sert à régler le domaine power_*.
//   node tools/power.mjs [graine=7] [jours=30] [--every 5] [--towns] [--log]     --towns : l'état de chaque bourg ; --log : chaque nouvelle
import path from 'path';
import { pathToFileURL } from 'url';
import { www } from './lib/repo.mjs';

const pos = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && A[i - 1] !== '--every'), opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, has = (k) => process.argv.includes(k);
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 30), every = +opt('--every', 5);
globalThis.ENCHANTIA_SEED = seed;
const imp = (m) => import(pathToFileURL(path.join(www(), 'src', m + '.js')).href);
const [core, state, grid, collide, town, E, A, P, F, W, T, TS, TD] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'economy', 'amity', 'power', 'power_flow', 'power_need', 'power_tick', 'tid_say', 'tidings'].map(imp));
const combat = await imp('combat');
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0), f = (v, n = 6) => String(v).padStart(n);

function tend(hour) {
  const p = s.playerIdx, n = state.getNpc(s, p); if (!(n.bitFlags & 1)) return;
  state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2 || !TOWNS.length) return; const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) { const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, p)) { state.setNpc(s, p, { gridX: x, gridY: y }); return; } }
}
const seen = {}, told = new Set(), KIND = /^(camp|clan|decree|embargo|barrage|brig|merc|corner|war|treaty|hostage|spy|claim|perjury|lord)$/;
function drain() {
  for (const e of state.drainSimEvents(s) || []) if (KIND.test(e.t)) seen[e.t + (e.k ? ':' + e.k : '')] = (seen[e.t + (e.k ? ':' + e.k : '')] | 0) + 1;
  if (has('--log')) for (const t of TD.tidOf(s).L) if (t.k === 'pw' && !told.has(t.i)) { told.add(t.i); console.log(`    j${t.d} ${TS.factLine(s, t, -1)}`); }
}
function line() {
  const ts = TOWNS.map((t) => E.townOf(s, t.id)), pop = ts.reduce((a, t) => a + t.pop, 0), R = s.w.rk || {};
  console.log(`j${f(s.day, 3)} hab ${f(pop, 4)} faim ${ts.filter((t) => t.want > 1).length} caisses ${f(Math.round(ts.reduce((a, t) => a + t.c, 0)), 5)} trésor ${f(R.c | 0, 5)} colères ${Object.values(R.ur || {}).filter((u) => u[1] > 0).length} | ${T.powerLine(s)} | pw ${JSON.stringify(P.pwOf(s)).length} o ${P.pwCheck(s)}`);
}
const d0 = s.day; line();
while (s.day < d0 + days) {
  const clk = core.simTick(s); if (clk) drain();
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  if (clk && s.minute % 60 === 0) tend(s.minute / 60);
  if (clk === 2 && (s.day - d0) % every === 0) line();
}
if (has('--towns')) {
  console.log('\nQui vit de qui (part de ce que le bourg tire du dehors) et ce qui manque :');
  for (const t of TOWNS) {
    const by = {}; for (const q of F.flowsOf(s, t.id)) by[q.id] = 1; const e = E.townOf(s, t.id);
    console.log(`  ${t.name.padEnd(18)} hab ${f(e.pop, 3)} caisse ${f(Math.round(e.c), 5)} vit de ${Object.keys(by).map((a) => [F.holdOf(s, +a, t.id), P.nameOf(s, +a)]).sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => `${x[1]} ${Math.round(x[0] * 100)} %`).join(', ') || 'lui-même'}${F.craftOf(s, t.id) >= 0 ? ` ; vend surtout ${E.GOOD_FR[F.craftOf(s, t.id)]}` : ''}`);
    for (const l of W.lackOf(s, t.id)) console.log(`      ${W.chainLine(s, t.id, l.k)}   [${W.chainOf(s, t.id, l.k).map((c) => c.why).join(' < ')}]`);
  }
  for (const c of P.campsOf()) console.log(`  ${P.nameOf(s, c.id).padEnd(24)} ${P.crewOf(s, c.id).length} au travail, chef ${P.chiefOf(s, c.id)} ${JSON.stringify((P.pwOf(s).cm || {})[c.id] || '')}`);
}
console.log('\nÉvénements :', Object.keys(seen).sort().map((k) => `${k} ${seen[k]}`).join(', ') || 'aucun', '\nContrôle :', P.pwCheck(s) || 'sain', A.amityCheck(s) || 'sain');
