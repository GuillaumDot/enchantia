// www/src/entropy.js — Entropie et propriété (pur, 0 DOM/Three ; aléa = graine). Une maison que plus personne n'habite se dégrade
// jour après jour (plus vite sous la pluie et la neige) : défraîchie, délabrée, puis ruine ; une maison habitée s'entretient avec les
// planches du bourg ; une maison brûlée est une ruine tout de suite. On répare avec des planches. Une maison vide s'achète à la caisse
// du bourg (acte de propriété : d'autant moins cher qu'elle est abîmée) ; en ville on ne bâtit que sur son bien, jamais sur une route.
// Un toit sans mur porteur à côté s'effondre. Les ouvrages de bois du joueur laissés loin de lui s'usent aux intempéries.
// État sauvegardé : s.w.lots = { clé du lot: usure 0..130 }, s.w.deeds = { clé: jour d'achat }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { damageModule, placeModule } from './building.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf, transientOf } from './climate.js';
import { townOf, townPay } from './economy.js';

const FL = MATH_CAPS.FLAGS, N = {}, ST = 64;
export const ENTROPY = Object.freeze({ worn: 25, shabby: 60, ruin: 100, burnt: 130, idle: 2, mend: 3, plank: 20, deed: 320, far: 48, gust: 12 });
export const WEAR_FR = Object.freeze(['en bon état', 'défraîchie', 'délabrée', 'en ruine']);
export const lotKey = (l) => Math.round(l.x) * 4096 + Math.round(l.y);
const LOTS = new Map(); // clé -> { T, l }
for (const T of SETTLEMENTS) if (T.r > 0) for (const l of T.lots || []) if (!l.part && (l.kind === 'house' || l.kind === 'shack')) LOTS.set(lotKey(l), { T, l });
const lots = (s) => worldOf(s).lots || (worldOf(s).lots = {});
const deeds = (s) => worldOf(s).deeds || (worldOf(s).deeds = {});
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

export const wearOf = (s, key) => (s.w && s.w.lots && s.w.lots[key]) || 0;
export const stageOf = (w) => (w >= ENTROPY.ruin ? 3 : w >= ENTROPY.shabby ? 2 : w >= ENTROPY.worn ? 1 : 0);
export const ownsLot = (s, key) => !!(s.w && s.w.deeds && s.w.deeds[key]);
// Usure ajoutée (ou retirée) à un lot ; `set` = valeur imposée (incendie). Annonce le passage d'un état à l'autre. Retourne l'usure.
export function addWear(s, key, dv, set = false) {
  const L = lots(s), w0 = L[key] || 0, w = Math.max(0, Math.min(ENTROPY.burnt, set ? dv : w0 + dv)), o = LOTS.get(key);
  if (w > 0) L[key] = Math.round(w * 10) / 10; else delete L[key]; if (addWear.hook && w !== w0) addWear.hook(s, key, w0, w); // ses pièces suivent (work_wear.js)
  if (o && stageOf(w) !== stageOf(w0)) s.events.push({ t: 'decay', x: Math.round(o.l.x), y: Math.round(o.l.y), town: o.T.id, stage: stageOf(w), was: stageOf(w0), tick: s.tick });
  return w;
}

// Maisons habitées aujourd'hui : clé -> nombre d'habitants vivants.
function homes(s) {
  const H = new Map();
  for (let i = 0, b = 0; i < s.npcCount; i++, b += ST) { const e = s.ext[i]; if (e && e.house && s.dv.getUint32(b + 32, true) & FL.ALIVE) { const k = e.house[0] * 4096 + e.house[1]; H.set(k, (H.get(k) | 0) + 1); } }
  return H;
}

// Maison du bourg la plus proche de (x, y) dans le rayon r (par sa porte ou son centre) : { key, town, name, x, y, wear, stage, fr, owned, people, price } ou null.
export function lotNear(s, x, y, r = 2) {
  let best = null, bd = r + 0.5;
  for (const [key, o] of LOTS) {
    if (Math.abs(o.T.x - x) > o.T.r + 8 || Math.abs(o.T.y - y) > o.T.r + 8) continue;
    const d = Math.min(Math.hypot(o.l.x - x, o.l.y - y), o.l.door ? Math.hypot(o.l.door[0] - x, o.l.door[1] - y) + 0.4 : 99);
    if (d < bd) { bd = d; best = key; }
  }
  if (best === null) return null;
  const o = LOTS.get(best), w = wearOf(s, best), st = stageOf(w), people = homes(s).get(best) | 0;
  return { key: best, town: o.T.id, name: o.T.name, x: Math.round(o.l.x), y: Math.round(o.l.y), loc: o.l.loc || null, wear: w, stage: st, fr: WEAR_FR[st], owned: ownsLot(s, best), people, price: deedPrice(s, best) };
}

const NEO = []; lotNear.add = (T, l) => { LOTS.set(lotKey(l), { T, l }); NEO.push(lotKey(l)); }; lotNear.prune = () => { for (const k of NEO) LOTS.delete(k); NEO.length = 0; }; // maisons bâties en jeu (works.js)
lotNear.of = (key) => LOTS.get(key) || null; // { T, l } du lot (porte : l.door), pour qui y va (need_use.js)

