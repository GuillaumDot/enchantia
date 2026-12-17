#!/usr/bin/env node
// tools/chronicle.mjs — Chronique d'une partie sous Node : ce dont l'île se souvient après N jours (memo.js), les héros et les noirs qui
// sont nés (renown.js), les prodiges révélés (prodigy.js), les savoirs passés de bouche en bouche (lore.js), les questions qui attendent
// le héros (asks.js), le regret des recrues (mate_past.js) ; le vécu (scars.js : peurs, vendettas), les expéditions, les lieux baptisés,
// les histoires gonflées (tales.js), les apprentis (apprentice.js). Même voyageur que tools/savesize.mjs (nourri, change de bourg).
//   node tools/chronicle.mjs [graine=7] [jours=10] [--hire 2] [--lines 8]
// --hire N : le héros recrute les N habitants les plus proches au départ (métier noté, regret suivi jour après jour).
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const pos = process.argv.slice(2).filter((a, k, A) => !a.startsWith('--') && !(A[k - 1] || '').startsWith('--')), opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; };
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 10), hire = opt('--hire', 0), lines = opt('--lines', 8);
globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, town, MM, MS, AS, RN, PD, LO, MP, NN, DW] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'memo', 'memo_say', 'asks', 'renown', 'prodigy', 'lore', 'mate_past', 'npc_names', 'data_world'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0), FL = DW.MATH_CAPS.FLAGS;
const t0 = Date.now(), ev = {}, name = (i) => (i >= 0 ? NN.personOf(s, i).first : i <= -10 ? MS.BEAST_FR[-10 - i][0] : '—');

function tend(hour) { // le voyageur de tools/savesize.mjs
  const p = s.playerIdx, n = state.getNpc(s, p); if (!(n.bitFlags & FL.ALIVE)) return;
  state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2 || !TOWNS.length) return;
  const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) { const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, p)) { state.setNpc(s, p, { gridX: x, gridY: y }); return; } }
}
function recruit(k) { // les k habitants adultes les plus proches suivent le héros (comme « Rejoins-moi »)
  const p = state.getNpc(s, s.playerIdx), L = [];
  for (let i = 0; i < s.npcCount; i++) { const n = state.getNpc(s, i); if (i === s.playerIdx || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.HOSTILE | FL.PLAYER) || n.faction !== 1 || (n.ageLife & 7) < 3) continue; L.push([Math.abs(n.gridX - p.gridX) + Math.abs(n.gridY - p.gridY), i]); }
  for (const [, i] of L.sort((a, b) => a[0] - b[0]).slice(0, k)) { const e = s.ext[i] || (s.ext[i] = {}); e.follow = 1; e.hired = s.day; state.setNpc(s, i, { faction: 0 }); }
  return L.slice(0, k).map((x) => x[1]);
}

