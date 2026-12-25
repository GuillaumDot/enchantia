#!/usr/bin/env node
// tools/mercs.mjs — Les compagnies de mercenaires sur N jours (monde complet sous Node, voyageur nourri comme scripts/soak.mjs) : chaque jour, le
// marché des épées (qui cherche, combien il offre, ce que chaque compagnie demande), les contrats en cours, l'effectif, la bourse, les vivres ; à la
// fin, les événements comptés, l'argent passé des employeurs aux compagnies et le poids sauvé de s.w.mc. Sert à régler MERC, NEED_M, BID, WORK, LIFE_M.
//   node tools/mercs.mjs [graine=7] [jours=20] [--quiet]     --quiet : une ligne par jour, sans les offres
import path from 'path';
import { pathToFileURL } from 'url';
import { www } from './lib/repo.mjs';

const pos = process.argv.slice(2).filter((a) => !a.startsWith('--')), quiet = process.argv.includes('--quiet');
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 20); globalThis.ENCHANTIA_SEED = seed;
const imp = (m) => import(pathToFileURL(path.join(www(), 'src', m + '.js')).href);
const [core, state, grid, collide, town, M, ND, BD, TK, combat] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'merc', 'merc_need', 'merc_bid', 'merc_tick', 'combat'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0), nm = (id) => (town.SETTLEMENTS[id] || {}).name || id;

function tend(hour) { // le voyageur de scripts/soak.mjs : nourri, un autre bourg toutes les deux heures
  const p = s.playerIdx, n = state.getNpc(s, p); if (!(n.bitFlags & 1)) return; state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2) return; const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) { const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, p)) { state.setNpc(s, p, { gridX: x, gridY: y }); return; } }
}
const seen = {}; let paid = 0;
function drain() { for (const e of state.drainSimEvents(s) || []) if (e.t === 'merc') { const k = e.k + (e.k === 'end' ? ':' + e.why : e.k === 'sign' ? ':' + e.on : ''); seen[k] = (seen[k] | 0) + 1; if (e.k === 'end') paid += e.p; if (!quiet && !['move', 'camp'].includes(e.k)) console.log(`    J${s.day} ${String(Math.floor(s.minute / 60)).padStart(2, '0')} h  ${M.bandName(e.nm)} : ${k}${e.at >= 0 ? ' ' + nm(e.at) : ''}${e.p ? ` ${e.p} c` : ''}${e.by ? ` (${e.by.join(' ')})` : ''}`); } }
function market() { // l'état du marché, avant l'aube
  for (const D of ND.demandsOf(s)) console.log(`    cherche  ${D.id.padEnd(8)} ${D.t.padEnd(6)} ${nm(D.at).padEnd(17)} urgence ${String(D.sc).padStart(3)} (${D.why})  ${D.n} h ${D.j} j  au plus ${D.mx} c`);
  for (const g in s.w.mc.g) for (const q of BD.offersOf(s, g).slice(0, 3)) console.log(`      ${M.bandName(s.w.mc.g[g])} <- ${q.D.id} offre ${q.bid}, demande ${q.ask}, coût ${q.cost}${q.ok ? '' : ' : trop peu'}`);
}
const d0 = s.day; console.log(`graine ${seed}, ${days} jours\nJ${s.day}  ${TK.mercLine(s)}`);
while (s.day < d0 + days) {
  const clk = core.simTick(s); drain();
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  if (clk && s.minute % 60 === 0) { tend(s.minute / 60); if (s.minute === 6 * 60) { console.log(`J${s.day}  ${TK.mercLine(s)}`); if (!quiet) market(); } }
}
console.log('Événements :', Object.keys(seen).sort().map((k) => `${k} ${seen[k]}`).join(', '), `| versé ${paid} c | s.w.mc ${JSON.stringify(s.w.mc).length} octets | contrôle : ${TK.mercCheck(s) || 'sain'}`);
