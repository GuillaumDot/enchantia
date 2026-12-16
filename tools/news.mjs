#!/usr/bin/env node
// tools/news.mjs — Comment circulent les nouvelles (s.w.nv, news.js) : monde complet sous Node (sim_core), même voyageur que
// tools/savesize.mjs. Chaque jour : nouvelles par sorte, lieux qui les savent, par quel moyen (vu, marcheur, roulier, cavalier, lettre,
// Gazette, livre, héros), lettres en route, numéros de la Gazette, légendes, porteurs en mémoire, routes évitées, signalements.
//   node tools/news.mjs [graine=7] [jours=10] [--deed 2] [--show 6]
//   --deed j : au jour j, le héros tue un habitant (slay_civil) à Brumeval (pour suivre sa nouvelle et son signalement jusqu'aux autres bourgs)
//   --show n : détail des n nouvelles les plus graves en fin de course (qui sait, depuis quand, comment)
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const [core, state, grid, collide, town, tid, rep, say] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'tidings', 'repute', 'tid_say'].map(imp));
const pos = process.argv.slice(2).filter((a) => !a.startsWith('--')), opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; };
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 10), deed = opt('--deed', 0), show = opt('--show', 6);
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0);
const ev = {}; s.taps.push((S, L) => { for (const e of L) if (['tiding', 'gazette', 'chronicled', 'spotted', 'manhunt', 'road_fear', 'letter', 'death', 'robbed', 'evidence', 'feat', 'crown'].includes(e.t)) ev[e.t === 'death' ? 'death:' + (e.cause || '?') : e.t] = (ev[e.t] || 0) + 1; });

function tend(hour) { // voyageur nourri qui change de bourg toutes les deux heures (comme scripts/soak.mjs)
  const p = s.playerIdx, n = state.getNpc(s, p); if (!(n.bitFlags & 1)) return;
  state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2 || !TOWNS.length) return;
  const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) { const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, p)) { state.setNpc(s, p, { gridX: x, gridY: y }); return; } }
}
const HOW = tid.HOW, cnt = (a, f) => a.reduce((m, x) => { const k = f(x); m[k] = (m[k] || 0) + 1; return m; }, {});
const fmt = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · ') || '—';

function report() {
  const T = tid.tidOf(s), L = T.L, hows = {}; let knows = 0;
  for (const t of L) for (const p in t.kn) { knows++; const h = HOW[t.kn[p] & 7]; hows[h] = (hows[h] || 0) + 1; }
  const C = s.wt && s.wt.nvc, rd = s.w.rd ? Object.keys(s.w.rd).filter((r) => s.w.rd[r] >= s.day).length : 0;
  console.log(`jour ${s.day} : ${L.length} nouvelles (${fmt(cnt(L, (t) => t.k))}) ; ${knows} lieux×nouvelles ; moyens : ${fmt(hows)}`);
  console.log(`   lettres en route ${T.p ? T.p.length : 0} · Gazette n° ${T.g && T.g.length ? T.g[T.g.length - 1][0] : 0} · légendes ${L.filter((t) => t.lg).length} · porteurs ${C ? C.m.size : 0} · routes évitées ${rd} · héros sait ${(T.h || []).length} · événements ${fmt(ev)}`);
}
function detail() {
  const T = tid.tidOf(s), L = [...T.L].sort((a, b) => b.lv - a.lv || a.d - b.d).slice(0, show);
  for (const t of L) {
    const P = Object.keys(t.kn).map((p) => `${rep.placeById(+p) ? rep.placeById(+p).name : p}@j${t.kn[p] >> 3}/${HOW[t.kn[p] & 7]}`);
    console.log(`  #${t.i} ${t.k} lv${t.lv} j${t.d} à ${t.at} : ${say.factLine(s, t, +Object.keys(t.kn)[0] || 0)}\n     ${P.join(', ')}`);
  }
}

let t0 = Date.now();
for (let d = 0; d < days; d++) {
  const day = s.day;
  if (deed && day === deed) { const m = TOWNS[0], h = state.getNpc(s, s.playerIdx, {}); state.setNpc(s, s.playerIdx, { gridX: m.x + 2, gridY: m.y + 2 }); console.log('  méfait du héros à ' + m.name + ' :', JSON.stringify(rep.commit(s, 'slay_civil', m.x + 2, m.y + 2, { town: m.id }))); void h; }
  while (s.day === day) { const h = s.hour; core.simTick(s); state.drainSimEvents(s); if (s.hour !== h) tend(s.hour); }
  report();
}
detail();
console.log(`${days} jours en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
