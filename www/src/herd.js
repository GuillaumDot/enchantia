// www/src/herd.js — Bétail des fermes et grande créature (pur, 0 DOM/Three/aléa : tout dérive de la graine).
// Chaque ferme d'un bourg reçoit un petit troupeau (poules, chèvres, moutons, cochons, vaches) qui broute près de sa meule :
// même routine que les cerfs (beastVar 3 : paisible, fuit) + ext.kind pour le modèle et le nom, ext.calm = jamais une menace.
// Un wyrm solitaire garde un repaire lointain (ext.boss : musique de boss, audio_fx.js).
import { MATH_CAPS, LIVESTOCK } from './data_world.js';
import { dispatchIntent, getNpc, setNpc, hash2D } from './state.js';
import { checkClearance } from './grid.js';
import { SETTLEMENTS, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { faunaOf, faunaName } from './fauna.js';
import { lgdName } from './lgd_data.js';

const FL = MATH_CAPS.FLAGS, WILD = ['wolf', 'boar', 'bear', 'stag'];
export const HERD_KINDS = Object.freeze(LIVESTOCK.slice(0, 5).map((l) => l.key)); // chicken, goat, sheep, pig, cow (horse existe déjà, bee non produite)
const SIZE = { chicken: [3, 5], goat: [2, 3], sheep: [3, 4], pig: [2, 3], cow: [2, 3], wyrm: [1, 1] };
const HP = { chicken: 8, goat: 40, sheep: 45, pig: 60, cow: 110, wyrm: 420 };
const FR = { wolf: 'Loup', boar: 'Sanglier', bear: 'Ours', stag: 'Cerf', chicken: 'Poule', goat: 'Chèvre', sheep: 'Mouton', pig: 'Cochon', cow: 'Vache', wyrm: 'Wyrm', eel: 'Serpent géant', horse: 'Cheval de trait' };
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

export const beastKind = (n, e) => (e && e.kind) || WILD[n.beastVar & 3]; // clé du modèle beast_<kind>
export const beastName = (n, e) => lgdName(n, e) || FR[beastKind(n, e)] || faunaName(beastKind(n, e)) || 'Bête';
export const isBoss = (s, i) => !!(s.ext[i] && (s.ext[i].boss || s.ext[i].lgd)); // le wyrm, une bête légendaire

function spawn(s, x, y, taken, npc) {
  for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const xx = x + dx, yy = y + dy, k = xx * 4096 + yy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || taken.has(k) || (s.blocked && s.blocked(xx, yy)) || !checkClearance(s.grid, xx, yy, 1)) continue;
    taken.add(k);
    return dispatchIntent(s, { type: 'spawn', npc: { gridX: xx, gridY: yy, zone: 1, faction: 3, bitFlags: FL.BEAST, stage: 0, copper: 0, ...npc } });
  }
  return -1;
}

function herd(s, kind, gid, x, y, taken, extra) { // un groupe : le premier mène, les autres le suivent (npc_routine : ext.lead)
  const h = hash2D(x, y, s.seed ^ 0x4e2d) >>> 0, [a, b] = SIZE[kind], size = a + (h % (b - a + 1)), den = [Math.round(x), Math.round(y)], ids = [];
  for (let m = 0; m < size; m++) {
    const i = spawn(s, den[0] + (m % 3) - 1, den[1] + ((m / 3) | 0), taken, { beastVar: kind === 'wyrm' ? 2 : 3 });
    if (i < 0) continue;
    setNpc(s, i, { hp: HP[kind], maxHp: HP[kind] });
    Object.assign(ext(s, i), { kind, den, home: den, grp: gid, lead: ids.length ? ids[0] : -1, ...extra });
    ids.push(i);
  }
  return ids;
}

