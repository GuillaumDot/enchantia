#!/usr/bin/env node
// tools/oldsave.mjs — Reprendre dans la version de travail une partie faite par une autre version (avant une fusion) : monde complet
// sous Node, voyageur nourri qui change de bourg (comme scripts/soak.mjs). Sort en erreur si la partie est illisible, si un combat ne
// finit pas, si un être ou s.w porte une valeur invalide (NaN). Une partie d'une autre VERSION de sauvegarde doit être écartée : il le dit et sort bien.
//   git worktree add /tmp/ancien origin/main
//   node tools/oldsave.mjs make --tree /tmp/ancien --seed 7 --days 7 /tmp/v7.sav     (la partie, jouée par l'ancienne version)
//   node tools/oldsave.mjs play --seed 7 --days 8 /tmp/v7.sav                        (reprise par l'arbre courant)
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A.splice(i, 2)[1]; };
const tree = path.resolve(opt('tree', path.join(import.meta.dirname, '..'))), seed = +opt('seed', 7), days = +opt('days', 7), [op, file] = A;
if (!/^(make|play)$/.test(op || '') || !file) { console.log('usage : oldsave.mjs make|play [--tree arbre] [--seed 7] [--days 7] partie.sav'); process.exit(2); }
globalThis.ENCHANTIA_SEED = seed; // avant les modules : bourgs, routes et lieux en dépendent
const { bootSeed } = await import('../www/src/boot.js'); globalThis.ENCHANTIA_GEN = op === 'play' ? bootSeed.of(new Uint8Array(fs.readFileSync(file)))?.gen || 1 : undefined; // le terrain de la partie (land.js), lu comme au démarrage du jeu
const imp = (m) => import(pathToFileURL(path.join(tree, 'www/src', m + '.js')).href), stop = (t) => { console.log('✗ ' + t); process.exit(1); };
const [core, state, grid, collide, save, town, combat] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'save', 'settlement', 'combat'].map(imp));
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0), ALIVE = 1;

let s;
if (op === 'make') { s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s); } else {
  const raw = new Uint8Array(fs.readFileSync(file)); s = await save.loadLocalTlv(raw);
  if (!s) { // autre VERSION de sauvegarde (save.js) : le monde a été refait, la partie doit être écartée proprement, pas reprise
    const was = new DataView(raw.buffer, raw.byteOffset).getUint16(4, true), now = +/\bVERSION = (\d+)/.exec(fs.readFileSync(path.join(tree, 'www/src/save.js'), 'utf8'))[1];
    if (was === now) stop('partie illisible'); console.log(`✓ partie de version ${was} écartée : cet arbre lit la version ${now} (parties à refaire)`); process.exit(0);
  }
  s = s.state || s;
  collide.installCollide(s, grid.getCell); core.installSim(s); console.log(`relue : terrain ${globalThis.ENCHANTIA_GEN}, jour ${s.day}, ${s.npcCount} êtres, ${s.grid.edits.size} retouches du sol`);
}

function outside(t) { // une case libre autour du bourg t
  for (let r = t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) { const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, s.playerIdx)) return [x, y]; }
  return null;
}
const d0 = s.day; let last = -1;
while (s.day < d0 + days) {
  for (let g = 0; s.combat; g++) { if (g > 5000) stop('un combat ne finit pas, jour ' + s.day); combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  core.simTick(s); const h = (s.minute / 60) | 0; if (h === last) continue; last = h; state.drainSimEvents(s);
  const p = s.playerIdx, n = state.getNpc(s, p, {}); if (!(n.bitFlags & ALIVE)) continue;
  state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp }); if (h % 2) continue;
  const c = outside(TOWNS[(s.day * 12 + (h >> 1)) % TOWNS.length]); if (c) state.setNpc(s, p, { gridX: c[0], gridY: c[1] });
}

function nans(o, at = 's.w', deep = 0, L = []) { // les valeurs invalides rangées dans le monde
  if (!o || typeof o !== 'object' || deep > 6 || L.length > 9) return L;
  for (const k in o) { const v = o[k]; if (typeof v === 'number') { if (Number.isNaN(v)) L.push(at + '.' + k); } else if (v && !ArrayBuffer.isView(v)) nans(v, at + '.' + k, deep + 1, L); }
  return L;
}
let alive = 0, bad = 0; for (let i = 0; i < s.npcCount; i++) { const n = state.getNpc(s, i, {}); if (n.bitFlags & ALIVE) alive++; if (!Number.isFinite(n.gridX + n.gridY + n.hp)) bad++; }
const out = await save.saveLocalTlv(s), L = nans(s.w); if (op === 'make') fs.writeFileSync(file, out.bytes);
console.log(`${op === 'make' ? 'faite' : 'reprise'} : graine ${seed}, jour ${s.day}, ${alive} vivants, sauvegarde ${(out.size / 1024).toFixed(1)} Ko`);
if (bad || L.length) stop(`${bad} êtres invalides ; ${L.join(' ')}`);
console.log('✓ rien d\'invalide'); process.exit(0);
