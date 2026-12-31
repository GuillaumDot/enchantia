// tools/terres.mjs — Qui se terre dans les égouts, jour par jour (drain_crew.js, drain_hide.js, drain_band.js) : chaque bande de brigands (état, hommes,
// garde-manger, réseau d'égout le plus proche de son camp, terrée ou non), et le compte des gens du fond par genre. Le héros est mis à l'écart.
//   node tools/terres.mjs [jours=30] [--seed 7] [--all]     --all : une ligne par jour, sinon seulement les jours où quelque chose change
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, days = +(A[0] && !A[0].startsWith('--') ? A[0] : 30), seed = +opt('seed', 7), all = A.includes('--all');
globalThis.ENCHANTIA_SEED = seed;
const S = '../www/src/', I = (m) => import(S + m + '.js'), [state, core, collide, grid, CZ, DM, DC, ST, combat, DW] = await Promise.all(['state', 'sim_core', 'collide', 'grid', 'causes', 'drain_map', 'drain_crew', 'settlement', 'combat', 'drain_walk'].map(I));
const DB = await I('drain_band').catch(() => null);
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s); state.setNpc(s, s.playerIdx, { gridX: 900, gridY: 900 });
const KIND = ['dormeur', 'cureur', 'ronde', 'fuyard', 'porteur', 'ratier', 'abrité', 'recherché', 'brigand'], cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
const netOf = (g) => { let b = null, bd = 1e9; for (const q of DM.drainUnit.reg(s).L) { const d = cheb(q.T.x, q.T.y, g.x, g.y) - (q.T.r | 0); if (d < bd) { bd = d; b = q.T; } } return b ? `${b.name} à ${Math.max(0, bd)}` : 'aucun'; };
const line = () => {
  const R = s.w.cz.g, L = [], n = {}; for (const i of DC.crewOf(s)) { const G = s.ext[i] && s.ext[i].dn; if (G) n[G[0]] = (n[G[0]] | 0) + 1; }
  for (const g of CZ.groupsOf(s).G.values()) {
    const r = R[g.id]; if (!r || r.k !== 'band') continue; const low = g.ids.filter((i) => s.ext[i].dn && s.ext[i].dn[0] === 8), deep = low.filter((i) => DW.under(state.getNpc(s, i, {}).gridX)).length;
    L.push(`  bande ${String(g.id).padStart(3)} ${r.st.padEnd(7)} ${g.n} h. vivres ${Math.round(r.f || 0)} camp ${g.x},${g.y} · ${netOf(g)}${low.length ? ` · TERRÉE à ${ST.SETTLEMENTS[s.ext[low[0]].dn[1]].name} (${deep}/${low.length} au fond)` : ''}${r.dh > s.day ? ' · débusquée' : ''}`);
  }
  return L.join('\n') + '\n  au fond : ' + (Object.entries(n).map(([k, v]) => `${KIND[k] || k} ${v}`).join(', ') || 'personne');
};
const d0 = s.day, tot = { down: 0, flush: 0 }; let last = s.day, was = ''; console.log('jour ' + s.day + '\n' + line());
while (s.day < d0 + days) {
  core.simTick(s); if (s.combat) combat.runAiTurn(s);
  for (const e of state.drainSimEvents(s)) if (e.t === 'cause' && e.kind === 'band' && (e.k === 'lair' || e.k === 'flush')) { tot[e.k === 'lair' ? 'down' : e.k]++; console.log(`   j${s.day} ${String(s.minute / 60 | 0).padStart(2)} h : bande ${e.g} ${e.k === 'lair' ? 'descend sous' : 'débusquée de'} ${ST.SETTLEMENTS[e.town] ? ST.SETTLEMENTS[e.town].name : e.town}`); }
  if (s.day !== last) { last = s.day; const t = line(); if (all || t !== was) console.log('jour ' + s.day + '\n' + t); was = t; }
}
console.log(`total : ${tot.down} descentes, ${tot.flush} bandes débusquées` + (DB ? '' : ' (drain_band.js absent)'));
