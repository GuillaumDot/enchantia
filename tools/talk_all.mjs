#!/usr/bin/env node
// tools/talk_all.mjs — Parler à TOUT le monde sans navigateur : chaque habitant de l'île (bourgs, carrefours, camps, repaires), l'accueil,
// chaque choix proposé, puis chaque choix du menu qui s'ouvre. Une réponse qui plante (« Erreur interceptée » dans le jeu) sort avec
// celui à qui on parlait, le choix et la ligne de code. Code de sortie 1 s'il y en a une.
//   node tools/talk_all.mjs [graine=7] [--at 0:11,1:9,3:20] [--list] [--only carrefour]
//   --at : jour:heure de chaque tournée ; --list : accueil et choix proposés seulement (rapide) ; --only : ceux d'un bourg ou d'un lieu.
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const seed = +(argv[0] && !argv[0].startsWith('--') ? argv[0] : 7) >>> 0, only = opt('--only', ''); globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, town, DW, IN, LO] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'data_world', 'interact_npc', 'npc_look'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const FL = DW.MATH_CAPS.FLAGS, me = s.playerIdx, bad = new Map(); let asked = 0, met = 0;
const where = (i) => { const e = s.ext[i] || {}, t = town.SETTLEMENTS.find((q) => q.id === e.town); return t ? t.name : e.town === undefined ? 'sans bourg' : 'lieu ' + e.town; };
const attempt = (i, k, f) => { try { asked++; return f(); } catch (err) { const at = ((err.stack || '').split('\n').find((l) => /www\/src/.test(l)) || '').replace(/^.*www\/src\//, '').replace(/\)$/, ''), id = err.message + ' @ ' + at, b = bad.get(id) || bad.set(id, { n: 0, ex: [] }).get(id); b.n++; if (b.ex.length < 4) b.ex.push(`#${i} ${LO.npcRole(state.getNpc(s, i, {}), s.ext[i])}, ${where(i)}, choix ${k}, jour ${s.day} ${(s.minute / 60) | 0} h`); return null; } };
for (const [d, h] of opt('--at', '0:11,1:9,3:20').split(',').map((x) => x.split(':').map(Number))) {
  const until = (s.day0 ??= s.day) * 1440 + d * 1440 + h * 60; while (s.day * 1440 + s.minute < until) { core.simTick(s); state.drainSimEvents(s); if (s.combat) s.combat = null; state.setNpc(s, me, { hunger: 40, thirst: 40, cold: 0, fatigue: 20 }); }
  for (let i = 0; i < s.npcCount; i++) {
    const x = state.getNpc(s, i, {}); if (i === me || !(x.bitFlags & FL.ALIVE) || x.bitFlags & FL.BEAST) continue; if (only && !where(i).toLowerCase().includes(only)) continue;
    state.setNpc(s, me, { gridX: x.gridX + 1, gridY: x.gridY, copper: 500 }); met++;
    attempt(i, 'accueil', () => IN.npcChoose.greet(s, i)); const L = attempt(i, '(choix)', () => IN.npcChoices(s, i, 'root')) || []; if (argv.includes('--list')) continue;
    for (const c of L) { if (c.off) continue; const r = attempt(i, c.k, () => IN.npcChoose(s, i, c.k)); if (r && r.mode && r.mode !== 'root') for (const c2 of attempt(i, c.k + ' (menu)', () => IN.npcChoices(s, i, r.mode)) || []) if (!c2.off && c2.k !== 'back') attempt(i, c.k + ' > ' + c2.k, () => IN.npcChoose(s, i, c2.k)); if (s.combat) s.combat = null; }
    state.drainSimEvents(s);
  }
}
console.log(`graine ${seed} : ${met} rencontres, ${asked} choix joués, ${bad.size} panne(s)`);
for (const [id, b] of bad) console.log(`  ✗ ${b.n} × ${id}\n      ${b.ex.join('\n      ')}`);
process.exit(bad.size ? 1 : 0);
