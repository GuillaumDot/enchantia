#!/usr/bin/env node
// tools/crowd.mjs — Combien d'êtres l'île tient-elle ? Monde complet sous Node (sim_core), population multipliée par des copies
// d'êtres existants (bête copiée dans sa harde, habitant copié dans son bourg : même structure, plus dense), puis temps de
// simulation par pas (moyenne, p99, pire pas, pas de minuit) et poids de la sauvegarde. Le pire pas compte : un pas de 100 ms
// qui en prend 30 sur ce poste en prendra 60 à 90 sur un iPhone, et l'image saute.
//   node tools/crowd.mjs [graine=7] [heures=6] --mult 1,1.5,2,3 [--cap 4096] [--day]
// --day : la mesure traverse minuit (simDay). Rien ne se sauve dans le dépôt ; rien ne remplace une mesure sur iPhone.
import { pathToFileURL } from 'url';
import { performance } from 'perf_hooks';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const pos = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !(A[i - 1] || '').match(/^--(mult|cap)$/));
const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const seed = +(pos[0] || 7) >>> 0, hours = +(pos[1] || 6), mults = opt('--mult', '1,2').split(',').map(Number), cap = +opt('--cap', 4096), cross = process.argv.includes('--day');
globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, save, town, acts] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'save', 'settlement', 'cause_acts'].map(imp));
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0), FL = { ALIVE: 1, PLAYER: 2, BEAST: 256, HOSTILE: 4096 };

function world() {
  const s = state.createWorldState(seed, cap); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
  return s;
}
function grow(s, mult) { // copies d'êtres vivants jusqu'à mult x la population de départ
  const base = []; for (let i = 0; i < s.npcCount; i++) { const f = s.dv.getUint32(i * 64 + 32, true); if (f & FL.ALIVE && !(f & FL.PLAYER)) base.push(i); }
  const want = Math.round(base.length * (mult - 1)); let k = 0;
  for (let m = 0; m < want * 3 && k < want; m++) {
    const j = base[m % base.length], n = state.getNpc(s, j, {}), at = acts.bring.free(s, n.gridX + 1 + (m % 3), n.gridY + 1); if (!at) continue;
    const i = state.dispatchIntent(s, { type: 'spawn', npc: { gridX: at[0], gridY: at[1] } }); if (i < 0) break;
    new Uint8Array(s.npcBuf, i * 64, 64).set(new Uint8Array(s.npcBuf, j * 64, 64));
    state.setNpc(s, i, { entityId: i + 1, gridX: at[0], gridY: at[1] });
    s.ext[i] = s.ext[j] ? structuredClone(s.ext[j]) : undefined; k++;
  }
  state.drainSimEvents(s);
  return k;
}
function tend(s, hour) { // voyageur nourri qui change de bourg toutes les deux heures (scripts/soak.mjs)
  const p = s.playerIdx, n = state.getNpc(s, p); if (!(n.bitFlags & 1)) return;
  state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2 || !TOWNS.length) return;
  const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = t.r + 3; r < t.r + 30; r++) for (let q = 0; q < 8; q++) { const x = Math.round(t.x + Math.cos(q * 0.785) * r), y = Math.round(t.y + Math.sin(q * 0.785) * r); if (!s.blocked(x, y, p)) { state.setNpc(s, p, { gridX: x, gridY: y }); return; } }
}
const pct = (a, q) => a[Math.min(a.length - 1, Math.floor(a.length * q))];

console.log(`graine ${seed}, ${hours} h de jeu par mesure${cross ? ' (minuit compris)' : ''}, tampon ${cap} êtres`);
for (const mult of mults) {
  const s = world(), added = grow(s, mult); let alive = 0, beasts = 0;
  for (let i = 0; i < s.npcCount; i++) { const f = s.dv.getUint32(i * 64 + 32, true); if (f & FL.ALIVE) { alive++; if (f & FL.BEAST) beasts++; } }
  if (cross) { s.minute = 1440 - Math.round(hours * 30); }
  const T = [], M = [], combat = await imp('combat'); let day = 0, h0 = -1;
  for (let k = 0; k < hours * 600; k++) {
    const hr = Math.floor(s.minute / 60); if (hr !== h0) { tend(s, hr); h0 = hr; }
    const t0 = performance.now(), clk = core.simTick(s); state.drainSimEvents(s); const dt = performance.now() - t0;
    if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
    T.push(dt); if (clk) M.push(dt); if (clk === 2) day = dt;
  }
  T.sort((a, b) => a - b); M.sort((a, b) => a - b);
  const mean = T.reduce((a, b) => a + b, 0) / T.length, r = await save.saveLocalTlv(s);
  console.log(`x${mult} : ${alive} vivants (${beasts} bêtes, +${added} copiés), ${s.npcCount} places · pas moyen ${mean.toFixed(2)} ms, p99 ${pct(T, 0.99).toFixed(1)}, pire ${T[T.length - 1].toFixed(1)} · pas de minute p50 ${pct(M, 0.5).toFixed(1)} p99 ${pct(M, 0.99).toFixed(1)}${day ? ` · minuit ${day.toFixed(0)} ms` : ''} · sauvegarde ${(r.size / 1024).toFixed(1)} Ko`);
}
