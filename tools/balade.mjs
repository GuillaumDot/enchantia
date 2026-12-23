#!/usr/bin/env node
// tools/balade.mjs — Promenade : ce que le héros croise. Monde complet sous Node (sim_core), réchauffé quelques jours avec le
// voyageur de scripts/soak.mjs, puis N promenades à pied (0,85 case/s, 1 minute de jeu = 1 s), loin des bourgs, à des heures
// différentes, dans un milieu : bois (pinède, forêt profonde, boulaie ; défaut), pre, lande, marais (marais et tourbière), hauts (hautes
// terres, alpages), cote (rivage), route (le long d'une route, d'un bourg vers l'autre) ou tous (N balades par milieu, de l'aube à la
// nuit). Compte les bêtes sauvages à portée de vue (bétail et bêtes domptées exclus) : minutes avec au moins une bête en vue, bêtes
// distinctes par heure, espèces distinctes ; et la petite faune montrée par gfx_small (lièvres, oiseaux…), gfx_small_wood (bois),
// gfx_small_water (bord de l'eau) et gfx_small_open (lande, prés, hauteurs).
//   node tools/balade.mjs [graine=7] [--milieu bois|pre|lande|marais|hauts|cote|route|tous] [--days 3] [--walks 8] [--hours 2] [--r 18] [--hour 23] [--no-small]
// --hour H : toutes les balades partent à H heures (la nuit : grenouilles, feux follets, lucioles, chauves-souris).
// Avant/après : git worktree add /tmp/base origin/main && cp tools/balade.mjs /tmp/base/tools/ && node /tmp/base/tools/balade.mjs 7 --milieu tous
import { pathToFileURL } from 'url';
import { existsSync } from 'fs';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; };
const pos = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !(A[i - 1] || '').match(/^--(days|walks|hours|hour|r|milieu)$/));
const seed = +(pos[0] || 7) >>> 0, DAYS = opt('--days', 3), WALKS = opt('--walks', 8), HOURS = opt('--hours', 2), R = opt('--r', 18), SMALL = !process.argv.includes('--no-small'), AT = opt('--hour', -1);
const MILIEU = process.argv.includes('--milieu') ? process.argv[process.argv.indexOf('--milieu') + 1] : 'bois';
globalThis.ENCHANTIA_SEED = seed; // la graine fixe les bourgs : posée avant de charger le jeu
const [core, state, grid, collide, town, biome, fauna] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'biome', 'fauna'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const FL = { ALIVE: 1, BEAST: 256 }, WILD = ['wolf', 'boar', 'bear', 'stag'], B = biome.BIOME, TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0), O = {};
const MIL = { bois: [B.PINEWOOD, B.DEEPWOOD, B.BIRCH], pre: [B.MEADOW], lande: [B.HEATH], marais: [B.MARSH, B.BOG], hauts: [B.HIGHLAND, B.ALPINE], cote: [B.SHORE], route: null };
const NAMES = MILIEU === 'tous' ? Object.keys(MIL) : [MILIEU];
if (NAMES.some((m) => !(m in MIL))) { console.error('milieu inconnu : ' + MILIEU + ' (' + Object.keys(MIL).join(' ') + ' tous)'); process.exit(1); }
const P = s.playerIdx, N = {}, NB = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const inM = (m, x, y) => !MIL[m] || MIL[m].includes(biome.sampleBiome(s.seed, x, y, O).b);
const feed = () => { const n = state.getNpc(s, P, N); state.setNpc(s, P, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp }); };
const combat = await imp('combat');
function tick() { const c = core.simTick(s); state.drainSimEvents(s); if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); } return c; }

// Petite faune : le rendu tourne sous Node (three sans WebGL), sur une scène vide, comme gfx_world l'appelle à chaque image.
let small = null;
if (SMALL) {
  const THREE = await import(pathToFileURL(srcDir() + '/../vendor/three.module.min.js').href), gs = await imp('gfx_small');
  const more = []; for (const [f, k] of [['gfx_small_wood', 'stepWoodGfx'], ['gfx_small_water', 'stepWaterGfx'], ['gfx_small_open', 'stepOpenGfx']]) if (existsSync(`${srcDir()}/${f}.js`)) more.push((await imp(f))[k]); // chargés s'ils existent (un arbre plus ancien ne les a pas)
  const ctx = { scene: new THREE.Scene(), tier: 1 };
  small = (p, dt) => Object.assign({}, gs.stepSmallGfx(ctx, s, p, dt), ...more.map((f) => f(ctx, s, p, dt)));
}

// Réchauffer : le voyageur de soak.mjs, nourri, change de bourg toutes les deux heures.
const d0 = s.day;
while (s.day < d0 + DAYS) {
  const c = tick(); if (c && s.minute % 60 === 0) { feed(); const h = s.minute / 60; if (h % 2 === 0 && TOWNS.length) { const t = TOWNS[(s.day * 12 + (h >> 1)) % TOWNS.length]; state.setNpc(s, P, { gridX: t.x + t.r + 4, gridY: t.y }); } }
}