const mates = hire ? recruit(hire) : [], regret = [], story = [];
while (s.day < 1 + days) {
  const clk = core.simTick(s);
  for (const e of state.drainSimEvents(s) || []) if (/^(memo|memo_told|lore|renown|prodigy|confront|answered|npc_say|mate_quit|expedition|topo|apprentice|scar)$/.test(e.t)) { const k = e.k && /^(expedition|topo|apprentice|scar)$/.test(e.t) ? e.t + ':' + e.k : e.t; ev[k] = (ev[k] || 0) + 1; if (/^(expedition|topo)$/.test(e.t) && e.k !== 'heard') story.push(`j${s.day} ${e.t} ${e.k} ${e.name || name(e.idx)}${e.dead !== undefined ? ' morts ' + e.dead + ' reste ' + e.left : ''}${e.n ? ' (' + e.n + ')' : ''}`); }
  if (s.combat) { let g = 0; const combat = await imp('combat'); while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  if (clk && s.minute % 60 === 0) tend(s.minute / 60);
  if (clk === 2 && mates.length) regret.push(mates.map((i) => (MP.pastOf(s, i) || { regret: '-' }).regret).join('/'));
}
const L = s.w.mo ? s.w.mo.L : [], by = {};
for (const m of L) by[MM.kindOf(m)] = (by[MM.kindOf(m)] || 0) + 1;
console.log(`graine ${seed}, ${days} jours en ${((Date.now() - t0) / 1000).toFixed(0)} s ; ${s.npcCount} êtres`);
console.log(`souvenirs ${L.length} : ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + n).join(' · ')} ; ${JSON.stringify(s.w.mo || {}).length} car.`);
console.log('événements : ' + Object.entries(ev).map(([k, n]) => k + ' ' + n).join(' · '));
console.log('\nles plus forts :');
for (const m of L.slice().sort((a, b) => MM.strength(s, b) - MM.strength(s, a)).slice(0, lines)) { const h = m.length > 7 ? m[7] : m[3] >= 0 ? m[3] : m[2]; console.log(`  [${MM.kindOf(m)} ${m[5]} j${m[0]} ${m.length - 7} témoins] ${name(h)} : « ${MS.memLine(s, h, m, -1)} »`); }
const R = s.w.rn || { L: [], p: [] };
console.log(`\nrenommée (${R.L.length} suivis, ${JSON.stringify(R).length} car.) :`);
for (const r of R.L.slice().sort((a, b) => b[5] - a[5] || b[1] + b[2] - a[1] - a[2]).slice(0, lines)) { const E = RN.epithetOf(s, r[0]); console.log(`  ${name(r[0])}${r[0] === s.playerIdx ? ' (héros)' : ''} gloire ${r[1]} ombre ${r[2]} rang ${r[5]}${E ? ' « ' + E.ep + ' »' : ''}`); }
console.log(`prodiges révélés : ${(R.p || []).map((i) => name(i) + ' (' + PD.giftOf(s, i) + ')').join(', ') || 'aucun'} ; dons au total : ${[...Array(s.npcCount).keys()].filter((i) => PD.giftOf(s, i)).length}`);
const lo = [...Array(s.npcCount).keys()].filter((i) => s.ext[i] && s.ext[i].lr), bits = {};
for (const i of lo) for (let b = 0; b < LO.LORE.length; b++) if ((s.ext[i].lr >>> b) & 1) bits[LO.LORE[b][0]] = (bits[LO.LORE[b][0]] | 0) + 1;
console.log(`savoirs appris : ${lo.length} êtres (${Object.entries(bits).map(([k, n]) => k + ' ' + n).join(' · ')}) ; héros : ${LO.loreOf(s, s.playerIdx).toString(2)}`);
let q = 0; const qs = []; for (let i = 0; i < s.npcCount; i++) { const x = AS.questionFor(s, i); if (x) { q++; if (qs.length < 4) qs.push(`  ${name(i)} (${x.t}) : « ${x.line} »`); } }
console.log(`\nquestions qui attendent le héros : ${q}\n${qs.join('\n')}`);
if (mates.length) console.log(`\nrecrues ${mates.map((i) => name(i) + ' (' + ((MP.pastOf(s, i) || {}).trade || 'partie') + ')').join(', ')} ; regret par jour : ${regret.join(' ')}`);
const SC = await imp('scars'), TL = await imp('tales'), AP = await imp('apprentice');
let feud = 0, fear = 0, wary = 0, debt = 0; for (let i = 0; i < s.npcCount; i++) { const o = SC.scarsOf(s, i); if (o.feud.length) feud++; if (o.fear.some((f) => f > 4)) fear++; if (o.wary >= SC.SCAR.wary) wary++; if (o.debt.length) debt++; }
console.log(`\nle vécu : ${fear} craignent une bête, ${wary} gardent leur bourse, ${debt} doivent la vie à quelqu'un, ${feud} cherchent un meurtrier`);
console.log(`expéditions et lieux :\n  ${story.slice(0, lines * 2).join('\n  ') || 'rien'}`);
console.log(`lieux baptisés : ${((s.w && s.w.tp) || []).map((t) => t[2] + (t[5] ? ' (connu)' : '')).join(', ') || 'aucun'}`);
const tall = L.map((m) => [TL.taleCount(s, m), m]).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 3);
for (const [k, m] of tall) { const t = m.slice(9).find((j) => TL.taleOf(s, j, m)); console.log(`  histoire gonflée ×${k} : « ${MS.memLine(s, t, m, -1)} »`); }
const ap = [...Array(s.npcCount).keys()].filter((i) => (s.ext[i] || {}).ap && i !== s.playerIdx);
console.log(`apprentis : ${ap.length} en cours (${ap.slice(0, 6).map((i) => name(i) + ' chez ' + name(s.ext[i].ap[0]) + ', ' + AP.CRAFT[s.ext[i].ap[1]][2] + ' ' + s.ext[i].ap[2] + '/' + AP.APP.days).join(' ; ')})`);
