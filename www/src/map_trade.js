// www/src/map_trade.js — Les cartes s'achètent, se revendent et servent (pur, 0 DOM/Three/aléa). Qui veut quoi : le roulier et l'aubergiste la
// Carte des routes, le chasseur et l'herboriste la Carte des terres sauvages, le maire, le mage et le roi la Grande carte du pays, le curieux
// n'importe laquelle. Une édition périmée n'intéresse plus guère ; qui achète la neuve jette la vieille. Le cartographe vend au détail, le
// marchand lui prend des copies en gros, l'éclaireur en emporte deux qu'il revend de bourg en bourg, et le roulier s'arrête à l'atelier.
// Une carte est un écrit du sac (wr_store : wr_map_<n>, une clé par édition) : elle se vole, se perd et brûle comme le reste.
// Pour les autres fils (étals, marché) : mapWant(s, i, clé) 0..100, mapsOf(s, i), handMap(s, vendeur, acheteur, clé, part du prix).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { tradeOf } from './livelihood.js';
import { traitsOf } from './hero_traits.js';
import { barterTrade } from './locations.js';
import { cartsOf } from './caravan.js';
import { rollOf } from './mind_will.js';
import { priceFor } from './mind_trade.js';
import { literacy } from './letters.js';
import { docOf } from './wr_store.js';
import { atlasOf, atelierIn, atelierOf, atelierNear } from './atlas.js';

const FL = MATH_CAPS.FLAGS, N = {}, A = {}, B = {};
// min : envie d'acheter ; gross, road : part du prix en gros, sur les routes ; keep : cuivres gardés pour manger ; carry : cartes qu'emporte un éclaireur ;
// near : cases entre l'attelage arrêté et l'atelier ; last : copies qu'en gros on laisse au cartographe, pour qui passe ; worn : éditions de retard qui usent une carte
export const MAPT = Object.freeze({ min: 45, gross: 0.6, road: 0.8, keep: 6, carry: 2, near: 60, last: 1, worn: 2, open: 7, close: 20 });
// Envie par métier : [Grande carte du pays, Carte des routes, Carte des terres sauvages].
const LIKE = { carter: [0, 72, 0], merchant: [48, 62, 46], innkeeper: [46, 60, 0], hunter: [0, 0, 64], herbalist: [0, 0, 64], logger: [0, 0, 46], groom: [0, 50, 0], mayor: [66, 28, 34], court: [66, 0, 50],
  mage: [58, 0, 56], priest: [48, 0, 0], soldier: [0, 0, 0], beggar: [0, 0, 0], child: [0, 0, 0], mapper: [0, 0, 0], scout: [0, 0, 0] }, FOLK = [24, 20, 26], CURIOUS = [48, 40, 52];
const alive = (n) => !!(n.bitFlags & FL.ALIVE);
export const isMap = (k) => k.startsWith('wr_map_');
export const mapsOf = (s, i) => { const v = (s.ext[i] || {}).inv; return v ? Object.keys(v).filter((k) => isMap(k) && v[k] > 0) : []; };
export const sortOf = (r) => (r.x ? r.x[2] : r.g && r.g.length ? 2 : 0); // une carte faite main (héros, éclaireur) : terres sauvages si elle en montre, sinon le pays