// Prix de l'acte d'une maison vide : selon le rang du bourg et l'état des murs.
export function deedPrice(s, key) {
  const o = LOTS.get(key); if (!o) return 0;
  const k = o.T.kind === 'city' ? 2 : o.T.kind === 'town' ? 1.5 : o.T.kind === 'village' ? 1 : 0.7;
  return Math.max(30, Math.round(ENTROPY.deed * k * (1 - Math.min(0.85, wearOf(s, key) / 120)) * (o.l.kind === 'shack' ? 0.5 : 1)));
}
// Acheter l'acte d'une maison vide : les pièces vont à la caisse du bourg. Retourne { ok, price, reason }.
export function buyDeed(s, idx, key) {
  const o = LOTS.get(key); if (!o || o.l.loc) return { ok: false, reason: 'none' };
  if (ownsLot(s, key)) return { ok: false, reason: 'owned' };
  if (homes(s).get(key)) return { ok: false, reason: 'lived' };
  const n = getNpc(s, idx, N), price = deedPrice(s, key); if (n.copper < price) return { ok: false, reason: 'copper', price };
  setNpc(s, idx, { copper: n.copper - price }); townOf(s, o.T.id); townPay(s, o.T.id, price);
  deeds(s)[key] = s.day; s.events.push({ t: 'title_deed', idx, x: Math.round(o.l.x), y: Math.round(o.l.y), town: o.T.id, price, tick: s.tick });
  return { ok: true, price };
}

// Réparer une maison avec ses planches : une planche rend ENTROPY.plank points. Retourne { ok, wear, used, reason }.
export function repairLot(s, idx, key) {
  const w = wearOf(s, key), e = ext(s, idx); if (w < 1) return { ok: false, reason: 'fine' };
  const need = Math.ceil(w / ENTROPY.plank), used = Math.min(need, e.inv.plank | 0); if (!used) return { ok: false, reason: 'materials', need };
  e.inv.plank -= used; if (!e.inv.plank) delete e.inv.plank;
  const n = getNpc(s, idx, N); setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + used * 3), esteem: Math.min(255, n.esteem + (ownsLot(s, key) ? 0 : used)) });
  const left = addWear(s, key, -used * ENTROPY.plank); s.events.push({ t: 'mend', idx, key, tick: s.tick });
  return { ok: true, wear: left, used, need };
}

// Peut-on bâtir sur la case ? '' si oui, sinon la raison : 'road' (chaussée), 'town' (dans un bourg, hors de son bien).
export function buildRule(s, x, y) {
  if ((getCell(s.grid, x, y) >> 22) & 1) return 'road';
  for (const T of SETTLEMENTS) {
    if (!(T.r > 0) || Math.hypot(T.x - x, T.y - y) > T.r) continue;
    const D = s.w && s.w.deeds; if (D) for (const k in D) { const o = LOTS.get(+k); if (o && o.T === T && Math.abs(o.l.x - x) <= 5 && Math.abs(o.l.y - y) <= 5) return ''; }
    return 'town';
  }
  return '';
}

// Un jour de jeu : maisons vides qui se dégradent, maisons habitées qu'on entretient, toits sans appui, ouvrages laissés aux intempéries.
export function stepEntropyDay(s) {
  const H = homes(s), bad = s.weather >= 2, D = (s.w && s.w.deeds) || {}, T0 = transientOf(s), lived = T0.lived || (T0.lived = new Set(H.keys())); let k = 0; // lived : maisons habitées à la reprise de la partie
  const p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N) : null;
  for (const [key, o] of LOTS) {
    const w = wearOf(s, key), t = townOf(s, o.T.id), mine = D[key] && p && Math.abs(p.gridX - o.l.x) < ENTROPY.far && Math.abs(p.gridY - o.l.y) < ENTROPY.far;
    if (H.get(key) || mine || o.l.loc) { // habitée (ou atelier, échoppe) : on bouche les trous tant que le bourg a des planches
      const h = hash2D(key | 0, s.day, (s.seed | 0) ^ 0x570) >>> 0;
      if (!mine && s.weather === 3 && h % 100 < ENTROPY.gust) { addWear(s, key, 20 + (h >>> 8) % 15); k++; continue; } // la tempête arrache des tuiles : l'habitant demandera des planches s'il n'en trouve pas (need_self.js)
      if (w > 0 && w < ENTROPY.ruin && (mine || (t && t.g[6] >= 0.5))) { if (!mine) t.g[6] = Math.round((t.g[6] - 0.5) * 10) / 10; addWear(s, key, -(mine ? ENTROPY.mend : 2 * ENTROPY.mend)); k++; }
    } else if (w < ENTROPY.ruin && (w > 0 || lived.has(key) || D[key])) { addWear(s, key, ENTROPY.idle + (bad ? 1 : 0)); k++; } // seule une maison qu'on a quittée se dégrade (les maisons jamais ouvertes au jeu restent closes)
  }
  for (const st of s.structures) { // ouvrages du joueur ; ceux d'un bourg sont entretenus
    const def = placeModule.kinds[st.kind]; if (!def || st.broken || def.roof) continue;
    if (bad && def.burn && st.owner !== undefined && st.town === undefined && p && (Math.abs(p.gridX - st.x) > ENTROPY.far || Math.abs(p.gridY - st.y) > ENTROPY.far)) { damageModule(s, st.uid, Math.ceil(st.max * 0.04) + st.dt); k++; }
  }
  return k + stepEntropyDay.roofs(s);
}
// Toits sans mur porteur à deux cases : ils s'effondrent (appelé chaque heure et à la fin du jour). Retourne le nombre de toits tombés.
stepEntropyDay.roofs = (s) => {
  let k = 0;
  for (const st of s.structures) {
    if (st.broken || st.kind !== 'roof' || s.structures.some((m) => m !== st && !m.broken && (placeModule.kinds[m.kind] || {}).block && Math.abs(m.x - st.x) <= 2 && Math.abs(m.y - st.y) <= 2)) continue;
    damageModule(s, st.uid, 9999); s.events.push({ t: 'roof_fall', x: st.x, y: st.y, tick: s.tick }); k++;
  }
  return k;
};
