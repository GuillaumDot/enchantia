// tools/lib/world_looks.mjs — Tenues de vrais habitants (monde complet sous Node, graine et jours donnés) : npc_look.deriveNpcLook
// avec l'état du monde, pour une planche (tools/pw/rig.mjs --world) ou une comparaison avant/après (--root : autre arbre, ex. main).
//   worldLooks({ root, who: 'guard@rochefer,smith,trade:miller,unit,rank', seed: 7, days: 2 }) -> [{ t, …look }]
// who : rôle[@bourg] (npcRole, clé de settlement.js), trade:métier (livelihood.tradeOf), unit (soldat du roi), rank (capitaine),
// rich / poor (la plus grosse ou la plus maigre bourse) ; la première personne vivante qui convient est prise, sans doublon.
import { pathToFileURL } from 'url';
import path from 'path';
import { srcDir } from './repo.mjs';

export async function worldLooks({ root, who, seed = 7, days = 2 }) {
  const dir = root ? path.join(root, 'www', 'src') : srcDir(), imp = (m) => import(pathToFileURL(path.join(dir, m + '.js')).href);
  const [core, state, grid, collide, look, live, town] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'npc_look', 'livelihood', 'settlement'].map(imp));
  const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
  for (let t = 0, n = days * 14400; t < n; t++) core.simTick(s);
  const key = (id) => (town.SETTLEMENTS.find((x) => x.id === id) || {}).key, name = (id) => (town.SETTLEMENTS.find((x) => x.id === id) || {}).name || '';
  const used = new Set(), out = [], all = [];
  for (let i = 0; i < s.npcCount; i++) { const n = state.getNpc(s, i, {}), e = s.ext[i]; if (e && n.bitFlags & 1 && !(n.bitFlags & 256) && i !== s.playerIdx) all.push([i, n, e]); }
  for (const w of who.split(',')) {
    const [what, tk] = w.split('@'), [kind, arg] = what.includes(':') ? what.split(':') : ['role', what];
    const ok = ([i, n, e]) => !used.has(i) && (!tk || key(e.town) === tk) && (kind === 'trade' ? live.tradeOf(s, i, n, e) === arg
      : arg === 'unit' ? e.unit !== undefined && !e.rank : arg === 'rank' ? !!e.rank : arg === 'rich' || arg === 'poor' ? look.npcRole(n, e) !== 'child' : look.npcRole(n, e) === arg);
    let c = all.filter(ok); if (arg === 'rich' || arg === 'poor') c = c.sort((a, b) => (arg === 'rich' ? b[1].copper - a[1].copper : a[1].copper - b[1].copper)).slice(0, 1);
    const p = c[0]; if (!p) { out.push({ t: w + ' : personne' }); continue; }
    const [i, n, e] = p; used.add(i);
    const L = look.deriveNpcLook(n, e, s.day, s), tr = live.tradeOf(s, i, n, e);
    out.push({ ...L, t: [tr || L.role, name(e.town)].filter(Boolean).join(' · ') + (e.rank ? ' (capitaine)' : '') + ' · ' + n.copper + ' c' });
  }
  return out;
}
