// www/src/explore.js — Carte au Fusain (brouillard 128x128 bits + 64 pins), barques, spéléo, Herbier/Bestiaire.
import { MATH_CAPS, WATERCRAFT } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { iceAt } from './climate.js';
import { getCell, setCell } from './grid.js';
import { featAt, FEAT } from './biome_feat.js';

const FOG = 128, FOG_CELL = 4; // 1 bit = 4x4 cases ; carte 512x512 cases centrée sur 0
const HERBS = ['sage', 'nightshade', 'yarrow', 'mandrake', 'moss', 'ember_root', 'saffron', 'wolfsbane'];
const BEASTS = ['wolf', 'boar', 'bear', 'stag', 'wyrm', 'rat', 'crow', 'eel'];
const PLACE = { [FEAT.RUIN]: 'ruin', [FEAT.DEN]: 'den', [FEAT.STONES]: 'stones', [FEAT.CHAOS]: 'chaos' }; // curiosité (biome_feat.js) où l'on fouille ; ailleurs : une fissure de la roche
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

function fogBit(x, y) {
  const fx = Math.floor(x / FOG_CELL) + FOG / 2, fy = Math.floor(y / FOG_CELL) + FOG / 2; // floor : blocs alignés aussi côté négatif
  if (fx < 0 || fy < 0 || fx >= FOG || fy >= FOG) return -1;
  return fy * FOG + fx;
}

export function revealFog(s, x, y, r = 6) {
  let n = 0;
  for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) {
    if (dx * dx + dy * dy > r * r) continue;
    const b = fogBit(x + dx, y + dy);
    if (b < 0) continue;
    const byte = b >> 3, m = 1 << (b & 7);
    if (!(s.fog[byte] & m)) { s.fog[byte] |= m; n++; }
  }
  if (n && !(s.milestones & 16) && revealFog.ratio(s) > 0.5) { s.milestones |= 16; s.events.push({ t: 'milestone', key: 'map_complete', tick: s.tick }); }
  return n;
}
revealFog.ratio = (s) => { let c = 0; for (let i = 0; i < s.fog.length; i++) { let v = s.fog[i]; while (v) { c += v & 1; v >>= 1; } } return c / (FOG * FOG); };
revealFog.isRevealed = (s, x, y) => { const b = fogBit(x, y); return b >= 0 && !!(s.fog[b >> 3] & (1 << (b & 7))); };

export function addMapPin(s, x, y, icon = 0, label = '') {
  if (s.pins.length >= MATH_CAPS.MAP_PINS) return { ok: false, reason: 'full' };
  s.pins.push({ x, y, icon: icon & 15, label: String(label).slice(0, 24) });
  return { ok: true, n: s.pins.length };
}

export function sellMapCopy(s, sellerIdx, buyerIdx) {
  const ratio = revealFog.ratio(s), price = Math.max(5, Math.round(ratio * 400));
  const b = getNpc(s, buyerIdx), a = getNpc(s, sellerIdx), e = ext(s, sellerIdx);
  if ((e.inv.paper | 0) < 1 || (e.inv.charcoal | 0) < 1) return { ok: false, reason: 'materials' };
  if (b.copper < price) return { ok: false, reason: 'buyer_poor' };
  e.inv.paper--; e.inv.charcoal--;
  setNpc(s, buyerIdx, { copper: b.copper - price });
  setNpc(s, sellerIdx, { copper: a.copper + price, esteem: a.esteem + 1 });
  return { ok: true, price };
}

export function craftWatercraft(s, idx, kind = 'barque') {
  const w = WATERCRAFT.find((q) => q.key === kind), e = ext(s, idx);
  if (!w) return { ok: false, reason: 'kind' };
  const need = { plank: 4 + w.cap * 3, rope: w.cap };
  for (const k in need) if ((e.inv[k] | 0) < need[k]) return { ok: false, reason: 'materials', need };
  for (const k in need) e.inv[k] -= need[k];
  e.boat = { kind, cap: w.cap, carry: w.carry, hp: 40 + w.cap * 20 };
  return { ok: true, boat: e.boat };
}

export function navigateWater(s, idx, dx, dy) {
  const e = ext(s, idx), n = getNpc(s, idx), cb = s.combat;
  if (!e.boat) return { ok: false, reason: 'no_boat' };
  const nx = n.gridX + Math.sign(dx), ny = n.gridY + Math.sign(dy), v = getCell(s.grid, nx, ny), water = (v & 15) === 4;
  if (water && (iceAt(s, nx, ny, v) || (!s.w && s.season === 1))) return { ok: false, reason: 'frozen' }; // la glace coupe les barques (climate.js) ; lac et mer restent libres
  if (n.carryGrams > e.boat.carry) return { ok: false, reason: 'overload' };
  if (cb) { const sl = cb.slots.indexOf(idx); if (sl >= 0) { if (cb.ap[sl] < 3) return { ok: false, reason: 'ap' }; cb.ap[sl] -= 3; } }
  if (!water) { // échouage sûr : seulement sur rivage praticable
    if ((v >> 20) & 1 || (v & 15) === 3) return { ok: false, reason: 'reef' };
    setNpc(s, idx, { gridX: nx, gridY: ny });
    e.afloat = false;
    return { ok: true, beached: true };
  }
  setNpc(s, idx, { gridX: nx, gridY: ny });
  e.afloat = true;
  revealFog(s, nx, ny, 8);
  return { ok: true };
}

export function inspectSecretSite(s, idx, x, y) {
  const h = hash2D(x, y, s.seed ^ 0x5ec2e7), v = getCell(s.grid, x, y), e = ext(s, idx);
  const key = `${x},${y}`;
  e.sites = e.sites || [];
  if (e.sites.includes(key)) return { ok: false, reason: 'known' };
  if ((v & 15) !== 3 && (v & 15) !== 6) return { ok: false, reason: 'nothing' };
  if ((e.inv.torch | 0) < 1 && s.minute > 20 * 60) return { ok: false, reason: 'dark' };
  e.sites.push(key);
  if (e.sites.length > 64) e.sites.shift();
  const f = featAt(s.grid.seed, x, y), kind = (f && PLACE[f.k]) || 'rift'; // le lieu qui est là : avant, une « grotte » tirée au sort dont gfx_build posait l'entrée sur la roche
  const loot = h % 5 === 0 ? 'relic' : h % 3 === 0 ? 'ore_silver' : 'bones';
  e.inv[loot] = (e.inv[loot] | 0) + 1;
  if (h % 11 === 0) setCell(s.grid, x, y, ((v & ~0xff000070) | (7 << 4) | (30 << 24)) >>> 0); // grisou en caverne
  addMapPin(s, x, y, 3, kind);
  return { ok: true, kind, loot };
}

export function updateFieldGuide(s, kind, key) {
  const list = kind === 'herb' ? HERBS : kind === 'beast' ? BEASTS : null;
  if (!list) return { ok: false };
  const i = list.indexOf(key);
  if (i < 0) return { ok: false };
  const before = s.guide[kind];
  s.guide[kind] |= 1 << i;
  return { ok: true, isNew: before !== s.guide[kind], known: list.filter((_, j) => s.guide[kind] & (1 << j)) };
}
updateFieldGuide.lists = { herb: HERBS, beast: BEASTS };
inspectSecretSite.FR = Object.freeze({ rift: 'Fissure', den: 'Tanière', ruin: 'Ruine', stones: 'Cercle de pierres', chaos: 'Chaos rocheux', cave: 'Grotte', shrine: 'Autel', crypt: 'Crypte' }); // cave, shrine, crypt : repères des anciennes sauvegardes
