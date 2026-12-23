#!/usr/bin/env node
// tools/listen.mjs — Ce que le héros saisit des conversations d'un bourg (listen.js), monde complet sous Node. Il flâne de place en
// place, le regard sur son chemin, s'arrête à chaque halte et tourne la tête ; on compte les répliques que deux habitants échangent
// près de lui : dites (12 cases), à l'ancienne portée (5 cases, sans mur ni regard : tout s'affichait avant la règle), saisies, en
// bribes, et les nouvelles apprises. Le bavardage des veillées (npc_life.js, rendu) n'y est pas.
// --curieux : il va vers la conversation la plus proche et la regarde (le joueur qui veut écouter).
//   node tools/listen.mjs [graine=7] [heures=5] [--from 8] [--town brumeval] [--curieux] [--verbose]
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const pos = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !/^--(from|town)$/.test(A[i - 1] || ''));
const seed = +(pos[0] || 7) >>> 0, hours = +(pos[1] || 5), from = +opt('--from', 8), loud = process.argv.includes('--verbose'), nosy = process.argv.includes('--curieux');
globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, town, LI, MT] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'listen', 'npc_meet'].map(imp));
const T = town.SETTLEMENTS.find((t) => t.key === opt('--town', '')) || town.SETTLEMENTS.filter((t) => t.r > 0).sort((a, b) => b.r - a.r)[0];
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const me = s.playerIdx, N = {}, spots = [[T.x, T.y], ...(T.lots || []).filter((q, i, A) => i % Math.max(1, Math.floor(A.length / 7)) === 0).map((q) => [q.x + 2, q.y + 2])].slice(0, 8);
s.minute = from * 60; state.setNpc(s, me, { gridX: T.x, gridY: T.y });
const C = { said: 0, old: 0, full: 0, part: 0, news: 0, pairs: new Set() }; let k = 0, halt = 0, dx = 1, dy = 0;
const t0 = Date.now();
for (let t = 0; t < hours * 600; t++) {
  const n = state.getNpc(s, me, N), px = n.gridX, py = n.gridY, near = nosy && s._ls && s._ls.chats.length ? s._ls.chats.map((c) => { const a = state.getNpc(s, c.a, {}); return [Math.hypot(a.gridX - px, a.gridY - py), a.gridX, a.gridY]; }).sort((a, b) => a[0] - b[0])[0] : null;
  const to = near ? near.slice(1) : spots[k % spots.length], ddx = to[0] - n.gridX, ddy = to[1] - n.gridY;
  if (t % 10 === 0) {
    if (near && near[0] <= 2.5) { const d = near[0] || 1; dx = ddx / d; dy = ddy / d; halt = 0; } // il s'arrête et les regarde
    else if (halt > 0 && !near) { halt--; const a = halt * 0.8; dx = Math.cos(a); dy = Math.sin(a); } // à l'arrêt : il regarde autour de lui
    else if (Math.abs(ddx) + Math.abs(ddy) <= 1) { k++; halt = 12; }
    else { const x = n.gridX + Math.sign(ddx), y = n.gridY + Math.sign(ddy), d = Math.hypot(Math.sign(ddx), Math.sign(ddy)); dx = Math.sign(ddx) / d; dy = Math.sign(ddy) / d; state.setNpc(s, me, { gridX: x, gridY: y }); }
    state.setNpc(s, me, { hunger: 40, thirst: 40, cold: 0, fatigue: 20 });
  }
  LI.lendEar(s, dx, dy, dx, dy, false); core.simTick(s);
  const p = state.getNpc(s, me, {});
  for (const q of MT.takeSaid(s)) {
    if (q.to === undefined || q.mur) continue; const a = state.getNpc(s, q.i, N);
    C.said++; if (Math.max(Math.abs(a.gridX - p.gridX), Math.abs(a.gridY - p.gridY)) <= MT.MEET.ear) C.old++;
    if (q.show) { C[q.show === q.text ? 'full' : 'part']++; C.pairs.add(Math.min(q.i, q.to) + ':' + Math.max(q.i, q.to)); if (loud) console.log(`${s.minute / 60 | 0}h${String(s.minute % 60 | 0).padStart(2, '0')}  ${q.show}`); }
  }
  for (const e of state.drainSimEvents(s) || []) if (e.t === 'heard' && e.how === 'overheard') C.news++;
}
console.log(`${T.name}, graine ${seed}, ${hours} h dès ${from} h, oreille ${LI.reachOf(s).toFixed(1)} cases : ${C.said} répliques dites à 12 cases, ${C.old} à l'ancienne portée ; saisies ${C.full}, en bribes ${C.part}, ${C.pairs.size} couples suivis, ${C.news} nouvelles apprises (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
