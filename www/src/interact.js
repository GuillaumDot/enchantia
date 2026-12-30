// www/src/interact.js — Objets du monde interactifs (pur, headless) : portes, coffres, objets au sol (ground.js), feu de camp.
// Amorce un premier campement fouillable (coffre + objets au sol) près du feu de départ. Aucun aléa : hash2D sur la graine.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D, nextItemUid, dispatchIntent } from './state.js';
import { getCell } from './grid.js';
import { placeModule } from './building.js'; import { wayAction, useWay } from './way_hero.js'; import { siteAction, useSite } from './work_use.js';
import { resolveDoorAction } from './combat.js';
import { dropAt, pileAt, findPile, lookOf } from './ground.js'; import { aimAt } from './act_rank.js';
import { openLoot, takeLoot } from './loot.js';
import { itemInfo } from './inventory.js';
import { buildInfo, helpSite } from './build_world.js'; import { townTake } from './economy.js';

const FL = MATH_CAPS.FLAGS, P = {}, N = {}, OCC = 1 << 20, INT = 1 << 21;
const NAME = { meat: 'viande', pelt: 'fourrure', hide: 'peau', tusk: 'défense', fat: 'graisse', antler: 'bois de cerf', scale: 'écaille', heart: 'cœur',
  relic: 'relique', ore_silver: 'minerai d\'argent', bones: 'ossements', bread: 'pain', bandage: 'bandage', torch: 'torche', copper: 'cuivre',
  dagger_iron: 'dague en fer', herb: 'herbe médicinale', stone: 'pierre', plank: 'planche', mushroom: 'champignon', arrow: 'flèche', rope: 'corde' };
const PRI = { pickup: 0, chest: 1, door: 2, rest: 3, store: 3, site: 3, grave: 4 };
const DROPS = [['herb', 2], ['stone', 3], ['plank', 2], ['mushroom', 1], ['rope', 1]];
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const lootText = (o) => Object.keys(o).map((k) => `${o[k]} ${NAME[k] || itemInfo(k).label.toLowerCase().replace(/_/g, ' ')}`).join(', '); // le nom du Sac, pas la clé (« épée de fer », pas « sword iron »)
const HEAP = { wood: 'Bois', stone: 'Pierres', ore: 'Minerai', ingot: 'Lingots', sheaf: 'Gerbes', hide: 'Peaux', bone: 'Ossements', coin: 'Pièces', arrows: 'Flèches' };

// Nom d'un tas au sol : son titre (dépouille), sinon ce qu'on y voit — l'objet seul, la matière et sa quantité, ou « Butin ».
function pileName(p) {
  const one = lookOf(p).one; if (p.title || !one || one.shape === 'sack') return p.title || 'Butin';
  const keys = Object.keys(one.mix), nm = one.shape === 'coin' ? 'Cuivre' : keys.length === 1 ? itemInfo(keys[0]).label : HEAP[one.shape];
  return one.n > 1 ? `${nm} ×${one.n}` : nm;
}

function npcAt(s, x, y) {
  for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N); if (n.gridX === x && n.gridY === y && (n.bitFlags & FL.ALIVE)) return true; }
  return false;
}
function freeCell(s, x, y) {
  const v = getCell(s.grid, x, y);
  return !(v & (OCC | INT)) && (v & 15) !== 4 && (v & 15) !== 3 && !(v >>> 24) && !npcAt(s, x, y) && !(s.blocked && s.blocked(x, y));
}

function handlers(s) { // intents -> événements 'intent' (fx_router joue interact_door / loot_chest + grincement)
  const H = s.handlers;
  if (!H.door) H.door = (st, it) => resolveDoorAction(st, it.idx, it.x, it.y, 'open');
  if (!H.chest) H.chest = (st, it) => lootChest(st, it.idx, st.structures[it.sidx - 1]);
}

