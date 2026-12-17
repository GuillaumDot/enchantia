#!/usr/bin/env node
// tools/fauna.mjs — Recensement de la faune et de qui prend les places d'êtres (plafond SIM.NPC_MAX = 600 : un index ne se reprend
// que pour une bête de même espèce, cause_acts.bring). Monde complet sous Node (sim_core), voyageur nourri qui change de bourg comme
// dans scripts/soak.mjs. Par espèce : vivants, places tenues (vivants + morts pas encore effacés), places créées depuis le relevé
// précédent ; puis les fiches du registre des causes par nature (s.w.cz) et ce que font les groupes des espèces suivies.
//   node tools/fauna.mjs [graine=7] [jours=30] [--every 10] [--only 'fox|lynx'] [--lines] [--water]
// --water : par espèce sauvage, gîtes avec de l'eau à portée, distance à l'eau, soif et faim moyennes, morts de soif / de faim,
// et les départs du jour (wild_home : water, fresh, low, up).
// --only : espèces dont on liste les groupes (phrase de causes.causeLine avec --lines). Lancer avant/après sur une base :
//   git worktree add /tmp/base origin/main && cp tools/fauna.mjs /tmp/base/tools/ && node /tmp/base/tools/fauna.mjs 7 100
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const pos = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !(A[i - 1] || '').match(/^--(every|only)$/));
const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 30), every = +opt('--every', 10), only = new RegExp(opt('--only', '^$')), lines = process.argv.includes('--lines'), water = process.argv.includes('--water');
globalThis.ENCHANTIA_SEED = seed; // la graine fixe les bourgs : posée avant de charger le jeu
const [core, state, grid, collide, town, causes] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'causes'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const FL = { ALIVE: 1, DEAD: 8, BEAST: 256, HOSTILE: 4096, CARCASS: 32768 }, WILD = ['wolf', 'boar', 'bear', 'stag'], TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0);
const flags = (i) => s.dv.getUint32(i * 64 + 32, true);

function tend(hour) { // même voyageur que scripts/soak.mjs : nourri, et il change de bourg toutes les deux heures
  const p = s.playerIdx, n = state.getNpc(s, p); if (!(n.bitFlags & 1)) return;
  state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2 || !TOWNS.length) return;
  const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) { const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, p)) { state.setNpc(s, p, { gridX: x, gridY: y }); return; } }
}

// Catégorie d'une place : espèce d'une bête (bétail compris), sinon gens (habitant, brigand, enfant).
function kindOf(i) {
  const f = flags(i), e = s.ext[i] || {};
  if (f & FL.BEAST) return e.kind || WILD[s.dv.getUint8(i * 64 + 27) & 3];
  if (f & FL.HOSTILE) return 'brigand';
  return (s.dv.getUint8(i * 64 + 63) & 7) < 2 ? 'enfant' : 'gens';
}

let seen = 0;
const ww = water ? await imp('wild_water') : null, DEAD = {}, MOVE = {};
function watch(ev) { // morts de soif / de faim des bêtes sauvages, départs des groupes (wild_home)
  for (const e of ev) {
    if (e.t === 'death' && e.why && (flags(e.idx) & FL.BEAST)) { const k = kindOf(e.idx) + ':' + e.why; DEAD[k] = (DEAD[k] | 0) + 1; }
    if (e.t === 'cause' && e.k === 'move') { const k = (e.kind || '?') + ':' + (e.why || 'faim/loups'); MOVE[k] = (MOVE[k] | 0) + 1; }
  }
}
function waterReport() {
  const I = causes.groupsOf(s, true), K = {};
  for (const g of I.G.values()) {
    if (g.hum || g.farm !== undefined || !ww.DRINKS[g.sp]) continue;
    const c = K[g.sp] || (K[g.sp] = { g: 0, wet: 0, d: 0, th: 0, hu: 0, n: 0 }), d = ww.waterDist(s, g.x, g.y);
    c.g++; if (d <= ww.reachOf(g.sp)) c.wet++; c.d += Math.min(d, 99); c.th += ww.thirstOf(s, g.ids) * g.n; c.hu += g.hun * g.n; c.n += g.n;
  }
  console.log('  eau : ' + Object.entries(K).map(([k, c]) => `${k} ${c.wet}/${c.g} gîtes à l'eau (${Math.round(c.d / c.g)} c.), soif ${Math.round(c.th / c.n)}, faim ${Math.round(c.hu / c.n)}`).join(' · '));
  if (Object.keys(DEAD).length) console.log('  morts : ' + Object.entries(DEAD).map(([k, n]) => `${k} ${n}`).join(' · '));
  if (Object.keys(MOVE).length) console.log('  départs : ' + Object.entries(MOVE).map(([k, n]) => `${k} ${n}`).join(' · '));
}
function report() {
  const K = {};
  for (let i = 0; i < s.npcCount; i++) {
    const k = kindOf(i), f = flags(i), c = K[k] || (K[k] = { live: 0, held: 0, born: 0 });
    if (f & FL.ALIVE) c.live++;
    if (f & (FL.ALIVE | FL.DEAD | FL.CARCASS)) c.held++; // vivant, mort ou carcasse : place pas encore libre
    if (i >= seen) c.born++;
  }
  console.log(`\njour ${s.day} : ${s.npcCount} places (${s.npcCount - seen} nouvelles), plafond ${core.SIM.NPC_MAX}`);
  console.log('  ' + Object.entries(K).sort((a, b) => b[1].live - a[1].live).map(([k, c]) => `${k} ${c.live}${c.held > c.live ? '+' + (c.held - c.live) : ''}${c.born ? ` (+${c.born})` : ''}`).join(' · '));
  seen = s.npcCount;
  if (!causes.causesOn(s)) return;
  const R = {}; for (const id in s.w.cz.g) { const k = s.w.cz.g[id].k; R[k] = (R[k] | 0) + 1; }
  console.log('  fiches : ' + Object.entries(R).map(([k, n]) => `${k} ${n}`).join(' · '));
  if (water) waterReport();
  for (const c of causes.causesOf(s)) if (only.test(c.sp)) console.log(`    ${c.sp} #${c.id} ${c.kind}/${c.doing} n=${c.n} faim=${Math.round(c.famine)} méfaits=${c.toll}${lines ? ' — ' + c.line : ''}`);
}

const d0 = s.day; report();
const combat = await imp('combat');
while (s.day < d0 + days) {
  const clk = core.simTick(s), ev = state.drainSimEvents(s); if (water) watch(ev);
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  if (clk && s.minute % 60 === 0) tend(s.minute / 60);
  if (clk === 2 && (s.day - d0) % every === 0) report();
}