// Départs : cases libres du milieu, à 20 cases au moins d'un bourg, réparties sur le pays habité (graine : toujours les mêmes) ;
// sur une route : au tiers et aux deux tiers des plus longues, hors des bourgs.
function startsOf(m, n) {
  const out = [], mi = Object.keys(MIL).indexOf(m);
  if (m === 'route') {
    const roads = town.ROADS.map((r, ri) => [r, ri]).filter(([r]) => r.cells.length >= 80).sort((a, b) => b[0].cells.length - a[0].cells.length);
    for (let q = 0; q < roads.length * 2 && out.length < n; q++) {
      const [r, ri] = roads[q % roads.length], L = r.cells.length >> 1; let j = Math.floor(L * (q < roads.length ? 1 : 2) / 3);
      while (j < L - 1 && TOWNS.some((T) => Math.hypot(T.x - r.cells[j * 2], T.y - r.cells[j * 2 + 1]) < T.r + 8)) j++;
      out.push([r.cells[j * 2], r.cells[j * 2 + 1], ri, j]);
    }
    return out;
  }
  const need = m === 'bois' ? 20 : m === 'cote' ? 8 : 13, room = m === 'cote' ? 250 : 600, apart = m === 'bois' ? 50 : 36;
  for (let t = 0; t < 9000 && out.length < n; t++) {
    const h = state.hash2D(t, 0xba1 + mi * 7, seed) >>> 0, x = -60 + (h % 240), y = -60 + ((h >>> 9) % 220);
    if (!inM(m, x, y) || s.blocked(x, y) || TOWNS.some((T) => Math.hypot(T.x - x, T.y - y) < T.r + 20) || out.some((q) => Math.hypot(q[0] - x, q[1] - y) < apart)) continue;
    let k = 0; for (let dy = -6; dy <= 6; dy += 3) for (let dx = -6; dx <= 6; dx += 3) k += inM(m, x + dx, y + dy) ? 1 : 0; if (k < need) continue; // vraiment dans le milieu
    const seen = new Set([x * 4096 + y]), q = [[x, y]]; // assez de place pour marcher (sans poche fermée par les troncs ou l'eau)
    while (q.length && seen.size < room) { const [cx, cy] = q.shift(); for (const [dx, dy] of NB) { if (dx && dy) continue; const nx = cx + dx, ny = cy + dy, kk = nx * 4096 + ny; if (!seen.has(kk) && !s.blocked(nx, ny)) { seen.add(kk); q.push([nx, ny]); } } }
    if (seen.size < room) continue;
    out.push([x, y]);
  }
  return out;
}
const HOUR = [7, 10, 13, 16, 18, 20, 8, 15, 6, 12, 17, 19], plan = [], S0 = Object.fromEntries(NAMES.map((m) => [m, startsOf(m, WALKS)]));
for (let p = 0; p < WALKS; p++) NAMES.forEach((_, mi) => { // tous : chaque milieu à des heures différentes, de 6 h à 22 h
  const m = NAMES[(mi + p * 3) % NAMES.length], st = S0[m][p], j = plan.length; if (!st) return;
  plan.push({ m, st, hr: AT >= 0 ? AT % 24 : NAMES.length > 1 ? 6 + Math.floor(j * 16 / (WALKS * NAMES.length)) : HOUR[p % HOUR.length] });
});
const mk = () => ({ min: 0, seen: 0, ids: new Set(), sp: {}, small: {}, smallN: 0, inMin: 0, walks: 0 }), tot = mk(), per = Object.fromEntries(NAMES.map((m) => [m, mk()]));
const UNIQ = { wyrm: 1, eel: 1 };
const kindOf = (i) => { const e = s.ext[i] || {}; return e.kind || WILD[s.dv.getUint8(i * 64 + 27) & 3]; };
const wildBeast = (i) => { const e = s.ext[i]; return !(e && e.kind && !fauna.FAUNA[e.kind] && !UNIQ[e.kind]) && !(e && e.tamed); }; // ni bétail, ni bête apprivoisée