// Premier campement : coffre au pied du feu + objets au sol à 3-7 cases. Idempotent (drapeau seed sur les structures, sauvegardé).
export function seedStarterLoot(s) {
  if (s.playerIdx < 0 || s.structures.some((m) => m.seed)) return 0;
  const p = getNpc(s, s.playerIdx, P), fire = s.structures.find((m) => m.kind === 'campfire' && !m.broken);
  const cx = fire ? fire.x : p.gridX, cy = fire ? fire.y : p.gridY;
  let n = 0;
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [2, 0], [0, 2], [-2, 0], [2, 2], [-2, -2]]) {
    if (!freeCell(s, cx + dx, cy + dy)) continue;
    const r = placeModule(s, s.playerIdx, 'chest', cx + dx, cy + dy, { free: true });
    if (r.ok) { Object.assign(s.structures[r.sidx - 1], { seed: 1, owner: -1, inv: { bread: 2, bandage: 2, torch: 1, dagger_iron: 1, copper: 25 } }); n++; }
    break;
  }
  for (let i = 0, k = 0; i < 40 && k < DROPS.length; i++) {
    const h = hash2D(i, 77, s.seed), a = (h & 1023) / 1023 * 6.283, d = 3 + ((h >>> 10) % 5);
    const x = cx + Math.round(Math.cos(a) * d), y = cy + Math.round(Math.sin(a) * d);
    if (!freeCell(s, x, y) || pileAt(s, x, y) || s.structures.some((m) => m.x === x && m.y === y)) continue;
    const [key, q] = DROPS[k++];
    dropAt(s, x, y, { [key]: q }, { own: 1 }); // posé là pour lui : ne s'efface pas
    n++;
  }
  if (!s.structures.some((m) => m.seed)) s.structures.push({ uid: nextItemUid(s), kind: 'marker', x: cx, y: cy, seed: 1, broken: true }); // pas de place : ne plus réessayer
  return n;
}

function lootChest(s, idx, st) {
  if (!st || st.kind !== 'chest' || st.broken) return { ok: false, reason: 'none' };
  st.open = true;
  const inv = st.inv || {}, got = {}, e = ext(s, idx);
  for (const k in inv) {
    if (!(inv[k] > 0)) continue;
    if (k === 'copper') setNpc(s, idx, { copper: getNpc(s, idx, N).copper + inv[k] }); else e.inv[k] = (e.inv[k] | 0) + inv[k];
    got[k] = inv[k];
  }
  st.inv = {};
  return { ok: true, loot: got, empty: !Object.keys(got).length };
}

// Objet du monde le plus proche à portée (case du joueur + 8 voisines). dist = 0/1, pour arbitrer avec les PNJ.
export function findWorldObject(s, p) {
  let best = null, bd = 1e9;
  for (const it of findWorldObject.all(s, p)) { const sc = aimAt(p, it.x, it.y) * 10 + PRI[it.kind]; if (sc < bd) { best = it; bd = sc; } } // à visée égale : butin > coffre > porte > feu
  return best;
}
// Toutes les cibles à portée (coffre plein, porte, feu, tombe, tas au sol le mieux visé) : gameplay.findInteraction les range (act_rank.js).
findWorldObject.all = (s, p) => {
  const L = [];
  for (let i = 0; i < s.structures.length; i++) {
    const st = s.structures[i];
    if (st.broken || st.taken) continue;
    const d = Math.max(Math.abs(st.x - p.gridX), Math.abs(st.y - p.gridY));
    if (d > 1) continue;
    let it = null;
    if (st.kind === 'chest' && st.inv && Object.keys(st.inv).length) it = { kind: 'chest', label: 'Fouiller', name: 'Coffre' };
    else if ((st.kind === 'door_wood' || st.kind === 'door' || st.kind === 'castle_gate') && d === 1) it = { kind: 'door', label: st.open ? 'Fermer' : st.locked ? 'Verrouillée' : 'Ouvrir', name: st.kind === 'castle_gate' ? 'Portail' : 'Porte' };
    else if (st.kind === 'wood_pile' && d === 1) it = { kind: 'store', label: 'Prendre du bois', name: 'Réserve de bois' };
    else if (st.kind === 'campfire') it = st.out ? { kind: 'rest', label: 'Rallumer le feu', name: 'Feu éteint' } : { kind: 'rest', label: 'Se reposer', name: 'Feu de camp' };
    else if (st.kind === 'grave') it = { kind: 'grave', label: 'Lire', name: 'Tombe' }; // un héros d'avant repose ici (dynasty.js)
    if (it) L.push(Object.assign(it, { sidx: i + 1, x: st.x, y: st.y, dist: d }));
  }
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const q = buildInfo(s, p.gridX + dx, p.gridY + dy);
    if (q) L.push({ kind: 'site', id: q.id, label: 'Bâtir', name: 'Chantier', x: q.x, y: q.y, dist: Math.max(Math.abs(dx), Math.abs(dy)), sidx: 0 });
  }
  const wy = wayAction(s, p) || siteAction(s, p); if (wy) L.push(wy); // sentier, route ou parvis en chantier (way_hero.js) ; maison à bâtir ou à relever (work_use.js)
  const g = findPile(s, p); // objets au sol : un objet seul se ramasse, un tas s'ouvre (fenêtre de fouille)
  if (g) L.push(Object.assign(g, { label: g.units === 1 ? 'Ramasser' : 'Fouiller', name: pileName(pileAt(s, g.x, g.y)) }));
  return L;
};

