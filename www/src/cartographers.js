// www/src/cartographers.js — Les cartographes : la porte d'entrée (pur, 0 DOM/Three/aléa). Branche sur le cœur (sim_core.js) les ateliers et leurs
// éditions (mapper.js), ceux qui partent dans les blancs de la carte (survey.js, et les éclaireurs d'explorers.js), le commerce des cartes
// (map_trade.js), ce que le héros découvre de ses yeux, et sa carte qui prend les noms qu'on lui a dits. Les étals et le troc d'un autre fil
// lisent les cartes par quatre crochets, posés s'ils existent (carto_links.js) : qui en veut, qui en cède, comment on les nomme, qui n'en veut pas.
import { getNpc } from './state.js';
import { deriveNpcLook } from './npc_look.js';
import { mindLine } from './mind.js';
import { knownPlaces } from './map_data.js';
import { docOf } from './wr_store.js';
import { atlasOf, heroSees, namePlaces, spotSaid } from './atlas.js';
import { installMappers, stepMappersDay } from './mapper.js';
import { installSurvey, huntersSee } from './survey.js';
import { bestMap, isMap, mapStall, mapsOf, mapWant, sortOf, stepMapTradeHour, wearMaps, MAPT } from './map_trade.js';
import { commisDone } from './map_talk.js';
import { loadCartoLinks } from './carto_links.js';

const WORD = [['la Grande carte', 'ta Grande carte', 'une Grande carte', 'une Grande carte', 'Grandes cartes'], ['la Carte des routes', 'ta Carte des routes', 'une Carte des routes', 'une Carte des routes', 'Cartes des routes'],
  ['la Carte des terres sauvages', 'ta Carte des terres sauvages', 'une Carte des terres sauvages', 'une Carte des terres sauvages', 'Cartes des terres sauvages']];
const N = {};
const news = (s, t) => { const q = s.qnews || (s.qnews = []); if (q.length < 6) q.push(t); };

// Pour les étals et le troc : ce que i veut (la meilleure carte de son bourg), ce qu'il cède, les mots pour le dire, ce qu'il refuse.
export const mapHooks = Object.freeze({
  wantsOf: (s, i) => { const e = s.ext[i], b = e && e.town !== undefined ? bestMap(s, i, e.town) : null; return b ? [{ k: b.key, n: 1, w: b.w }] : null; },
  spareOf: (s, i) => { const L = mapStall(s, i).map((k) => [k, s.ext[i].inv[k] | 0]); return L.length ? L : null; },
  wordsOf: (k) => { if (!isMap(k)) return null; const s = mapHooks.wordsOf.s, r = s && docOf(s, k); return r && r.x ? WORD[sortOf(r)] : ['la carte', 'ta carte', 'une carte', 'une carte', 'cartes']; },
  whyNot: (s, i, k) => (!isMap(k) ? undefined : mapWant(s, i, k) >= MAPT.min - 15 ? null : mapsOf(s, i).some((x) => sortOf(docOf(s, x) || {}) === sortOf(docOf(s, k) || {})) ? 'have' : 'useless')
});

function feed(s, evs) {
  for (const ev of evs) if (ev.t === 'quest_done') { const k = commisDone(s, ev); if (k === 1) news(s, 'Le lieu entre au livre de l\'atelier.'); else if (k === 2) news(s, `${deriveNpcLook.sexOf(getNpc(s, ev.idx, N), s.ext[ev.idx]) === 1 ? 'La' : 'Le'} cartographe attend que vous nommiez votre découverte.`); } // 2 : un lieu à baptiser
}
const names = (s, out) => { if (names.prev) names.prev(s, out); namePlaces(s, out); };

// À chaque monde, neuf ou rechargé (sim_core.installSim), après le cerveau, la mémoire et le troc.
export function installCarto(s) {
  if (s.npcCount > 40) installMappers(s); mapHooks.wordsOf.s = s; installSurvey(mindLine); loadCartoLinks(mapHooks);
  if (!s.taps.includes(feed)) s.taps.push(feed);
  if (knownPlaces.more !== names) { let f = knownPlaces.more, on = false; for (; f && !on; f = f.prev) on = f === names; if (!on) { names.prev = knownPlaces.more; knownPlaces.more = names; } }
  return s;
}
// Une minute : ce que voit le héros ; à l'heure pile, chasseurs et rouliers.
export function stepCarto(s, clk) {
  if (!clk) return 0; let k = 0;
  const f = heroSees(s); if (f) { news(s, `Découverte : ${f.p.name ? f.name : spotSaid(f.p)}. Aucune carte n'en parle.`); k++; }
  if (s.minute % 60 === 0 || clk === 2) k += huntersSee(s) + stepMapTradeHour(s);
  return k;
}
// Chaque jour nouveau (sim_core.simDay : minuit, ou la nuit dormie, que simTick ne voit pas passer) : les ateliers, les cartes usées.
stepCarto.day = (s) => { const k = atlasOf(s).c.length ? stepMappersDay(s) : s.npcCount > 40 ? installMappers(s) : 0; wearMaps(s); return k; };
