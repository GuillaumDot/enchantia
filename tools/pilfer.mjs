#!/usr/bin/env node
// tools/pilfer.mjs — Vols, cachettes et lumières des habitants, mesurés par jour : bourses et denrées prises (vus, sentis, renoncés, loin du
// héros), voleurs rattrapés ou envolés, cambriolages, parties de cache-cache, postures par raison, flammes portées la nuit. Monde complet
// sous Node (sim_core), voyageur nourri, posé au cœur d'un bourg. Sert à régler pilfer*.js : assez pour qu'on en voie, pas un repaire.
//   node tools/pilfer.mjs [graine=7] [jours=3] [--town 0] [--purse 80] [--who]     --who : qui est tenté dans le bourg ; --purse : bourse du héros
//   node tools/pilfer.mjs 7 2 --say 30                                   30 faits relus dans l'ordre
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, pos = argv.filter((a, i) => !a.startsWith('--') && !(/^--(town|say|purse)$/.test(argv[i - 1] || '')));
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 3), tn = +opt('--town', 0), say = +opt('--say', 0), purse = +opt('--purse', 0); globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, combat, NN, LV, PF, ST, HT, LT] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'combat', 'npc_names', 'livelihood', 'pilfer', 'settlement', 'hero_traits', 'light'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const T = ST.SETTLEMENTS[tn], H = s.playerIdx, D = [], d0 = s.day, lines = [], why = {}, end = {}, thieves = {}; let flames = 0, nights = 0, hid = 0;
const nm = (i) => i < 0 ? '?' : i === H ? 'le héros' : `${NN.personOf(s, i).first} (${LV.tradeOf(s, i) || '?'}, ${HT.traitsOf(s, i).temper.k})`, bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const day = () => D[s.day - d0] || (D[s.day - d0] = {}), note = (t) => lines.push(`j${s.day} ${String((s.minute / 60) | 0).padStart(2, '0')}h${String(s.minute % 60 | 0).padStart(2, '0')} ${t}`);
let at = [T.x, T.y]; for (let r = 0; r < 8 && s.blocked(at[0], at[1]); r++) at = [T.x + r, T.y + (r % 3)];
const put = () => { const x = state.getNpc(s, H); if (x.bitFlags & 1) state.setNpc(s, H, { gridX: at[0], gridY: at[1], hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: x.maxHp }); }; put(); if (purse) state.setNpc(s, H, { copper: purse });
if (argv.includes('--who')) { const L = []; for (let i = 0; i < s.npcCount; i++) if (s.ext[i] && s.ext[i].town === tn) { const t = PF.temptOf(s, i); if (t >= 25) L.push([t, i]); } L.sort((a, b) => b[0] - a[0]); console.log(L.map(([t, i]) => `${t} ${nm(i)} ${state.getNpc(s, i).copper} p.`).join('\n')); }
while (s.day < d0 + days) {
  core.simTick(s);
  for (const e of state.drainSimEvents(s) || []) {
    if (e.t === 'pilfer') { const k = e.felt ? 'senti' : e.seen ? 'vu' : 'réussi'; bump(day(), (e.far ? 'loin ' : 'près ') + k); if (e.of === H) bump(day(), 'héros'); bump(thieves, e.idx); note(`${nm(e.idx)} vole ${nm(e.of)} : ${e.item || e.n + ' pièces'} ${k}${e.far ? ' (loin)' : ''}`); }
    else if (e.t === 'pilfer_balk') { bump(day(), 'renonce'); note(`${nm(e.idx)} renonce devant ${nm(e.of)}, vu par ${nm(e.by)}`); } else if (e.t === 'pilfer_miss') note(`${nm(e.idx)} s'aperçoit : ${e.item || e.n + ' pièces'}`);
    else if (e.t === 'pilfer_end') { bump(end, e.how); note(`${nm(e.idx)} ${e.how} par ${nm(e.by)}`); } else if (e.t === 'pilfer_cry') note(`${nm(e.idx)} crie au voleur sur ${nm(e.by)}`);
    else if (e.t === 'ward' && /^(burgled|thief)$/.test(e.k)) { bump(day(), e.k === 'thief' ? 'cambrioleur vu' : 'cambriolé'); note(`${e.k} ${e.idx >= 0 ? nm(e.idx) : ''} bourg ${e.p}`); } else if (e.t === 'lurker') note(`rôdeur ${nm(e.idx)} surpris par ${nm(e.by)}`);
    else if (e.t === 'seek') { if (e.k === 'count') bump(day(), 'cache-cache'); if (e.k === 'found') bump(day(), 'trouvés'); } else if (e.t === 'stoop' && e.p) bump(why, e.why + (e.p > 1 ? ' couché' : ' accroupi'));
    else if (e.t === 'mind_end' && e.k === 'steal') bump(end, 'but ' + (e.ok ? 'ok' : 'raté ' + e.at));
  }
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  if (s.tick % 10 === 0) { put(); if (s.tick % 100 === 0 && LT.ambient(s) < 0.4) { nights++; for (let i = 0; i < s.npcCount; i++) if (LT.litOf(s, i)) { const n = state.getNpc(s, i); if (Math.abs(n.gridX - at[0]) < 24 && Math.abs(n.gridY - at[1]) < 24) flames++; } } }
}
const cols = [...new Set(D.flatMap((d) => Object.keys(d || {})))], fmt = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ');
console.log(`graine ${seed}, ${days} jours, au cœur de ${T.name}\njour  ${cols.map((c) => c.padStart(Math.max(8, c.length + 2))).join('')}`);
Array.from(D, (d, k) => console.log(String(d0 + k).padStart(4) + '  ' + cols.map((c) => String((d || {})[c] || 0).padStart(Math.max(8, c.length + 2))).join('')));
console.log(`fins : ${fmt(end)}\nvoleurs : ${Object.keys(thieves).length} (${fmt(Object.fromEntries(Object.entries(thieves).map(([i, n]) => [nm(+i), n])))})\npostures : ${fmt(why)}\nflammes près du héros, en moyenne la nuit : ${(flames / Math.max(1, nights)).toFixed(1)}`);
if (say) { const st = Math.max(1, lines.length / say); for (let i = 0; i < lines.length; i += st) console.log(lines[Math.floor(i)]); }