// Exécute l'action sur l'objet ; { ok, text, clip?, loot? }. Le clip du joueur est joué par fx_router (door/chest) ou par l'appelant.
export function useWorldObject(s, idx, it) {
  handlers(s);
  if (it.kind === 'pickup') { // tout le tas d'un geste (sans écran) ; à l'unité : fenêtre de fouille (loot.js)
    const pile = pileAt(s, it.x, it.y); if (!pile) return { ok: false, text: 'Plus rien ici.' };
    const r = takeLoot(s, idx, openLoot(s, { ref: pile, x: pile.x, y: pile.y })); if (!r.ok) return { ok: false, text: 'Plus de place sur toi.' };
    return { ok: true, text: '+ ' + lootText(r.got) + (r.full ? ' (plus de place pour le reste)' : ''), loot: r.got, clip: 'loot_chest' };
  }
  if (it.kind === 'way') return s.combat ? { ok: false, text: 'Pas le moment !' } : useWay(s, it); // un pas de chemin après l'autre (way_life.js)
  if (it.kind === 'raise') return s.combat ? { ok: false, text: 'Pas le moment !' } : useSite(s, it);
  if (it.kind === 'site') return s.combat ? { ok: false, text: 'Pas le moment !' } : helpSite(s, idx, it.id); // un coup de main au chantier public (build_world.js)
  const st = s.structures[(it.sidx | 0) - 1];
  if (!st || st.broken || st.taken) return { ok: false, text: 'Plus rien ici.' };
  if (it.kind === 'door') {
    if (st.open && npcAt(s, st.x, st.y)) return { ok: false, text: 'Quelqu\'un bloque le passage.' };
    const r = dispatchIntent(s, { type: 'door', idx, x: st.x, y: st.y });
    return r && r.ok ? { ok: true, text: r.open ? 'La porte grince et s\'ouvre.' : 'Porte refermée.' } : { ok: false, text: r && r.reason === 'locked' ? 'Verrouillée.' : 'Impossible.' };
  }
  if (it.kind === 'chest') {
    const r = dispatchIntent(s, { type: 'chest', idx, sidx: it.sidx });
    return r && r.ok && !r.empty ? { ok: true, text: 'Coffre : ' + lootText(r.loot), loot: r.loot } : { ok: false, text: 'Le coffre est vide.' };
  }
  if (it.kind === 'store') { // la réserve du bourg se vide pour de bon ; la tienne rend les bûches qu'elle contient
    const e = ext(s, idx), own = st.town === undefined, ok = own ? (st.logs ?? 4) > 0 : townTake(s, st.town, 'wood', 1); if (!ok) return { ok: false, text: 'Il ne reste plus une bûche.' };
    if (own) st.logs = (st.logs ?? 4) - 1; e.inv.log = (e.inv.log | 0) + 1; return { ok: true, text: '+ 1 bûche prise dans la réserve.', clip: 'loot_chest' };
  }
  if (it.kind === 'rest') {
    const n = getNpc(s, idx, N);
    if (s.combat) return { ok: false, text: 'Pas le moment !' };
    setNpc(s, idx, { cold: Math.max(0, n.cold - 60) }); // le feu réchauffe ; seul le sommeil chasse la fatigue (body.js)
    return { ok: true, text: n.cold > 20 ? 'Tu te réchauffes au feu.' : 'La chaleur du feu te fait du bien.', clip: 'sit_ground' };
  }
  if (it.kind === 'grave') return { ok: true, text: st.text || 'Une tombe sans nom.' };
  return { ok: false, text: '' };
}
useWorldObject.lootText = lootText; useWorldObject.pileName = pileName;
