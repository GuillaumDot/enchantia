#!/usr/bin/env node
// tools/blood.mjs — Le sang versé dans un vrai monde (sim_core sous Node, voyageur nourri comme scripts/soak.mjs). À chaque relevé :
// les souvenirs de sang (blessé sans raison, repoussé à bon droit, rossé, mordu), ce que les témoins ont fait en voyant un blessé
// (réaction × ce qu'ils savaient : vu, raconté, deviné, rien), ceux qui ont soigné, et quelques phrases entendues (--lines).
// --brawl N : N rixes posées par jour entre deux habitants d'un même bourg (un coup chacun), pour voir la rue réagir.
//   node tools/blood.mjs [graine=7] [jours=5] [--every 1] [--brawl 3] [--lines]
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const pos = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !(A[i - 1] || '').match(/^--(every|brawl)$/));
const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 5), every = +opt('--every', 1), brawl = +opt('--brawl', 0), lines = process.argv.includes('--lines');
globalThis.ENCHANTIA_SEED = seed; // la graine fixe les bourgs : posée avant de charger le jeu
const [core, state, grid, collide, town, combat, memo, BW] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'combat', 'memo', 'blood_who'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0), me = s.playerIdx, rnd = state.createPrng(seed * 31 + 7);

function tend(hour) { // le voyageur de scripts/soak.mjs : nourri, il change de bourg toutes les deux heures
  const n = state.getNpc(s, me); if (!(n.bitFlags & 1)) return;
  state.setNpc(s, me, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2 || !TOWNS.length) return;
  const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) { const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, me)) { state.setNpc(s, me, { gridX: x, gridY: y }); return; } }
}
function stage() { // une rixe près du voyageur (la vie fine ne tourne qu'autour de lui) : deux adultes éveillés, côte à côte ; le premier frappe, l'autre rend le coup
  const L = [], h = state.getNpc(s, me, {});
  for (let i = 0; i < s.npcCount; i++) { const n = state.getNpc(s, i, {}); if (i !== me && n.bitFlags & 1 && !(n.bitFlags & 4096) && n.faction === 1 && (n.ageLife & 7) >= 3 && Math.max(Math.abs(n.gridX - h.gridX), Math.abs(n.gridY - h.gridY)) <= 20) L.push(i); }
  for (let g = 0; g < 40 && L.length > 1; g++) {
    const a = L[(rnd() * L.length) | 0], an = state.getNpc(s, a, {});
    const b = L.find((j) => j !== a && Math.max(Math.abs(state.getNpc(s, j, {}).gridX - an.gridX), Math.abs(state.getNpc(s, j, {}).gridY - an.gridY)) <= 12);
    if (b === undefined) continue;
    state.setNpc(s, b, { gridX: an.gridX + 1, gridY: an.gridY });
    for (const [x, y] of [[a, b], [b, a]]) { const n = state.getNpc(s, y, {}); state.setNpc(s, y, { hp: Math.max(1, n.hp - 4), injuryFlags: n.injuryFlags | 32 }); s.events.push({ t: 'hit', a: x, d: y, dmg: 4, tick: s.tick }); }
    return 1;
  }
  return 0;
}

const seen = {}, mems = {}, care = { tend: 0 }, heard = [], told = { n: 0 };
function listen(ev) {
  for (const e of ev) {
    if (e.t === 'blood_seen') { const k = `${e.k}/${e.how || '-'}`; seen[k] = (seen[k] | 0) + 1; if (lines && heard.length < 400 && e.line) heard.push(`[${e.k}] ${e.line}${e.ans ? ' — ' + e.ans : ''}${e.then ? ' / ' + e.then : ''}`); }
    else if (e.t === 'care' && e.k === 'tend') care.tend++;
    else if (e.t === 'blood_told') told.n++;
  }
}
function report() {
  for (const k in mems) delete mems[k];
  for (const m of memo.memOf(s).L) if (BW.BLOOD_KINDS.includes(m[1])) { const k = memo.kindOf(m); mems[k] = (mems[k] | 0) + 1; }
  console.log(`\njour ${s.day} : souvenirs de sang ${Object.entries(mems).map(([k, n]) => `${k} ${n}`).join(' · ') || 'aucun'}`);
  const st = Object.entries(seen).sort((a, b) => b[1] - a[1]);
  console.log('  témoins : ' + (st.length ? st.map(([k, n]) => `${k} ${n}`).join(' · ') : 'aucun') + ` · soins ${care.tend}`);
  for (const k in seen) delete seen[k]; care.tend = 0;
  if (lines && heard.length) { for (const t of [...new Set(heard)].slice(0, 14)) console.log('    « ' + t + ' »'); heard.length = 0; }
}

const d0 = s.day, t0 = Date.now(); let staged = 0;
while (s.day < d0 + days) {
  const clk = core.simTick(s); listen(state.drainSimEvents(s));
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); listen(state.drainSimEvents(s)); }
  if (clk && s.minute % 60 === 0) { const h = (s.minute / 60) | 0; tend(h); if (brawl && h >= 9 && h < 9 + brawl) staged += stage(); }
  if (clk === 2 && (s.day - d0) % every === 0) report();
}
if ((s.day - d0) % every) report();
console.log(`\n${days} jours en ${((Date.now() - t0) / 1000).toFixed(0)} s${brawl ? ` · ${staged} rixes posées` : ''}`);
