#!/usr/bin/env node
// tools/balade.mjs — Promenade en forêt : ce que le héros croise. Monde complet sous Node (sim_core), réchauffé quelques jours avec le
// voyageur de scripts/soak.mjs, puis N promenades à pied (0,85 case/s, 1 minute de jeu = 1 s) dans les bois (pinède, forêt profonde,
// boulaie), loin des bourgs, à des heures différentes. Compte les bêtes sauvages à portée de vue (bétail exclu) : minutes avec au moins
// une bête en vue, bêtes distinctes par heure, par espèce ; et la petite faune montrée par gfx_small (lièvres, oiseaux…) et gfx_small_wood.
//   node tools/balade.mjs [graine=7] [--days 3] [--walks 8] [--hours 2] [--r 18] [--no-small]
// Avant/après : git worktree add /tmp/base origin/main && cp tools/balade.mjs /tmp/base/tools/ && node /tmp/base/tools/balade.mjs 7
import { pathToFileURL } from 'url';
import { existsSync } from 'fs';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; };
const pos = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !(A[i - 1] || '').match(/^--(days|walks|hours|r)$/));
const seed = +(pos[0] || 7) >>> 0, DAYS = opt('--days', 3), WALKS = opt('--walks', 8), HOURS = opt('--hours', 2), R = opt('--r', 18), SMALL = !process.argv.includes('--no-small');
globalThis.ENCHANTIA_SEED = seed; // la graine fixe les bourgs : posée avant de charger le jeu
const [core, state, grid, collide, town, biome, fauna] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'biome', 'fauna'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const FL = { ALIVE: 1, BEAST: 256 }, WILD = ['wolf', 'boar', 'bear', 'stag'], B = biome.BIOME, WOOD = [B.PINEWOOD, B.DEEPWOOD, B.BIRCH], TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0), O = {};
const P = s.playerIdx, N = {}, NB = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const wood = (x, y) => WOOD.includes(biome.sampleBiome(s.seed, x, y, O).b);
const feed = () => { const n = state.getNpc(s, P, N); state.setNpc(s, P, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp }); };
const combat = await imp('combat');
function tick() { const c = core.simTick(s); state.drainSimEvents(s); if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); } return c; }

// Petite faune : le rendu tourne sous Node (three sans WebGL), sur une scène vide, comme gfx_world l'appelle à chaque image.
let small = null;
if (SMALL) {
  const THREE = await import(pathToFileURL(srcDir() + '/../vendor/three.module.min.js').href), gs = await imp('gfx_small');
  const wf = existsSync(srcDir() + '/gfx_small_wood.js') ? await imp('gfx_small_wood') : null;
  const ctx = { scene: new THREE.Scene(), tier: 1 };
  small = (p, dt) => { const a = gs.stepSmallGfx(ctx, s, p, dt) || {}, b = wf ? wf.stepWoodGfx(ctx, s, p, dt) || {} : {}; return { ...a, ...b }; };
}

// Réchauffer : le voyageur de soak.mjs, nourri, change de bourg toutes les deux heures.
const d0 = s.day;
while (s.day < d0 + DAYS) {
  const c = tick(); if (c && s.minute % 60 === 0) { feed(); const h = s.minute / 60; if (h % 2 === 0 && TOWNS.length) { const t = TOWNS[(s.day * 12 + (h >> 1)) % TOWNS.length]; state.setNpc(s, P, { gridX: t.x + t.r + 4, gridY: t.y }); } }
}

// Départs : cases de bois libres, à 20 cases au moins d'un bourg, réparties sur le pays habité (graine : toujours les mêmes).
const starts = [];
for (let t = 0; t < 4000 && starts.length < WALKS; t++) {
  const h = state.hash2D(t, 0xba1, seed) >>> 0, x = -60 + (h % 240), y = -60 + ((h >>> 9) % 220);
  if (!wood(x, y) || s.blocked(x, y) || TOWNS.some((T) => Math.hypot(T.x - x, T.y - y) < T.r + 20) || starts.some((q) => Math.hypot(q[0] - x, q[1] - y) < 50)) continue;
  let k = 0; for (let dy = -6; dy <= 6; dy += 3) for (let dx = -6; dx <= 6; dx += 3) k += wood(x + dx, y + dy) ? 1 : 0; if (k < 20) continue; // vraiment dans les bois
  const seen = new Set([x * 4096 + y]), q = [[x, y]]; // assez de place pour marcher : 600 cases atteignables (sans poche fermée par les troncs)
  while (q.length && seen.size < 600) { const [cx, cy] = q.shift(); for (const [dx, dy] of NB) { if (dx && dy) continue; const nx = cx + dx, ny = cy + dy, kk = nx * 4096 + ny; if (!seen.has(kk) && !s.blocked(nx, ny)) { seen.add(kk); q.push([nx, ny]); } } }
  if (seen.size < 600) continue;
  starts.push([x, y]);
}
const HOUR = [7, 10, 13, 16, 18, 20, 8, 15, 6, 12, 17, 19];
const tot = { min: 0, seen: 0, ids: new Set(), sp: {}, small: {}, smallN: 0, woodMin: 0 };
const kindOf = (i) => { const e = s.ext[i] || {}; return e.kind || WILD[s.dv.getUint8(i * 64 + 27) & 3]; };
const wildBeast = (i) => { const e = s.ext[i]; return !(e && e.kind && !fauna.FAUNA[e.kind]) && !(e && e.tamed); }; // ni bétail, ni monstre unique, ni bête apprivoisée

