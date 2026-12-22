#!/usr/bin/env node
// tools/halls.mjs — Les grandes salles d'une graine (settle_halls, settle_castle, hall_plan, hall_life) : plan ASCII, et qui y tient sa place.
//   node tools/halls.mjs [--seed 7]                      chaque salle : numéro, type, taille, porte, plan dessiné
//   node tools/halls.mjs --levels 'tavern|castle' [--all] tous les niveaux de ces bâtiments (un par taille ; --all : tous) : pièces, cloisons, escalier H
//   node tools/halls.mjs --life [--seed 7]               joue l'heure de chaque salle (~20 s) : présents / attendus par service, et où sont les absents
//   node tools/halls.mjs --who 212:692 --at 10.3         suit un habitant 45 minutes devant la salle 212 : case, acte, place visée
// Le héros est posé à côté de la porte : un attendu « serve » immobile tout contre lui s'est arrêté pour lui parler, ce n'est pas un blocage.
import path from 'path';
import { ROOT } from './lib/repo.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, seed = +opt('--seed', 7);
globalThis.ENCHANTIA_SEED = seed; const imp = (m) => import(path.join(ROOT, 'www/src', m + '.js'));
const G = await imp('grid'), I = await imp('interiors'), H = await imp('hall_plan'), halls = I.ROOMS.filter((r) => r.in && r.hall);

if (argv.includes('--levels')) { // H escalier, L lit, r rangement, T table, s siège, A âtre, | - cloison, : porte
  const re = new RegExp(opt('--levels', '.').replace(/^--.*/, '.')), seen = new Set(), CH = { bed: 'L', store: 'r', table: 'T', seat: 's', hearth: 'A', altar: 'E', bar: 'B', chest: 'C' };
  for (const r of I.ROOMS) {
    if (!r.in || !r.stair || !re.test(r.type)) continue; const [dx, dy] = r.d, hw = (r.w - 1) >> 1, W = (lx, lz) => [r.x + lx * dy + lz * dx, r.y - lx * dx + lz * dy];
    for (const k of [...r.floors.map((f) => f.k), 0].sort((a, b) => b - a)) {
      const key = r.type + r.w + 'x' + r.dp + k; if (seen.has(key) && !argv.includes('--all')) continue; seen.add(key);
      const L = I.roomAt.level(r, k), set = (E) => new Set((E || []).flatMap(([a, b, c, d]) => [[a, b, c, d] + '', [c, d, a, b] + ''])), cut = set(L.walls), gate = set(L.doors), eg = (a, b) => (cut.has([...a, ...b] + '') ? 1 : gate.has([...a, ...b] + '') ? 2 : 0);
      console.log(`${r.type} ${r.id} · ${r.w}x${r.dp} · niveau ${k} · ${L.rooms ? L.rooms.map((q) => q.name).join(', ') : 'rez-de-chaussée'}`);
      for (let lz = 2 - r.dp; lz <= 1; lz++) {
        let a = '', b = ''; for (let lx = -hw; lx <= hw; lx++) { const c = W(lx, lz), it = L.items.find((q) => q.use && q.cx === c[0] && q.cy === c[1]); a += (c[0] === r.stair.x && c[1] === r.stair.y ? 'H' : it ? CH[it.use] || 'o' : '.') + (lx < hw ? ' |:'[eg(c, W(lx + 1, lz))] : ''); b += ' -:'[eg(c, W(lx, lz + 1))] + ' '; }
        console.log('    ' + a); if (lz < 1 && b.trim()) console.log('    ' + b);
      }
    }
  }
  process.exit(0);
}
if (!argv.includes('--life') && !opt('--who')) {
  for (const r of halls) console.log(`${r.type} ${r.id} · bourg ${r.town} · ${r.w}x${r.dp} · porte ${r.in} · seuil ${r.out}\n${(H.drawing(r) || ['(sans plan dessiné)']).map((l) => '    ' + l).join('\n')}`);
  process.exit(0);
}
const S = await imp('state'), SC = await imp('sim_core'), HL = await imp('hall_life'), s = S.createWorldState(seed); (await imp('collide')).installCollide(s, G.getCell); SC.populateWorld(s, { name: 'Veilleur' }); SC.installSim(s); s.weather = 0;
const by = (r) => { const [dx, dy] = r.d; return [r.out[0] + dx * 4 + dy * 3, r.out[1] + dy * 4 - dx * 3]; }, hold = (c) => S.setNpc(s, s.playerIdx, { gridX: c[0], gridY: c[1], hp: 100, hunger: 0, thirst: 0 });
if (opt('--who')) {
  const [rid, who] = opt('--who').split(':').map(Number), rm = I.ROOMS.find((r) => r.id === rid), c = by(rm); s.minute = Math.round(+opt('--at', 12) * 60); let last = '';
  for (let k = 0; k < 450; k++) { hold(c); SC.simTick(s); const n = S.getNpc(s, who, {}), r = s.rt[who] || {}, g = s.mind && s.mind[who], l = `${n.gridX},${n.gridY} ${r.act} dans ${r.in | 0} service ${r.sv || '-'} vers ${r.rw ? r.rw.to : [r.tx, r.ty]}${g ? ' but ' + g.k : ''}`; if (l !== last) console.log(k, last = l); }
  process.exit(0);
}
for (const rm of halls) {
  const out = [], c = by(rm);
  for (const h of /temple|chapel/.test(rm.type) ? [10, 15] : rm.type === 'castle' ? [10.3, 19] : [12, 20.5]) {
    s.minute = Math.round((h - 0.1) * 60); s.weather = 0; for (let k = 0; k < 450; k++) { hold(c); SC.simTick(s); }
    let ex = 0, ok = 0; const L = {}, miss = [];
    for (let i = 0; i < s.npcCount; i++) { const v = HL.serveAt(s, i); if (!v || v.rm !== rm) continue; ex++; const r = s.rt[i] || {}; if (r.in === 2 && r.rw && !r.rw.go) { ok++; L[v.k] = (L[v.k] | 0) + 1; } else { const n = S.getNpc(s, i, {}); miss.push(`${v.k} ${i}@${n.gridX},${n.gridY} ${r.act}${s.mind[i] ? ' ' + s.mind[i].k : ''}`); } }
    out.push(`${(s.minute / 60).toFixed(1)} h ${ok}/${ex} ${Object.entries(L).map(([k, n]) => k + ' ' + n).join(', ')}${miss.length ? ' ; manque ' + miss.join(' · ') : ''}`);
  }
  console.log(`${rm.type} ${rm.id} ${rm.w}x${rm.dp} : ${out.join('  |  ')}`);
}
