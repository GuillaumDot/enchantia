// www/src/explore.js — Carte au Fusain (brouillard : 128x128 bits autour du départ, dalles au loin, fog_far.js ; 64 repères), barques, spéléo, Herbier/Bestiaire.
import { MATH_CAPS, WATERCRAFT } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { iceAt } from './climate.js';
import { getCell, setCell } from './grid.js';
import { featAt, FEAT } from './biome_feat.js';
import { FAUNA, FAUNA_KINDS } from './fauna.js';
import { zoneAt } from './biome.js';
import { onPvp } from './isles.js';
import { farFog } from './fog_far.js';
import { zoneRaw, COAST } from './land.js';
import { reliefCell } from './relief.js';
import { bridgeAt } from './bridge_plan.js';
import { hf } from './settle_grid.js';

const GN = {}, FOG = 128, FOG_CELL = 4, LAND = 66000; // 1 bit = 4x4 cases ; s.fog : 512x512 cases centrées sur 0, le reste des deux îles en dalles (s.fogx, fog_far.js) ; LAND : la terre des deux îles, en bits (2,8 + 1,4 km²)
const HERBS = ['sage', 'nightshade', 'yarrow', 'mandrake', 'moss', 'ember_root', 'saffron', 'wolfsbane'];
const BEASTS = ['wolf', 'boar', 'bear', 'stag', 'wyrm', 'rat', 'crow', 'eel'];
const LISTS = { herb: HERBS, beast: BEASTS, fauna: FAUNA_KINDS }; // fauna : un bit par fiche de fauna.js, à part (son 'rat' est le rat géant)
const GUIDE_FR = { sage: 'Sauge', nightshade: 'Belladone', yarrow: 'Achillée', mandrake: 'Mandragore', moss: 'Mousse', ember_root: 'Racine-braise', saffron: 'Safran', wolfsbane: 'Aconit',
  wolf: 'Loup', boar: 'Sanglier', bear: 'Ours', stag: 'Cerf', wyrm: 'Wyrm', rat: 'Rat', crow: 'Corbeau', eel: 'Serpent géant' };
const GUIDE_LORE = { wolf: 'chasse en meute, attaque à vue. Nourri de viande, il peut s\'attacher à toi.', boar: 'charge tête baissée. Il raffole de champignons et de baies ; la viande le détourne un temps.',
  bear: 'puissant et solitaire. Le miel et le poisson l\'adoucissent, mais il faut du métier pour le lier.', stag: 'fuit à l\'approche. Accroupis-toi pour l\'approcher ; des baies offertes l\'apprivoisent.',
  wyrm: 'digère dans son antre et descend prendre le bétail. Il crache, puis reprend son souffle : c\'est l\'instant de frapper.', rat: 'grouille la nuit près des greniers. Les renards s\'en nourrissent.',
  crow: 'suit les labours et les champs de bataille. Là où il tourne, il y a de quoi manger.', eel: 'dort au fond des lacs et des étangs. Ne te baigne pas là où l\'eau bouge sans vent.' };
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
    if (b < 0) { if (farFog.set(s, x + dx, y + dy) > 0) n++; continue; } // au-delà du carré du départ
    const byte = b >> 3, m = 1 << (b & 7);
    if (!(s.fog[byte] & m)) { s.fog[byte] |= m; n++; }
  }
  if (n && !(s.milestones & 16) && revealFog.ratio(s) > 0.5) { s.milestones |= 16; s.events.push({ t: 'milestone', key: 'map_complete', tick: s.tick }); }
  return n;
}
revealFog.count = (s) => { let c = 0; for (let i = 0; i < s.fog.length; i++) c += farFog.pop(s.fog[i]); return c + farFog.count(s); };
revealFog.ratio = (s) => Math.min(1, revealFog.count(s) / LAND); // part des deux îles que le héros a vue
revealFog.isRevealed = (s, x, y) => { const b = fogBit(x, y); return b >= 0 ? !!(s.fog[b >> 3] & (1 << (b & 7))) : farFog(s, x, y); };

export function addMapPin(s, x, y, icon = 0, label = '') {
  if (s.pins.length >= MATH_CAPS.MAP_PINS) return { ok: false, reason: 'full' };
  s.pins.push({ x, y, icon: icon & 15, label: String(label).slice(0, 24) });
  return { ok: true, n: s.pins.length };
}

