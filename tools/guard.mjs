#!/usr/bin/env node
// tools/guard.mjs — Le guet d'un lieu heure par heure (Node, sans rendu) : qui est sur le rempart ou dans la tour, qui tient la porte, qui
// marche ; combien de places chacun a parcourues, qui reste planté ; les alertes et les dangers aperçus.
//   node tools/guard.mjs brumeval                 une journée, une ligne par heure (le héros loge au milieu du bourg)
//   node tools/guard.mjs all --hours 6            un résumé par lieu : heures couvertes en haut, places parcourues
// Options : --seed 7, --from 8 (heure de départ), --hours 24, --at x,y (où se tient le héros), --who (le détail de chaque garde).
import { pathToFileURL } from 'url';
import path from 'path';
import { ROOT } from './lib/repo.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const seed = +opt('--seed', 7), from = +opt('--from', 8), hours = +opt('--hours', 24), want = (argv[0] && !argv[0].startsWith('--') ? argv[0] : 'brumeval').toLowerCase(), who = argv.includes('--who');
globalThis.ENCHANTIA_SEED = seed;
const imp = (m) => import(pathToFileURL(path.join(ROOT, 'www/src', m + '.js')).href), [state, grid, collide, core, town, sites, wall, posts, ward] = await Promise.all(['state', 'grid', 'collide', 'sim_core', 'settlement', 'settle_sites', 'ward_wall', 'ward_posts', 'ward'].map(imp));
const flat = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), N = {}, all = want === 'all', KIND = { ronde: 'rempart', tower: 'tour', gate: 'porte', beat: 'ronde à pied', entry: 'entrée', fire: 'feu', work: 'poste' };
const places = [...town.SETTLEMENTS, ...sites.SITES].filter((t) => all ? true : flat(t.name || '').includes(flat(want)));
if (!places.length) { console.log('lieu inconnu'); process.exit(1); }
for (const t of places) {
  const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' });
  core.installSim(s);
  const crew = []; for (let i = 0; i < s.npcCount; i++) if (s.ext[i] && s.ext[i].qt !== undefined && s.ext[i].town === t.id && i !== s.playerIdx) crew.push(i);
  if (all && !crew.length) continue;
  const at = opt('--at'), [hx, hy] = at ? at.split(',').map(Number) : [Math.round(t.x), Math.round(t.y)]; let ok = [hx, hy]; for (let r = 0; r < 6 && s.blocked(...ok); r++) for (let d = 0; d < 8 && s.blocked(...ok); d++) ok = [hx + Math.round(Math.cos(d * 0.785) * r), hy + Math.round(Math.sin(d * 0.785) * r)];
  s.minute = from * 60; const seen = {}, last = {}, run = {}; let cover = 0; const ev = {}, t0 = performance.now();
  if (!all) console.log(`${t.name} (${ward.placeKind(t.id)}, graine ${seed}) : ${crew.length} gens du guet, quarts ${[0, 1, 2].map((q) => crew.filter((i) => s.ext[i].qt === q).length).join('/')}, ${posts.postsOf(s, t.id).ups.length} accès`);
  for (let h = 0; h < hours; h++) {
    let upMin = 0; const moves = {};
    for (let m = 0; m < 60; m++) {
      if (m % 5 === 0) for (let q = 0; q < 60; q++) { // le héros se range : à moins de 2 cases, les gens s'arrêtent pour lui parler
        const v = state.hash2D(q, h * 60 + m, 5) >>> 0, x = hx - 6 + v % 13, y = hy - 6 + (v >>> 8) % 13; if (s.blocked(x, y)) continue; let near = 0;
        for (let i = 0; i < s.npcCount && !near; i++) { const n = state.getNpc(s, i, N); if (i !== s.playerIdx && Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y)) < 3) near = 1; } if (!near) { ok = [x, y]; break; }
      }
      state.setNpc(s, s.playerIdx, { gridX: ok[0], gridY: ok[1], hp: 100, hunger: 0, thirst: 0, fatigue: 0 });
      if (s.combat) { s.combat = null; for (let i = 0; i < s.npcCount; i++) { const n = state.getNpc(s, i, N); if (n.bitFlags & 4) state.setNpc(s, i, { bitFlags: n.bitFlags & ~4 }); } } // le héros ne se bat pas : le lieu vit
      for (let k = 0; k < 10; k++) core.simTick(s);
      for (const e of s.events.splice(0)) if (e.t === 'ward') ev[e.k] = (ev[e.k] | 0) + 1;
      let up = 0; for (const i of crew) { const u = wall.upOf(s, i); if (!u) continue; up++; if (last[i] !== undefined && last[i] !== u.k) { moves[i] = (moves[i] | 0) + 1; run[i] = (run[i] | 0) + 1; } last[i] = u.k; }
      if (up) upMin++;
    }
    cover += upMin / 60;
    if (!all) { const L = crew.map((i) => { const n = state.getNpc(s, i, N), u = wall.upOf(s, i), q = posts.postOf(s, i), r = s.rt && s.rt[i]; return u ? `${i} EN HAUT ${u.k < 0 ? 'tour' : `${u.k} (${moves[i] | 0} places)`}` : who ? `${i}${'abc'[s.ext[i].qt]} ${r ? r.act : '?'}${r && r.in ? ' (dedans)' : ''} ${q ? KIND[q.k] : ''} ${n.gridX},${n.gridY}` : ''; }).filter(Boolean); console.log(`${String(s.minute / 60 | 0).padStart(2)} h  en haut ${(upMin / 60 * 100).toFixed(0)} % de l'heure  ${L.join(' · ')}`); }
  }
  console.log(`${all ? `${(t.name || '').padEnd(22)} ${ward.placeKind(t.id).padEnd(8)} ${crew.length} gardes  ` : 'Total : '}${cover.toFixed(1)} h sur ${hours} avec quelqu'un en haut ; ${Object.values(run).reduce((a, b) => a + b, 0)} places parcourues ; ${JSON.stringify(ev)} ; ${((performance.now() - t0) / hours / 600).toFixed(2)} ms par pas`);
}
