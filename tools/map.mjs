#!/usr/bin/env node
// tools/map.mjs — Voir le monde sans navigateur (cœur pur sous Node, même genCell que le jeu).
//   node tools/map.mjs find [texte] [--seed 7]       bourgs et lieux (id, clé, nom, case, rayon) de CETTE graine : où téléporter une capture
//   node tools/map.mjs town brumeval [--pad 6] [--seed 7]   plan ASCII d'un bourg (rues, maisons, portes des remparts, pièces, eau, arbres)
//   node tools/map.mjs png out.png [--at 40,52] [--size 400] [--px 2] [--seed 7] [--biome]   carte en couleurs (PNG sans dépendance) ;
//                                                    --biome : teinte du biome (biome.js) sous les arbres et l'eau
// Légende ASCII : ~ eau  = route  + dalles  # bloqué (mur, maison, meuble)  G porte de rempart  r pièce visitable  T arbre
//                 " broussaille  . herbe  , terre  f champ  ^ roche  o filon  * neige  @ centre du bourg
import fs from 'fs';
import zlib from 'zlib';
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const seed = +opt('--seed', 7) >>> 0; globalThis.ENCHANTIA_SEED = seed; // la graine fixe les bourgs : posée avant de charger le jeu
const [grid, town, sites, rooms, bio] = await Promise.all(['grid', 'settlement', 'settle_sites', 'interiors', 'biome'].map(imp));
const c = grid.createChunkCache(seed, 64), cmd = argv[0];
const places = [...town.SETTLEMENTS.map((t) => ({ ...t, what: 'bourg' })), ...sites.SITES.map((t) => ({ ...t, what: 'lieu' }))];
const cell = (x, y) => { const v = grid.getCell(c, x, y); return { surf: v & 15, cover: (v >> 10) & 3, flags: (v >> 20) & 15 }; };

if (cmd === 'find') {
  const q = (argv[1] && !argv[1].startsWith('--') ? argv[1] : '').toLowerCase();
  for (const p of places) if (!q || (p.key + ' ' + p.name).toLowerCase().includes(q)) console.log(`${p.what.padEnd(5)} ${String(p.id).padStart(3)}  ${p.key.padEnd(12)} ${(p.name || '').padEnd(26)} case ${p.x},${p.y}  rayon ${p.r}${p.kind ? '  ' + p.kind : ''}`);
} else if (cmd === 'town') {
  const q = (argv[1] || '0').toLowerCase(), t = places.find((p) => String(p.id) === q || p.key === q || (p.name || '').toLowerCase() === q) || places.find((p) => (p.key + ' ' + p.name).toLowerCase().includes(q));
  if (!t) { console.error('lieu inconnu : ' + q + ' (voir : node tools/map.mjs find)'); process.exit(1); }
  const R = t.r + +opt('--pad', 6), out = [`${t.name} (${t.key}, ${t.what} ${t.id}) centre ${t.x},${t.y} rayon ${t.r} ; x de ${t.x - R} à ${t.x + R}, y de ${t.y - R} (haut) à ${t.y + R}`];
  let gates = 0, nRooms = new Set();
  for (let y = t.y - R; y <= t.y + R; y++) {
    let l = '';
    for (let x = t.x - R; x <= t.x + R; x++) {
      const k = cell(x, y), rm = rooms.roomAt(x, y);
      if (rm) nRooms.add(rm.id);
      l += x === t.x && y === t.y ? '@' : rooms.gateAt(x, y) ? (gates++, 'G') : k.surf === 4 && !(k.flags & 4) ? '~' : k.flags & 4 ? (k.surf === 9 ? '+' : '=') : rm && !(k.flags & 1) ? 'r' : k.flags & 1 ? (k.cover === 2 ? 'T' : '#') : k.cover === 1 ? '"' : '.,=^~fo*r+'[k.surf] || '?';
    }
    out.push(l);
  }
  out.push(`${gates} cases de porte de rempart, ${nRooms.size} pièces visitables dans le cadre`);
  console.log(out.join('\n'));
} else if (cmd === 'png') {
  const file = argv[1] || 'carte.png', [cx, cy] = (opt('--at', '0,0')).split(',').map(Number), N = +opt('--size', 400), px = +opt('--px', 2), W = N * px;
  const SB = {}, BIO = argv.includes('--biome') && [[150, 176, 92], [70, 104, 70], [52, 86, 50], [96, 116, 88], [150, 136, 110], [170, 140, 96], [170, 186, 120], [80, 74, 60], [230, 232, 236], [196, 180, 140]]; // prairie … grève
  const COL = [[96, 130, 70], [120, 100, 72], [196, 176, 130], [130, 130, 128], [52, 92, 140], [128, 96, 60], [90, 80, 96], [235, 238, 242], [70, 60, 50], [170, 168, 160]];
  const raw = Buffer.alloc((W * 3 + 1) * W);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = cx - (N >> 1) + i, y = cy - (N >> 1) + j, k = cell(x, y);
    let col = COL[k.surf] || [255, 0, 255];
    if (BIO && k.surf !== 4 && !(k.flags & 4)) { const b = bio.sampleBiome(seed, x, y, SB); col = BIO[b.b].map((v) => v * (0.82 + b.e * 0.35)); if (k.cover === 2 && k.flags & 1) col = col.map((v) => v * 0.55); }
    else if (k.cover === 2 && k.flags & 1) col = [38, 70, 40]; else if (k.flags & 1) col = [40, 36, 34]; else if (k.cover === 1) col = col.map((v) => v * 0.85);
    for (let b = 0; b < px; b++) for (let a = 0; a < px; a++) { const o = (j * px + b) * (W * 3 + 1) + 1 + (i * px + a) * 3; raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2]; }
  }
  for (const p of places) { const i = p.x - cx + (N >> 1), j = p.y - cy + (N >> 1); if (i < 1 || j < 1 || i >= N - 1 || j >= N - 1) continue; for (let d = -2 * px; d <= 2 * px; d++) for (const [a, b] of [[i * px + d, j * px], [i * px, j * px + d]]) { const o = b * (W * 3 + 1) + 1 + a * 3; if (o > 0 && o < raw.length - 3) raw.set(p.what === 'bourg' ? [255, 60, 40] : [255, 220, 0], o); } }
  fs.writeFileSync(file, png(W, W, raw));
  console.log(`${file} : ${N}x${N} cases autour de ${cx},${cy} (${px} px par case) ; croix rouges = bourgs, jaunes = lieux`);
} else { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 7).join('\n')); process.exit(1); }

function png(w, h, raw) { // RVB 8 bits, lignes déjà préfixées du filtre 0
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([l, td, cr]); };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
