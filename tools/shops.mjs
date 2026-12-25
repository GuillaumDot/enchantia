#!/usr/bin/env node
// tools/shops.mjs — L'heure de retour annoncée par chaque commerce, comparée au vrai retour, sur un monde complet sous Node.
//   node tools/shops.mjs [graine=7] [jours=3] [--at 40,52] [--far 24] [--log 40]   --at : le héros se tient là (les gens marchent vraiment) ; sinon au bourg 0
// Par raison (repas, nuit, office, course, pluie) : absences, écart moyen et pire (minutes, > 0 : plus tard que dit), part tenue au quart d'heure.
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, pos = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1] || '').startsWith('--'));
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 3), log = +opt('--log', 0); globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, combat, NN, ST, SH, SL] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'combat', 'npc_names', 'settlement', 'shop_hours', 'shop_slate'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const T0 = ST.SETTLEMENTS[0], [hx, hy] = opt('--at', `${Math.round(T0.x)},${Math.round(T0.y) + 2}`).split(',').map(Number), FAR = +opt('--far', 24);
state.setNpc(s, s.playerIdx, { gridX: hx, gridY: hy });
const hm = (t) => (t === null ? '?' : `j${Math.floor(t / 1440)} ${Math.floor((t % 1440) / 60)}h${String(t % 60).padStart(2, '0')}`), open = new Map(), R = {}, L = []; let last = -1, seen = 0, away = 0; const d0 = s.day;
while (s.day < d0 + days) {
  core.simTick(s); state.drainSimEvents(s);
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  const p = s.playerIdx, x = state.getNpc(s, p, {}); if (x.bitFlags & 1) state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: x.maxHp, gridX: hx, gridY: hy });
  if (s.minute === last) continue; last = s.minute; const now = s.day * 1440 + s.minute;
  for (const P of SH.shopsOf(s).values()) {
    if (Math.max(Math.abs(P.x - hx), Math.abs(P.y - hy)) > FAR) continue; seen++;
    const q = SH.keeping(s, P), o = open.get(P.id); if (q < 2) { away++; const w = SL.slateOf(s, P); if (!o && w) open.set(P.id, { t: now, at: w.at, why: w.why, k: w.k, i: w.i, n: 1 }); else if (o && w && w.at !== o.at && !w.c) { o.at = w.at; o.why = w.why; o.n++; } continue; }
    if (!o) continue; open.delete(P.id); const r = R[o.why] || (R[o.why] = { n: 0, d: [], none: 0 }); r.n++; if (o.at === null) r.none++; else r.d.push(now - o.at);
    if (L.length < log) L.push(`${P.fr.padEnd(22)} ${NN.personOf(s, o.i).first.padEnd(12)} ${(o.k || o.why).padEnd(8)} parti ${hm(o.t)}, annoncé ${hm(o.at)}, revenu ${hm(now)} (${o.at === null ? '?' : (now - o.at > 0 ? '+' : '') + (now - o.at)})`);
  }
}
console.log(`graine ${seed}, ${days} jours, héros en ${hx},${hy} : ${[...SH.shopsOf(s).values()].filter((P) => Math.max(Math.abs(P.x - hx), Math.abs(P.y - hy)) <= FAR).map((P) => P.fr).join(', ')}\nsans personne ${Math.round(100 * away / Math.max(1, seen))} % du temps`);
for (const k in R) { const r = R[k], D = r.d.slice().sort((a, b) => a - b), m = D[D.length >> 1]; console.log(`${k.padEnd(8)} ${String(r.n).padStart(3)} absences, écart médian ${m ?? '-'} min, de ${D[0] ?? '-'} à ${D[D.length - 1] ?? '-'}, tenu à 15 min près ${Math.round(100 * D.filter((d) => Math.abs(d) <= 15).length / Math.max(1, D.length))} %${r.none ? `, sans heure ${r.none}` : ''}`); }
if (L.length) console.log(L.join('\n'));