// Combien l'habitant i veut-il cette carte ? 0 (rien) .. 100. Il compare avec celles qu'il a.
export function mapWant(s, i, key) {
  const r = docOf(s, key), n = getNpc(s, i, N), e = s.ext[i]; if (!r || r.k !== 'map' || !e || !alive(n) || n.bitFlags & (FL.BEAST | FL.HOSTILE | FL.PLAYER)) return 0;
  const ty = sortOf(r), t = e.cart !== undefined ? 'carter' : tradeOf(s, i, n, e), cu = /^(curious|dreamy)$/.test(traitsOf(s, i).temper.k); let w = (LIKE[t] || (cu ? CURIOUS : FOLK))[ty];
  if (LIKE[t] && cu && w) w += 8; if (!w) return 0;
  if (!r.x) w *= Math.min(1, (r.g ? r.g.length * 2 : 0) / 12 + (r.q | 0) / 4 + 0.2); // une carte faite main vaut ce qu'elle montre
  else { const c = atlasOf(s).c[r.x[0]], late = c ? c.no - r.x[3] : 0; w -= late * 14; } // périmée : il y en a une plus neuve
  if (literacy(s, i) === 0) w -= 8;
  for (const k of mapsOf(s, i)) { const o = docOf(s, k); if (!o || sortOf(o) !== ty) continue; if (k === key) return 0; if (!r.x || !o.x) w -= 20; else if (o.x[0] === r.x[0]) w -= o.x[3] >= r.x[3] ? 100 : Math.max(0, 26 - (r.x[1] - o.x[1]) * 4); else w -= 30; }
  return Math.max(0, Math.min(100, Math.round(w)));
}

// La carte passe de a (vendeur) à b contre la part f de son prix. Rend ce qui est payé, 0 si l'affaire ne se fait pas.
export function handMap(s, a, b, key, f = 1) {
  const ea = s.ext[a], eb = s.ext[b]; if (!ea || !eb || !((ea.inv[key] | 0) > 0) || a === s.playerIdx || b === s.playerIdx || !alive(getNpc(s, a, A)) || !alive(getNpc(s, b, B))) return 0; // un mort ne vend ni n'achète ; le sac du héros ne s'ouvre qu'à lui (ses achats : map_talk.js)
  const c = Math.max(1, Math.round(priceFor(s, a, b, key) * f)); if ((getNpc(s, b, B).copper | 0) < c) return 0;
  setNpc(s, b, { copper: getNpc(s, b, B).copper - c }); setNpc(s, a, { copper: getNpc(s, a, A).copper + c });
  if (!(ea.inv[key] -= 1)) delete ea.inv[key]; eb.inv = eb.inv || {}; eb.inv[key] = (eb.inv[key] | 0) + 1; shed(s, b, key);
  s.events.push({ t: 'npc_trade', idx: a, from: b, c, item: key, n: 1, tick: s.tick }); return c;
}
// La neuve remplace la vieille : même atelier, même sorte, édition plus ancienne. On s'en sert pour allumer le feu.
function shed(s, i, key) {
  const r = docOf(s, key); if (!r || !r.x) return;
  for (const k of mapsOf(s, i)) { const o = docOf(s, k); if (k !== key && o && o.x && o.x[0] === r.x[0] && o.x[2] === r.x[2] && o.x[3] < r.x[3]) delete s.ext[i].inv[k]; }
}

// Chaque matin : une carte de deux éditions en retard, usée aux plis, finit au feu (sauf celles du héros). Rend le nombre jeté.
export function wearMaps(s) {
  let k = 0; const C = atlasOf(s).c; if (!C.some((c) => c.no > MAPT.worn)) return 0;
  for (let i = 0; i < s.npcCount; i++) {
    const L = i === s.playerIdx ? [] : mapsOf(s, i); if (!L.length || getNpc(s, i, N).bitFlags & FL.PLAYER) continue; // ni le héros, ni un joueur invité
    for (const key of L) { const r = docOf(s, key), c = r && r.x && C[r.x[0]]; if (c && c.no - r.x[3] >= MAPT.worn) { delete s.ext[i].inv[key]; k++; } }
  }
  return k;
}