for (let w = 0; w < starts.length; w++) {
  const hr = HOUR[w % HOUR.length];
  while (s.minute !== hr * 60) { const c = tick(); if (c && s.minute % 60 === 0) feed(); }
  let [x, y] = starts[w], moved = 0, yaw = (state.hash2D(w, 7, seed) >>> 0) / 4294967296 * 6.283, k = 0, min = 0, seenMin = 0; const ids = new Set(), sp = {}, vis = new Map();
  state.setNpc(s, P, { gridX: x, gridY: y });
  while (min < HOURS * 60) {
    const c = tick(); k++;
    if (k % 12 === 0) { // un pas de 2 m toutes les 1,2 s : la marche
      vis.set(x * 4096 + y, (vis.get(x * 4096 + y) | 0) + 1); // pas de cercles : une case déjà foulée attire moins
      const ways = NB.map(([dx, dy]) => [dx, dy, Math.cos(Math.atan2(dy, dx) - yaw) + (wood(x + dx, y + dy) ? 0 : -1.5) + -(vis.get((x + dx) * 4096 + y + dy) | 0) * 2]).sort((a, b) => b[2] - a[2]);
      const go = ways.find(([dx, dy]) => !s.blocked(x + dx, y + dy, P));
      if (go) { x += go[0]; y += go[1]; moved++; yaw = Math.atan2(go[1], go[0]) * 0.5 + yaw * 0.5 + ((state.hash2D(k, w, seed) >>> 0) / 4294967296 - 0.5) * 0.5; }
      state.setNpc(s, P, { gridX: x, gridY: y });
    }
    const p = state.getNpc(s, P, N);
    const sm = small ? small(p, 0.1) : null;
    if (sm) { tot.smallN++; for (const q in sm) tot.small[q] = (tot.small[q] || 0) + (sm[q] | 0); } // moyenne sur chaque pas de 100 ms
    if (c !== 1) continue;
    min++; if (min % 60 === 0) feed(); if (wood(x, y)) tot.woodMin++;
    let any = false;
    for (let i = 0; i < s.npcCount; i++) {
      if (i === P) continue; const f = s.dv.getUint32(i * 64 + 32, true); if (!(f & FL.BEAST) || !(f & FL.ALIVE) || !wildBeast(i)) continue;
      const n = state.getNpc(s, i, N); if (Math.hypot(n.gridX - x, n.gridY - y) > R) continue;
      any = true; if (!ids.has(i)) { ids.add(i); const kk = kindOf(i); sp[kk] = (sp[kk] | 0) + 1; }
    }
    if (any) seenMin++;
  }
  tot.min += min; tot.seen += seenMin; ids.forEach((i) => tot.ids.add(i)); for (const q in sp) tot.sp[q] = (tot.sp[q] | 0) + sp[q];
  console.log(`balade ${w + 1} : départ ${starts[w]} à ${hr} h, ${min} min, ${moved} pas, arrivée ${x},${y}, bête en vue ${Math.round(seenMin / min * 100)} % du temps, ${ids.size} bêtes : ${Object.entries(sp).map(([q, n]) => q + ' ' + n).join(', ') || 'aucune'}`);
}
const smallLine = Object.entries(tot.small).map(([q, n]) => `${q} ${(n / Math.max(1, tot.smallN)).toFixed(1)}`).join(' · ');
console.log(`\nTOTAL graine ${seed}, ${starts.length} balades, ${tot.min} min (${Math.round(tot.woodMin / Math.max(1, tot.min) * 100)} % en forêt), rayon ${R} cases :`);
console.log(`  bête sauvage en vue ${Math.round(tot.seen / Math.max(1, tot.min) * 100)} % du temps ; ${(tot.ids.size / (tot.min / 60)).toFixed(1)} bêtes distinctes par heure`);
console.log(`  espèces : ${Object.entries(tot.sp).sort((a, b) => b[1] - a[1]).map(([q, n]) => q + ' ' + n).join(' · ') || 'aucune'}`);
if (small) console.log(`  petite faune à l'écran (en moyenne à chaque instant) : ${smallLine}`);
console.log(`  places ${s.npcCount} / ${core.SIM.NPC_MAX}`);