function lair(s, sx, sy) { // repaire du wyrm : loin du départ et de tout lieu habité
  for (let t = 0; t < 200; t++) {
    const h = hash2D(t, 0x77, s.seed) >>> 0, x = -200 + (h % 400), y = -200 + ((h >>> 9) % 400), d = Math.hypot(x - sx, y - sy); // tout le monde habité
    if (d < 110 || townCell(x, y) || !checkClearance(s.grid, x, y, 2)) continue;
    if ([...SETTLEMENTS, ...SITES].some((T) => Math.hypot(T.x - x, T.y - y) < T.r + 30)) continue;
    return [x, y];
  }
  return null;
}

// Chaque nouveau jour (hors hiver) : une harde, un troupeau ou une meute entamée mais encore féconde (≥ 2 adultes, < 4 têtes) a une
// chance sur cinq de voir naître un petit près de sa tanière — la chasse (eco_hunt.js) ne vide pas le pays. Retourne le nombre de naissances.
populateHerds.breed = (s) => {
  if (s.season === 1) return 0;
  const G = {}, N = {}; let born = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.grp === undefined || e.boss || e.tamed || faunaOf(e)) continue; // renards, lynx, chamois, goules : fauna_fate.js
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.BEAST) || !(n.bitFlags & FL.ALIVE)) continue;
    if (e.cub != null && !e.kind && s.day - e.cub >= 8) { setNpc(s, i, { stage: 1, hp: 80, maxHp: 80 }); delete e.cub; n.stage = 1; } // le petit a grandi
    const g = G[e.grp] || (G[e.grp] = { n: 0, ad: 0, i, v: n.beastVar }); g.n++; if (n.stage | 0 || e.kind) g.ad++;
  }
  for (const k in G) {
    const g = G[k], e = s.ext[g.i];
    if (g.ad < 2 || g.n >= 4 || (hash2D(+k, s.day, s.seed ^ 0x5eed) >>> 0) % 5 || (!e.kind && s.w && s.w.cz)) continue; // naissances sauvages : wild_fate.js (selon la pâture et le gibier)
    const i = spawn(s, e.den[0], e.den[1], new Set(), { beastVar: g.v }); if (i < 0) continue;
    const hp = e.kind ? HP[e.kind] : 45; setNpc(s, i, { hp, maxHp: hp });
    Object.assign(ext(s, i), { den: e.den, home: e.den, grp: e.grp, lead: e.lead >= 0 ? e.lead : g.i, cub: s.day }, e.kind ? { kind: e.kind, calm: e.calm, farm: e.farm } : {});
    born++;
  }
  return born;
};

// Peuple les fermes et le repaire. Retourne le nombre de bêtes créées (appelé une fois, à la création du monde).
export function populateHerds(s, sx = 0, sy = 0) {
  const taken = new Set(); let n = 0, gid = 500;
  for (const t of SETTLEMENTS) { let pen = t.spots && t.spots.pasture; t.farms.forEach((f, fi) => {
    const kind = HERD_KINDS[(hash2D(t.id, fi, s.seed ^ 0x6b1) >>> 0) % HERD_KINDS.length];
    const at = pen && kind !== 'chicken' ? [pen.x, pen.y] : [f.hay[0] + Math.cos(f.a) * 2, f.hay[1] + Math.sin(f.a) * 2]; if (pen && at[0] === pen.x) pen = null; // la pâture close du bourg tient le premier troupeau ; les autres paissent près de leur meule
    n += herd(s, kind, gid++, at[0], at[1], taken, { calm: 1e12, farm: t.id }).length;
    if (f.house && kind !== 'chicken' && !(t.zone > 1)) n += herd(s, 'chicken', gid++, f.house.x + 2, f.house.y + 2, taken, { calm: 1e12, farm: t.id }).length; // basse-cour devant la ferme
  }); }
  const at = lair(s, sx, sy);
  if (at) { const ids = herd(s, 'wyrm', gid++, at[0], at[1], taken, { boss: 1 }); n += ids.length; for (const i of ids) setNpc(s, i, { level: 14 }); s.lair = at; }
  return n;
}
