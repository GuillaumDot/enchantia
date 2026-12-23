#!/usr/bin/env node
// tools/savesize.mjs — Où partent les octets de la sauvegarde (limite 90 Ko, SIM.SAVE_MAX) : par bloc du fichier, par clé du JSON
// (ext, w, soc, gnd…), par sous-clé de s.w, et par champ d'ext (poids cumulé sur tous les êtres). Monde complet sous Node (sim_core),
// voyageur nourri qui change de bourg comme dans scripts/soak.mjs.
//   node tools/savesize.mjs [graine=7] [jours=10] [--every 5] [--top 12] [--real] [--dump dossier] [--out f.sav] [--in f.sav]
// --real : octets que chaque clé de s.w prend vraiment dans le fichier (compressé avec et sans elle) ; --dump : garde la sauvegarde de chaque
// relevé (jour_N.sav) ; --out : la dernière seulement ; --in : pèse une sauvegarde, même d'avant, ou un .enc exporté par le jeu, sans rejouer.
// Avant d'ajouter un champ d'ext ou une clé de s.w : mesurer ici avant/après ; un champ fréquent peut prendre un alias dans save.js
// (jamais une clé d'ext d'une seule lettre majuscule : réservées aux alias).
import { pathToFileURL } from 'url';
import fs from 'fs';
import path from 'path';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const pos = process.argv.slice(2).filter((a, i, L) => !a.startsWith('--') && !['--in', '--out', '--dump', '--every', '--top'].includes(L[i - 1])), opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; };
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 10), every = opt('--every', 5), top = opt('--top', 12), file = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; }, real = process.argv.includes('--real'), dump = file('--dump'); if (dump) fs.mkdirSync(dump, { recursive: true }); if (file('--out')) fs.mkdirSync(path.dirname(path.resolve(file('--out'))), { recursive: true });
globalThis.ENCHANTIA_SEED = seed; // la graine fixe les bourgs : posée avant de charger le jeu
const [core, state, grid, collide, save, town] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'save', 'settlement'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0);
const kb = (n) => (n / 1024).toFixed(1).padStart(6) + ' Ko';
const len = (v) => (v === undefined ? 0 : JSON.stringify(v).length);

function tend(hour) { // même voyageur que scripts/soak.mjs : nourri, et il change de bourg toutes les deux heures
  const p = s.playerIdx, n = state.getNpc(s, p); if (!(n.bitFlags & 1)) return;
  state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2 || !TOWNS.length) return;
  const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) { const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, p)) { state.setNpc(s, p, { gridX: x, gridY: y }); return; } }
}

async function report(old = null) {
  const r = old ? { bytes: old, size: old.length } : await save.saveLocalTlv(s), b = r.bytes, dv = new DataView(b.buffer, b.byteOffset, b.byteLength), blocks = [];
  if (dump && !old) fs.writeFileSync(`${dump}/jour_${s.day}.sav`, b);
  let json = null; try { json = JSON.parse(save.saveLocalTlv.text(b)); } catch (e) { /* ancien format */ }
  for (let p = 10; p < b.length - 4;) { const t = dv.getUint8(p), l = dv.getUint32(p + 1, true), u = b.subarray(p + 5, p + 5 + l); blocks.push([t, l]); if (!json && u[0] === 123) try { json = JSON.parse(new TextDecoder().decode(u)); } catch (e) { /* pas le JSON */ } p += 5 + l; }
  const S = old ? await save.loadLocalTlv(old) : s; console.log(`\njour ${S.day} : ${kb(r.size)} sur ${kb(core.SIM.SAVE_MAX)} (${S.npcCount} êtres, ${S.grid.edits.size} cases retouchées)`);
  const NAMES = { 1: 'META', 2: 'NPCS (64 o/être)', 3: 'EDITS (8 o/case)', 4: 'FORGED', 5: 'RAW (inventaires, 5 o/objet)', 6: 'DICT', 7: 'JSON', 8: 'FOG', 9: 'JSON compressé', 10: 'ÊTRES compressés (colonnes)', 21: 'ARMS', 34: 'NPCS', 36: 'FORGED', 37: 'RAW (inventaires)', 38: 'DICT', 39: 'JSON compressé', 40: 'FOG', 43: 'ÊTRES compressés (colonnes)', 44: 'EDITS compressées (colonnes)', 53: 'ARMS' }; // save.js T, + 32 : compressé
  console.log('  blocs : ' + blocks.sort((a, c) => c[1] - a[1]).filter(([, l]) => l >= 512).map(([t, l]) => `${NAMES[t] || 'bloc ' + t} ${kb(l).trim()}`).join(' · '));
  if (!json) return;
  const keys = Object.keys(json).map((k) => [k, len(json[k])]).sort((a, c) => c[1] - a[1]);
  console.log('  JSON (caractères) : ' + keys.slice(0, top).map(([k, n]) => `${k} ${kb(n).trim()}`).join(' · '));
  if (json.w) console.log('  s.w : ' + Object.keys(json.w).map((k) => [k, len(json.w[k])]).sort((a, c) => c[1] - a[1]).slice(0, top).map(([k, n]) => `${k} ${kb(n).trim()}`).join(' · '));
  if (real && json.w) {
    const pack = (await imp('pack_flate')).flatePack, z = (j) => pack(new TextEncoder().encode(JSON.stringify(j))).length, all = z(json);
    console.log('  s.w, compressé : ' + Object.keys(json.w).map((k) => { const w = { ...json.w }; delete w[k]; return [k, all - z({ ...json, w })]; }).sort((a, c) => c[1] - a[1]).slice(0, top).map(([k, n]) => `${k} ${kb(n).trim()}`).join(' · '));
  }
  const ext = {}; let beings = 0;
  for (const e of json.ext || []) if (e && typeof e === 'object') { beings++; for (const k in e) ext[k] = (ext[k] || 0) + k.length + 3 + len(e[k]); }
  console.log(`  ext (${beings} êtres, champ : poids cumulé) : ` + Object.entries(ext).sort((a, c) => c[1] - a[1]).slice(0, top).map(([k, n]) => `${k} ${kb(n).trim()}`).join(' · '));
}

if (file('--in')) {
  let b = new Uint8Array(fs.readFileSync(file('--in')));
  if (!(await save.loadLocalTlv(b))) { const x = await save.importSaveFile(b); if (!x) { console.error('sauvegarde refusée : abîmée, ou d\'une autre version'); process.exit(1); } b = (await save.saveLocalTlv(x)).bytes; } // .enc : brouillé par le jeu, réécrit ici
  await report(b); process.exit(0);
}
const d0 = s.day; await report();
while (s.day < d0 + days) {
  const clk = core.simTick(s); state.drainSimEvents(s);
  if (s.combat) { let g = 0; const combat = await imp('combat'); while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  if (clk && s.minute % 60 === 0) tend(s.minute / 60);
  if (clk === 2 && (s.day - d0) % every === 0) await report();
}
if (file('--out')) fs.writeFileSync(file('--out'), (await save.saveLocalTlv(s)).bytes);