export function sellMapCopy(s, sellerIdx, buyerIdx) {
  const price = Math.max(5, Math.round(revealFog.count(s) / (FOG * FOG) * 400)); // payée à la terre dessinée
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

// Le large : à SWELL unités de zone du rivage (~35 cases), la houle ramène toute barque, bien avant le bord de la grille (x = ±1024).
// Une rive à pic : la barque n'accoste pas une case plus haute que BANK mètres au-dessus de son eau, ni le Grand Pont (on y entre par le fort).
const SWELL = 0.35, BANK = 1.4, RA = {}, RB = {};
const offing = (s, n, x, y) => { const z = zoneRaw(s.seed, x, y); return z > COAST + SWELL && z >= zoneRaw(s.seed, n.gridX, n.gridY); }; // on peut toujours revenir
const steep = (s, n, x, y) => (s.grid.seed === hf.seed && !!bridgeAt.grand(x, y)) || reliefCell(s.grid, x, y, RB).walk - reliefCell(s.grid, n.gridX, n.gridY, RA).water > BANK;
// Sous un pont : la case d'eau où la barque ressort, en gardant son cap ; null si ce n'est pas le tablier d'un pont, ou s'il est trop long (Grand Pont, quai).
const under = (s, x, y, dx, dy) => { if (s.grid.seed !== hf.seed) return null; for (let k = 0; k < 9; k++, x += dx, y += dy) { if ((getCell(s.grid, x, y) & 15) === 4) return k ? [x, y] : null; const b = bridgeAt(x, y); if (!b || b.quay || bridgeAt.grand(x, y)) return null; } return null; };
export function navigateWater(s, idx, dx, dy) {
  const e = ext(s, idx), n = getNpc(s, idx), cb = s.combat;
  if (!e.boat) return { ok: false, reason: 'no_boat' };
  let nx = n.gridX + Math.sign(dx), ny = n.gridY + Math.sign(dy), v = getCell(s.grid, nx, ny); const out = (v & 15) !== 4 && e.afloat && under(s, nx, ny, Math.sign(dx), Math.sign(dy));
  if (out) { [nx, ny] = out; v = getCell(s.grid, nx, ny); } const water = (v & 15) === 4;
  if (water && (iceAt(s, nx, ny, v) || (!s.w && s.season === 1))) return { ok: false, reason: 'frozen' }; // la glace coupe les barques (climate.js) ; lac et mer restent libres
  if (water && onPvp(s.seed, nx, ny) && zoneAt.sea(s.seed, nx, ny)) return { ok: false, reason: 'current' }; // le courant du détroit rejette toute barque : le Grand Pont est le seul passage (strait.js)
  if (water && offing(s, n, nx, ny)) return { ok: false, reason: 'swell' };
  if (!water && steep(s, n, nx, ny)) return { ok: false, reason: 'high' };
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

navigateWater.under = under;
navigateWater.why = Object.freeze({ frozen: 'La glace tient l\'eau.', overload: 'Trop chargé : elle coulerait.', current: 'Le courant du détroit te rejette.', swell: 'La houle du large te ramène vers la côte.', high: 'Trop haut pour accoster ici.', reef: 'Pas ici : des rochers.' }); // dit au héros (river_barge.js, input_move.js)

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
  const list = LISTS[kind];
  if (!list) return { ok: false };
  const i = list.indexOf(key);
  if (i < 0) return { ok: false };
  const before = s.guide[kind] | 0;
  s.guide[kind] = before | (1 << i);
  return { ok: true, isNew: before !== s.guide[kind], known: list.filter((_, j) => s.guide[kind] & (1 << j)) };
}
updateFieldGuide.lists = LISTS;
updateFieldGuide.fr = (kind, key) => (kind === 'fauna' ? FAUNA[key].fr : GUIDE_FR[key]) || key;
updateFieldGuide.lore = (kind, key) => (kind === 'fauna' ? FAUNA[key].lore : GUIDE_LORE[key]) || '';
// La page de la bête i : [liste, clé], ou null (bétail, chien, humain).
updateFieldGuide.of = (s, i) => {
  if (!(i >= 0 && i < s.npcCount)) return null; const n = getNpc(s, i, GN), e = s.ext[i] || {}; if (!(n.bitFlags & MATH_CAPS.FLAGS.BEAST)) return null;
  const k = e.kind || (e.boss ? 'wyrm' : BEASTS[n.beastVar & 3]); return FAUNA[k] ? ['fauna', k] : BEASTS.includes(k) ? ['beast', k] : null;
};
updateFieldGuide.has = (s, kind, key) => !!((s.guide[kind] >>> LISTS[kind].indexOf(key)) & 1);
// La bête i entre au bestiaire (offrande, combat) : événement 'bestiary' la première fois.
updateFieldGuide.see = (s, i) => {
  const g = updateFieldGuide.of(s, i), r = g ? updateFieldGuide(s, g[0], g[1]) : { ok: false };
  if (r.isNew) s.events.push({ t: 'bestiary', kind: g[0], key: g[1], idx: i, tick: s.tick });
  return r;
};
// Écoute des événements du cœur (s.taps, posée par cause_tick.installCauses) : ce que le héros combat ou abat, il le connaît.
updateFieldGuide.feed = (s, ev) => {
  const p = s.playerIdx; if (p < 0) return;
  for (const e of ev) if (e.t === 'hit' || e.t === 'scuffle') { if (e.a === p) updateFieldGuide.see(s, e.d); else if (e.d === p) updateFieldGuide.see(s, e.a); } else if (e.t === 'death' && e.by === p) updateFieldGuide.see(s, e.idx);
};
inspectSecretSite.FR = Object.freeze({ rift: 'Fissure', den: 'Tanière', ruin: 'Ruine', stones: 'Cercle de pierres', chaos: 'Chaos rocheux', cave: 'Grotte', shrine: 'Autel', crypt: 'Crypte' }); // cave, shrine, crypt : repères des anciennes sauvegardes
