#!/usr/bin/env node
// tools/map.mjs — Voir le monde sans navigateur (cœur pur sous Node, même genCell que le jeu).
//   node tools/map.mjs find [texte] [--seed 7]       variantes de zone tirées par la graine, île PvP, fleuve (source, un point par bief, embouchure, ponts), Route Royale,
//                                                    fort, bourg de Z4, Grand Pont, parvis, débouchés, citadelle, puis bourgs et lieux (id, clé, nom,
//                                                    zone, case, rayon) de CETTE graine : où téléporter une capture
//   --gen 1 : le terrain des parties d'avant (land.js), 2 par défaut, celui des parties neuves
//   node tools/map.mjs town brumeval [--pad 6] [--seed 7]   plan ASCII d'un bourg (rues, maisons, portes des remparts, pièces, eau, arbres)
//   node tools/map.mjs png out.png [--at 40,52] [--size 400] [--px 2] [--seed 7] [--biome]   carte en couleurs (PNG sans dépendance) ;
//                                                    --biome : teinte du biome (biome.js) sous les arbres et l'eau ;
//                                                    --relief : le sol en mètres (relief.js) : vert bas, brun puis gris en haut, ombré, courbe tous les 2 m ; l'eau en bleu,
//                                                    d'autant plus claire qu'elle est haute (une rivière doit s'assombrir vers l'aval) ;
//                                                    --zone : teinte de la zone (5 de l'île PvE, 5 anneaux de l'île PvP), frontières marquées ;
//                                                    --sub : teinte des 20 sous-zones (Farm or, Troc bleu, Loot violet, Mobs rouge ; clair en Z1, sombre en Z5) et des
//                                                    10 de l'île PvP, leurs pôles nommés sur l'image, puis la liste : lieu, case, part de la zone, foyers ;
//                                                    --world : le monde entier, les deux îles dans le cadre (1 point = 2 cases ; --step N)
// Légende ASCII : ~ eau  = route  + dalles  # bloqué (mur, maison, meuble)  G porte de rempart  r pièce visitable  T arbre
//                 " broussaille  . herbe  , terre  f champ  ^ roche  o filon  * neige  @ centre du bourg
import fs from 'fs';
import zlib from 'zlib';
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const seed = +opt('--seed', 7) >>> 0; globalThis.ENCHANTIA_SEED = seed; globalThis.ENCHANTIA_GEN = +opt('--gen', process.env.ENCHANTIA_GEN || 2); // la graine fixe les bourgs : posée avant de charger le jeu
const [grid, town, sites, rooms, bio, canon, isles, fl, bridges, strait, outer] = await Promise.all(['grid', 'settlement', 'settle_sites', 'interiors', 'biome', 'zone_canon', 'isles', 'fleuve', 'bridge_plan', 'strait', 'settle_strait'].map(imp));
const c = grid.createChunkCache(seed, 64), cmd = argv[0];
const places = [...town.SETTLEMENTS.map((t) => ({ ...t, what: 'bourg' })), ...sites.SITES.map((t) => ({ ...t, what: 'lieu' }))];
const V = canon.variantOf, isle = isles.pvpOf(seed), river = fl.fleuveOf(seed), overs = () => bridges.bridgesOf().filter((b) => { const x = Math.round((b.x0 + b.x1) / 2), y = Math.round((b.y0 + b.y1) / 2), f = fl.fleuveAt(seed, x, y); return !b.quay && f.d < f.w; }).map((b) => Math.round((b.x0 + b.x1) / 2) + ',' + Math.round((b.y0 + b.y1) / 2)).join(' · ') || 'aucun', combo = `graine ${seed} : variantes ${V.combo(seed).join('')} (${V.index(seed)} sur 0 à 242) : ${V.combo(seed).map((v, i) => 'Z' + (i + 1) + ' ' + V.of(seed, i + 1).name).join(' · ')}`;
const cell = (x, y) => { const v = grid.getCell(c, x, y); return { v, surf: v & 15, cover: (v >> 10) & 3, flags: (v >> 20) & 15 }; };

