#!/usr/bin/env node
// tools/tick.mjs — À-coups de la simulation : chaque pas (simTick, 100 ms de jeu) est chronométré sous Node, et les pas longs sont
// attribués à leurs fonctions. Un pas de 40 ms = une image figée à l'écran, même si la moyenne est bonne.
//   node tools/tick.mjs --at 40,52 --mins 240 [--from 8] [--seed 7] [--root /tmp/base] [--top 30] [--over 3]
//   --phase : coût de chaque étape de simTick à l'heure pleine, à la dizaine, à la minute et entre deux · --from h : heure de départ · --over ms : seuil compté par fonction. La dernière ligne donne l'empreinte du monde : la même avant et
//   après = l'optimisation n'a rien changé au jeu (comparer deux arbres avec --root).
import path from 'path';
import crypto from 'crypto';
import { pathToFileURL } from 'url';
import { Session } from 'inspector/promises';
import { ROOT } from './lib/repo.mjs';
import { readProfile, tally, peaks } from './lib/cpuprof.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const SRC = path.join(path.resolve(opt('--root', ROOT)), 'www', 'src'), seed = +opt('--seed', 7) >>> 0, [px, py] = opt('--at', '40,52').split(',').map(Number), mins = +opt('--mins', 240), top = +opt('--top', 30);
globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, combat] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'combat'].map((m) => import(pathToFileURL(path.join(SRC, m + '.js')).href)));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
s.minute = +opt('--from', 8) * 60; state.setNpc(s, s.playerIdx, { gridX: px, gridY: py });
const step = () => { core.simTick(s); let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); state.drainSimEvents(s); if (s.tick % 600 === 0) state.setNpc(s, s.playerIdx, { hunger: 40, thirst: 40, cold: 0, fatigue: 20 }); };
for (let i = 0; i < 300; i++) step(); // une demi-heure de jeu : le code est chaud, les gens sont en route
const S = new Session(); S.connect(); await S.post('Profiler.enable'); await S.post('Profiler.setSamplingInterval', { interval: 200 }); await S.post('Profiler.start');
function __sync() { const t = performance.now(); while (performance.now() - t < 12); return t; }
const t0 = __sync(), W = []; for (let i = 0; i < mins * 10; i++) { const a = performance.now(); step(); W.push([a, performance.now(), s.minute, s.sub | 0]); }
const P = readProfile((await S.post('Profiler.stop')).profile), off = P.first('__sync') - t0 * 1000, all = tally(), pk = peaks(+opt('--over', 3) * 1000), ms = W.map((w) => w[1] - w[0]).sort((a, b) => a - b), n = ms.length;
for (const [a, b] of W) { const T = P.sum(a * 1000 + off, b * 1000 + off); pk.add(T); for (const [k, v] of T.cum) all.cum.set(k, (all.cum.get(k) || 0) + v); all.tot += T.tot; }
console.log(`${n} pas · moyenne ${(ms.reduce((a, b) => a + b, 0) / n).toFixed(2)} ms · p95 ${ms[(n * 0.95) | 0].toFixed(1)} · p99 ${ms[(n * 0.99) | 0].toFixed(1)} · pire ${ms[n - 1].toFixed(1)} · plus de 8 ms : ${ms.filter((x) => x > 8).length} · plus de 16 ms : ${ms.filter((x) => x > 16).length}`);
console.log(`— ms dans son pire pas · pas où elle passe ${opt('--over', 3)} ms · ms en tout`); pk.show(top, /^(step|simTick|\(anonyme\) (tick|node)|__) ?(tick|sim_core)?/);
console.log('— les pires pas (minute : fonctions de premier rang)'); for (const w of [...W].sort((a, b) => b[1] - b[0] - a[1] + a[0]).slice(0, 8)) { const T = P.sum(w[0] * 1000 + off, w[1] * 1000 + off); console.log((w[1] - w[0]).toFixed(1).padStart(8) + ` ms ${(w[2] / 60) | 0}h${String(w[2] % 60).padStart(2, '0')} : ` + T.top('cum', 80).filter(([k, v]) => / \w+\.js:/.test(k) && !/ sim_core| tick\.mjs/.test(k) && v > 1500 && /^(step|haltAt|simDay|cross |think|advance)/.test(k)).slice(0, 9).map(([k, v]) => k.split(' ')[0] + ' ' + (v / 1000).toFixed(1)).join(' · ')); }
if (argv.includes('--phase')) { // coût moyen (ms) de chaque étape de simTick selon l'instant : heure pleine, dizaine de minutes, minute, autre pas
  const names = [...new Set(core.simTick.toString().match(/\b(?:step\w+|chemStep|simDay)(?=[.(])/g))], C = [0, 0, 0, 0], M = new Map(names.map((k) => [k, [0, 0, 0, 0]]));
  for (const w of W) { const c = w[3] ? 3 : w[2] % 60 === 0 ? 0 : w[2] % 10 === 0 ? 1 : 2, T = P.sum(w[0] * 1000 + off, w[1] * 1000 + off); C[c]++; for (const [k, v] of T.cum) { const m = M.get(k.split(' ')[0].split('.')[0]); if (m && /^\S+ \S+/.test(k) && !k.split(' ')[0].includes('.')) m[c] += v / 1000; } }
  console.log(`— ms par pas : heure pleine (${C[0]}) · dizaine (${C[1]}) · minute (${C[2]}) · autre pas (${C[3]})`);
  for (const [k, m] of [...M].map(([k, m]) => [k, m.map((v, i) => v / (C[i] || 1))]).sort((a, b) => Math.max(...b[1]) - Math.max(...a[1])).slice(0, top)) console.log(m.map((v) => v.toFixed(2).padStart(8)).join('') + '  ' + k);
}
const deep = crypto.createHash('sha1').update(JSON.stringify([s.w, s.ext, s.rel, s.structures], (k, v) => (v instanceof Map ? ['M', ...v] : v instanceof Set ? ['S', ...v] : ArrayBuffer.isView(v) ? Array.from(v) : typeof v === 'function' ? undefined : v))).digest('hex').slice(0, 12);
console.log(`empreinte ${core.worldHash(s).toString(16)} · ${deep} · jour ${s.day}, ${(s.minute / 60) | 0} h ${s.minute % 60}`);
process.exit(0);