plan.forEach(({ m, st, hr }, w) => {
  while (s.minute !== hr * 60) { const c = tick(); if (c && s.minute % 60 === 0) feed(); }
  let [x, y] = st, moved = 0, yaw = (state.hash2D(w, 7, seed) >>> 0) / 4294967296 * 6.283, k = 0, min = 0, seenMin = 0, ri = st[3], dir = 1; const ids = new Set(), sp = {}, vis = new Map(), T = per[m];
  const road = m === 'route' ? town.ROADS[st[2]].cells : null;
  state.setNpc(s, P, { gridX: x, gridY: y });
  while (min < HOURS * 60) {
    const c = tick(); k++;
    if (k % 12 === 0) { // un pas de 2 m toutes les 1,2 s : la marche
      let go = null;
      if (road) { // suivre la route, faire demi-tour au bout
        if (x === road[ri * 2] && y === road[ri * 2 + 1]) { if (ri + dir < 0 || ri + dir >= road.length >> 1) dir = -dir; ri += dir; }
        const dx = Math.sign(road[ri * 2] - x), dy = Math.sign(road[ri * 2 + 1] - y);
        go = [[dx, dy], [dx, 0], [0, dy]].find(([a, b]) => (a || b) && !s.blocked(x + a, y + b, P));
      } else {
        vis.set(x * 4096 + y, (vis.get(x * 4096 + y) | 0) + 1); // pas de cercles : une case déjà foulée attire moins
        const ways = NB.map(([dx, dy]) => [dx, dy, Math.cos(Math.atan2(dy, dx) - yaw) + (inM(m, x + dx, y + dy) ? 0 : -1.5) + -(vis.get((x + dx) * 4096 + y + dy) | 0) * 2]).sort((a, b) => b[2] - a[2]);
        go = ways.find(([dx, dy]) => !s.blocked(x + dx, y + dy, P));
        if (go) yaw = Math.atan2(go[1], go[0]) * 0.5 + yaw * 0.5 + ((state.hash2D(k, w, seed) >>> 0) / 4294967296 - 0.5) * 0.5;
      }
      if (go) { x += go[0]; y += go[1]; moved++; }
      state.setNpc(s, P, { gridX: x, gridY: y });
    }
    const p = state.getNpc(s, P, N);
    const sm = small ? small(p, 0.1) : null;
    if (sm) { T.smallN++; tot.smallN++; for (const q in sm) { T.small[q] = (T.small[q] || 0) + (sm[q] | 0); tot.small[q] = (tot.small[q] || 0) + (sm[q] | 0); } } // moyenne sur chaque pas de 100 ms
    if (c !== 1) continue;
    min++; if (min % 60 === 0) feed(); if (inM(m, x, y)) T.inMin++;
    let any = false;
    for (let i = 0; i < s.npcCount; i++) {
      if (i === P) continue; const f = s.dv.getUint32(i * 64 + 32, true); if (!(f & FL.BEAST) || !(f & FL.ALIVE) || !wildBeast(i)) continue;
      const n = state.getNpc(s, i, N); if (Math.hypot(n.gridX - x, n.gridY - y) > R) continue;
      any = true; if (!ids.has(i)) { ids.add(i); const kk = kindOf(i); sp[kk] = (sp[kk] | 0) + 1; }
    }
    if (any) seenMin++;
  }
  for (const A of [T, tot]) { A.min += min; A.seen += seenMin; A.walks++; ids.forEach((i) => A.ids.add(i)); for (const q in sp) A.sp[q] = (A.sp[q] | 0) + sp[q]; }
  console.log(`balade ${w + 1} (${m}) : départ ${st[0]},${st[1]} à ${hr} h, ${min} min, ${moved} pas, arrivée ${x},${y}, bête en vue ${Math.round(seenMin / min * 100)} % du temps, ${ids.size} bêtes : ${Object.entries(sp).map(([q, n]) => q + ' ' + n).join(', ') || 'aucune'}`);
});
const pct = (a, b) => Math.round(a / Math.max(1, b) * 100), list = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([q, n]) => q + ' ' + n).join(' · ') || 'aucune';
const smallLine = (A) => Object.entries(A.small).map(([q, n]) => `${q} ${(n / Math.max(1, A.smallN)).toFixed(1)}`).join(' · ');
if (NAMES.length > 1) {
  console.log('\nPAR MILIEU (bête en vue · bêtes par heure · espèces) :');
  for (const m of NAMES) { const A = per[m]; if (!A.walks) { console.log(`  ${m.padEnd(7)} aucun départ trouvé`); continue; }
    console.log(`  ${m.padEnd(7)} ${String(pct(A.seen, A.min)).padStart(3)} % · ${(A.ids.size / (A.min / 60)).toFixed(1).padStart(4)}/h · ${Object.keys(A.sp).length} espèces : ${list(A.sp)}${small ? '\n          petite faune : ' + smallLine(A) : ''}`); }
}
const inAll = NAMES.reduce((a, m) => a + per[m].inMin, 0);
console.log(`\nTOTAL graine ${seed}, ${tot.walks} balades, ${tot.min} min (${pct(inAll, tot.min)} % ${NAMES.length > 1 ? 'dans leur milieu' : NAMES[0] === 'bois' ? 'en forêt' : 'dans le milieu ' + NAMES[0]}), rayon ${R} cases :`);
console.log(`  bête sauvage en vue ${pct(tot.seen, tot.min)} % du temps ; ${(tot.ids.size / (tot.min / 60)).toFixed(1)} bêtes distinctes par heure ; ${Object.keys(tot.sp).length} espèces`);
console.log(`  espèces : ${list(tot.sp)}`);
if (small) console.log(`  petite faune à l'écran (en moyenne à chaque instant) : ${smallLine(tot)}`);
console.log(`  places ${s.npcCount} / ${core.SIM.NPC_MAX}`);