if (cmd === 'find') {
  const q = (argv[1] && !argv[1].startsWith('--') ? argv[1] : '').toLowerCase();
  console.log(combo + `\nîle PvP   centre ${isle.cx},${isle.cy}  rayon ${isle.r}  anneaux de ${isle.ring.toFixed(0)} cases (Z5 au centre, Z1 au rivage)\nfleuve    source ${river.src.x},${river.src.y}  embouchure ${river.mouth.x},${river.mouth.y}  ${Math.round(river.len)} cases ; biefs : ${fl.fleuveAt.zone.map((z, k) => { const q = river.pts[Math.min(river.pts.length - 1, Math.round((river.kt[k] + river.kt[k + 1]) / 2 * (river.pts.length - 1)))]; return 'Z' + z + ' ' + Math.round(q[0]) + ',' + Math.round(q[1]); }).join(' · ')} ; ponts ${overs()}`);
  if (!q) { const v = strait.straitOf(seed), S = town.SETTLEMENTS, by = (k) => S.find((p) => p.key === k), royal = town.ROADS.filter((r) => r.royal), F = by('basalte'), Z = by('etancons'), at = (p) => p.x + ',' + p.y; // la route du détroit (strait.js)
    const stops = ['brumeval']; for (const r of royal) stops.push(stops.includes(r.a) ? r.b : r.a);
    console.log(`royale    ${stops.map((k) => by(k).name + ' Z' + by(k).zone + ' ' + at(by(k))).join(' > ')} > Grand Pont\nfort      ${F.name} ${at(F)}, porte du pont ${v.x},${F.y + v.sy * F.plan.W} ; bourg de Z4 ${Z.name} ${at(Z)}\npont      Grand Pont, colonne x ${v.x} : du fort ${v.x},${v.a}, rive ${v.x},${v.y0}, milieu ${v.x},${Math.round((v.y0 + v.y1) / 2)}, île PvP ${v.x},${v.y1} (${v.len} cases d'eau, 5 de large) ; parvis ${at(v.plaza)}\ndébouchés ${v.mouths.map((m) => at(m) + ' (cap ' + Math.round(m.a * 180 / Math.PI) + '°)').join('  ')}\ncitadelle ${at(v.cit)}, entrées ${outer.OUTER.gates.map((g) => g.join()).join('  ')}`); }
  for (const p of places) if (!q || (p.key + ' ' + p.name).toLowerCase().includes(q)) console.log(`${p.what.padEnd(5)} ${String(p.id).padStart(3)}  ${p.key.padEnd(12)} ${(p.name || '').padEnd(26)} Z${p.what === 'bourg' ? p.zone : bio.zoneAt(seed, p.x, p.y)}  case ${p.x},${p.y}  rayon ${p.r}${p.kind ? '  ' + p.kind : ''}`);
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
  const WORLD = argv.includes('--world'), ZONE = argv.includes('--zone'), SUBZ = argv.includes('--sub'), file = argv[1] || 'carte.png', st = Math.max(1, +opt('--step', WORLD ? 2 : 1)), px = +opt('--px', WORLD ? 1 : 2);
  const box = WORLD ? [Math.min(-530, isle.cx - 390), Math.min(-530, isle.cy - 390), Math.max(530, isle.cx + 390), Math.max(530, isle.cy + 390)] : null; // les deux îles et leurs eaux
  const [cx, cy] = box ? [(box[0] + box[2]) >> 1, (box[1] + box[3]) >> 1] : opt('--at', '0,0').split(',').map(Number), N = box ? Math.ceil((box[2] - box[0]) / st) : +opt('--size', 400), H = box ? Math.ceil((box[3] - box[1]) / st) : N, W = N * px;
  const x0 = cx - (N >> 1) * st, y0 = cy - (H >> 1) * st, L = W * 3 + 1, BIO = argv.includes('--biome'), REL = argv.includes('--relief') ? await imp('relief') : null, RQ = {};
  const BC = [[150, 176, 92], [70, 104, 70], [52, 86, 50], [96, 116, 88], [150, 136, 110], [170, 140, 96], [170, 186, 120], [80, 74, 60], [230, 232, 236], [196, 180, 140]]; // prairie … grève
  const ZC = [[[214, 226, 128], [120, 190, 92], [70, 164, 150], [178, 128, 84], [204, 84, 70]], [[182, 206, 226], [150, 160, 220], [128, 118, 200], [170, 92, 178], [236, 120, 190]]]; // Z1 … Z5 : île PvE (vert, puis brun et rouge), île PvP (bleus, puis violet et rose)
  const WCOL = [[24, 46, 82], [92, 150, 200], [150, 214, 240]]; // bits 17-19 d'une case d'eau (grid.js)
  const COL = [[96, 130, 70], [120, 100, 72], [196, 176, 130], [130, 130, 128], [52, 92, 140], [128, 96, 60], [90, 80, 96], [235, 238, 242], [70, 60, 50], [170, 168, 160]];
  const KC = [null, [236, 196, 74], [82, 142, 226], [176, 104, 214], [222, 84, 66]], ZG = SUBZ ? await imp('zone_graph') : null; // Farm, Troc, Loot, Mobs
  const raw = Buffer.alloc(L * H * px), SB = {}, up = new Uint16Array(N), area = new Map(); let left = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < N; i++) {
    const x = x0 + i * st, y = y0 + j * st, k = cell(x, y), tree = k.cover === 2 && k.flags & 1; let col = COL[k.surf] || [255, 0, 255];
    if (k.surf === 4 && ((k.v >>> 17) & 7) === 2) col = [84, 158, 214]; // le Fleuve commun, plus clair que les autres eaux
    if (REL) {
      const h = REL.reliefCell(c, x, y, RQ).walk, w = RQ.water, dx = REL.reliefCell(c, x + 1, y, RQ).walk - h, dy = REL.reliefCell(c, x, y + 1, RQ).walk - h, lit = Math.max(0.45, Math.min(1.5, 1 - (dx + dy) * 0.55)), iso = Math.floor(h / 2) !== Math.floor((h + dx) / 2) || Math.floor(h / 2) !== Math.floor((h + dy) / 2);
      if (w === w) { const q = Math.min(1, w / 8); col = [30 + 130 * q, 80 + 150 * q, 150 + 100 * q]; } else if (k.flags & 4) col = [236, 214, 170].map((v) => v * Math.min(1.08, lit));
      else { const q = Math.max(0, Math.min(1, h / 16)), T = [[84, 128, 70], [150, 150, 84], [150, 116, 78], [150, 146, 142], [240, 240, 244]], a = Math.min(3, Math.floor(q * 4)), f = q * 4 - a; col = T[a].map((v, i2) => (v + (T[a + 1][i2] - v) * f) * lit * (iso ? 0.72 : 1) * (tree ? 0.86 : 1)); }
    } else if (SUBZ) {
      const b = bio.sampleBiome(seed, x, y, SB), m = b.sea ? 0 : ZG.subZoneAt.both(seed, x, y), l = i ? left : m, u = j ? up[i] : m, other = m && ((l && l !== m) || (u && u !== m)); up[i] = left = m;
      if (m && k.surf !== 4) area.set(m, (area.get(m) || 0) + 1);
      if (k.surf === 4) col = WCOL[(k.v >>> 17) & 7] || WCOL[0]; else if (k.flags & 4) col = [250, 240, 214]; else if (k.flags & 1 && !tree) col = [40, 36, 34];
      else col = KC[(m >> 8) & 7].map((v) => (v + 40 * (3 - (m & 255)) / 2) * (0.6 + b.e * 0.5) * (1.12 - (m & 255) * 0.1) * (tree ? 0.86 : 1));
      if (other && !(k.flags & 4)) col = (l && (l & 255) !== (m & 255)) || (u && (u & 255) !== (m & 255)) ? [22, 18, 24] : [84, 76, 82]; // frontière de zone, de sous-zone
    } else if (ZONE) {
      const b = bio.sampleBiome(seed, x, y, SB), z = b.sea ? 0 : b.pv * 8 + b.z, edge = z && ((i && left && left !== z) || (j && up[i] && up[i] !== z)); up[i] = left = z;
      if (z && k.surf !== 4) area.set(z, (area.get(z) || 0) + 1);
      if (k.surf === 4) col = WCOL[(k.v >>> 17) & 7] || WCOL[0]; // eau profonde (mer, lac), eau vive, Fleuve commun
      else if (k.flags & 4) col = [250, 240, 214]; else if (k.flags & 1 && !tree) col = [40, 36, 34];
      else col = ZC[b.pv][b.z - 1].map((v) => v * (0.62 + b.e * 0.55) * (tree ? 0.82 : 1));
      if (edge && !(k.flags & 4)) col = [32, 28, 34];
    } else if (BIO && k.surf !== 4 && !(k.flags & 4)) { const b = bio.sampleBiome(seed, x, y, SB); col = BC[b.b].map((v) => v * (0.82 + b.e * 0.35)); if (tree) col = col.map((v) => v * 0.55); }
    else if (tree) col = [38, 70, 40]; else if (k.flags & 1) col = [40, 36, 34]; else if (k.cover === 1) col = col.map((v) => v * 0.85);
    for (let b = 0; b < px; b++) for (let a = 0; a < px; a++) { const o = (j * px + b) * L + 1 + (i * px + a) * 3; for (let q = 0; q < 3; q++) raw[o + q] = Math.max(0, Math.min(255, col[q])); }
  }
  const arm = Math.max(3, 2 * px), mark = (x, y, c3) => { const i = Math.round((x - x0) / st), j = Math.round((y - y0) / st); if (i < 1 || j < 1 || i >= N - 1 || j >= H - 1) return; for (let d = -arm; d <= arm; d++) for (const [a, b] of [[i * px + d, j * px], [i * px, j * px + d]]) if (a >= 0 && b >= 0 && a < W && b < H * px) raw.set(c3, b * L + 1 + a * 3); };
  if (!SUBZ) for (const p of places) mark(p.x, p.y, p.what === 'bourg' ? [255, 60, 40] : [255, 220, 0]);
  const G = ZG && ZG.zoneGraph(seed), poles = G ? [...G.zones.flatMap((z) => z.poles.map((p) => [z, p, 0])), ...G.rings.flatMap((z) => z.poles.map((p) => [z, p, 1]))] : [];
  for (const [, p] of poles) { mark(p.x, p.y, [255, 255, 255]); write(p.name, Math.round((p.x - x0) / st) * px + arm + 2, Math.round((p.y - y0) / st) * px + [0, -9, -2, 5, 5][p.k]); }
  if (ZONE) mark(isle.cx, isle.cy, [255, 255, 255]);
  function write(t, X, Y) { // lettres de 3 × 5 points, cernées de sombre
    const F = 'A25755B65656C34443D65556E74647F74644G34553H55755I72227J11152K55655L44447M57755N65555O25552P65644Q25563R65655S34216T72222U55557V55552W55775X55255Y55222Z71247-00700\'22000', s = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(), P = [], dot = (x, y, c3) => { if (x >= 0 && y >= 0 && x < W && y < H * px) raw.set(c3, y * L + 1 + x * 3); };
    [...s].forEach((ch, n) => { const q = F.indexOf(ch); if (q >= 0 && ch !== ' ') for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++) if ((+F[q + 1 + r] >> (2 - b)) & 1) P.push([X + n * 4 + b, Y + r]); });
    for (const [x, y] of P) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) dot(x + i, y + j, [14, 12, 18]); for (const [x, y] of P) dot(x, y, [255, 252, 240]);
  }
  fs.writeFileSync(file, png(W, H * px, raw));
  console.log(`${file} : ${N * st}x${H * st} cases autour de ${cx},${cy} (${px} px pour ${st} case${st > 1 ? 's' : ''}) ; ${SUBZ ? 'croix blanches = pôles des sous-zones' : 'croix rouges = bourgs, jaunes = lieux'}${ZONE ? ', blanche = centre de l\'île PvP' : ''}`);
  if (ZONE) { console.log(combo); for (const z of [...area.keys()].sort((a, b) => a - b)) console.log(`  ${canon.zoneLabel(z & 7, z >> 3).padEnd(30)} rgb(${ZC[z >> 3][(z & 7) - 1].join(',')})  ${(area.get(z) * st * st * 4 / 1e6).toFixed(2)} km² au sec dans le cadre`); }
  if (SUBZ) { console.log(combo); for (const [z, p, pv] of poles) console.log(`  ${pv ? 'PvP ' : ''}Z${z.z} ${canon.SUB_NAME[p.k]}`.padEnd(15) + `${p.name.padEnd(34)} case ${(p.x + ',' + p.y).padEnd(10)} ${String(p.share).padStart(5)} %  ${((area.get(z.z | (p.k | (pv ? 128 : 0)) << 8) || 0) * st * st * 4 / 1e6).toFixed(2)} km² au sec dans le cadre  (${p.place.what})`); for (const z of G.zones) console.log(`  foyers Z${z.z} : ${z.lairs.map((l) => l.name + ' ' + l.x + ',' + l.y).join(' · ')}`); }
} else { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 13).join('\n')); process.exit(1); }

function png(w, h, raw) { // RVB 8 bits, lignes déjà préfixées du filtre 0
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([l, td, cr]); };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