// Ce que vend l'habitant j à qui veut une carte : le cartographe, le marchand, l'éclaireur de passage. Les autres gardent la leur.
export function mapStall(s, j) { const e = s.ext[j]; return !e ? [] : e.mp || e.av || npcRole(getNpc(s, j, A), e) === 'merchant' ? mapsOf(s, j) : []; }
// La meilleure affaire de l'habitant i au bourg town : { j vendeur, key, w envie, c prix } ou null. ok(j, clé) écarte une copie (déjà promise).
export function bestMap(s, i, town, f = 1, ok = null) {
  const c = atelierIn(s, town), purse = (getNpc(s, i, N).copper | 0) - MAPT.keep; let best = null;
  const L = c && atelierOf.held(s, c) ? [c.i] : []; for (const j of rollOf(s).role.merchant || []) if (j !== i && j !== s.playerIdx && (s.ext[j] || {}).town === town && alive(getNpc(s, j, A))) L.push(j);
  for (const j of L) if (j !== i) for (const key of mapStall(s, j)) {
    if (ok && !ok(j, key)) continue;
    const w = mapWant(s, i, key); if (w < MAPT.min || (best && w <= best.w)) continue;
    const p = Math.max(1, Math.round(priceFor(s, j, i, key) * f)); if (p <= purse) best = { j, key, w, c: p };
  }
  return best;
}

// L'éclaireur i passe au bourg town avec des cartes à placer : au marchand d'abord, sinon à qui en veut le plus. Rend le nombre vendu.
export function sellAlong(s, i, town) {
  const L = mapsOf(s, i); if (!L.length) return 0; let k = 0;
  for (const key of L) {
    let best = -1, bw = MAPT.min - 1;
    for (let j = 0; j < s.npcCount; j++) {
      const e = s.ext[j]; if (!e || e.town !== town || e.mp || e.av || j === i || j === s.playerIdx) continue;
      const n = getNpc(s, j, B); if ((n.ageLife & 7) < 3 || (n.copper | 0) < 14) continue;
      const w = mapWant(s, j, key) + (npcRole(n, e) === 'merchant' ? 10 : 0); if (w > bw) { bw = w; best = j; }
    }
    if (best >= 0 && handMap(s, i, best, key, MAPT.road)) k++;
  }
  return k;
}
// À l'atelier c, sa trouvaille payée, l'éclaireur prend des copies en gros pour les revendre en chemin (les vieilles, il les rend).
sellAlong.report = (s, i, c) => {
  if (!c || !atelierOf.held(s, c)) return 0; let k = 0;
  for (const key of mapsOf(s, i)) { const r = docOf(s, key); if (r && r.x && atlasOf(s).c[r.x[0]] === c && r.x[3] < c.no) delete s.ext[i].inv[key]; }
  for (const key of mapsOf(s, c.i).sort((a, b) => sortRank(s, a) - sortRank(s, b))) { if (mapsOf(s, i).length >= MAPT.carry) break; if (s.ext[i].inv[key] || (s.ext[c.i].inv[key] | 0) < 2) continue; if ((getNpc(s, i, N).copper | 0) > MAPT.keep + 4 && handMap(s, c.i, i, key, MAPT.gross)) k++; }
  return k;
};
const sortRank = (s, k) => { const r = docOf(s, k); return r ? [2, 0, 1][sortOf(r)] : 3; };

// Chaque heure du jour : le roulier dont l'attelage souffle près d'un atelier va y prendre la Carte des routes.
export function stepMapTradeHour(s) {
  const h = s.minute / 60; if (h < MAPT.open || h >= MAPT.close) return 0; let k = 0;
  for (const q of cartsOf(s)) {
    if (q.st !== 1 || !(q.drv >= 0)) continue;
    const c = atelierNear(s, q.cx, q.cy, MAPT.near); if (!c) continue;
    for (const key of mapsOf(s, c.i)) if ((s.ext[c.i].inv[key] | 0) > MAPT.last && mapWant(s, q.drv, key) >= MAPT.min && (getNpc(s, q.drv, N).copper | 0) >= barterTrade.valueOf(key) + MAPT.keep && handMap(s, c.i, q.drv, key)) { k++; break; }
  }
  return k;
}
export const isMapper = (s, i) => !!atelierOf(s, i);
