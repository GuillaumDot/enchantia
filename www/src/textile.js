// www/src/textile.js — L'étoffe et l'habit (pur, sans aléa ni monde : lu par le Sac, l'Atelier et l'allure avant même que le monde soit branché).
// Un habit tient en trois lettres : la coupe, l'étoffe, la teinture (« g24 » : robe lacée de drap rouge garance) ; l'objet du sac est
// « cl_g24 ». Chaque coupe a son modèle 3D (hm_*), sa place (corps, tête, épaules), l'étoffe qu'elle demande, les journées de couture
// et la chaleur qu'elle donne. Chaque teinture vient d'une plante du pays ; seul un teinturier sort les couleurs franches.
// Ce que chacun porte et qu'un tailleur a cousu : ext.vt = suite de [habit sur 3 lettres][jour en base 36 sur 2], une par place.
// Qui n'a rien d'écrit porte la mise de son métier (wardrobe.js). Le héros garde l'habit dans son sac, marqué comme porté.
import { makeSew } from './surv_items.js';

// coupe -> [modèle, place, nom, genre, sexe (-1 tous, 0 homme, 1 femme), étoffe (unités du bourg), couture (jours), grammes, chaleur]
export const CUTS = Object.freeze({
  t: ['tunic', 'over', 'Tunique', 'f', -1, 2, 0.5, 900, 2], g: ['gown', 'over', 'Robe lacée', 'f', 1, 3, 1, 1500, 3], r: ['robe', 'over', 'Longue robe', 'f', -1, 3, 0.9, 1600, 3],
  s: ['surcot', 'over', 'Surcot', 'm', -1, 2.5, 0.6, 1100, 2], m: ['coat', 'over', 'Houppelande', 'f', -1, 4, 1.5, 2200, 5], p: ['doublet', 'over', 'Pourpoint', 'm', 0, 2, 1, 1100, 3],
  b: ['smock', 'over', 'Sarrau', 'm', -1, 2, 0.5, 900, 2], v: ['vest', 'over', 'Gilet', 'm', -1, 1, 0.35, 600, 1], h: ['habit', 'over', 'Froc', 'm', -1, 3, 0.8, 1800, 4],
  c: ['hood', 'head', 'Capuche', 'f', -1, 1, 0.3, 350, 2], y: ['tuque', 'head', 'Bonnet', 'm', -1, 0.5, 0.2, 180, 2], q: ['chaperon', 'head', 'Chaperon', 'm', -1, 1, 0.4, 400, 2],
  e: ['felt', 'head', 'Chapeau de feutre', 'm', -1, 1, 0.4, 300, 1], w: ['veil', 'head', 'Voile', 'm', 1, 1, 0.3, 200, 1], n: ['biggin', 'head', 'Béguin', 'm', -1, 0.5, 0.2, 100, 1],
  x: ['shawl', 'cape', 'Châle', 'm', 1, 1.5, 0.3, 600, 3], l: ['capelet', 'cape', 'Mantelet', 'm', -1, 2, 0.7, 1000, 4], o: ['cloak', 'cape', 'Cape', 'f', -1, 3, 0.6, 1600, 4]
});
export const WEAVES = Object.freeze([['toile', 'f', 0, 0.9], ['laine', 'f', 1, 1.1], ['drap', 'm', 2, 1.8]]); // [nom, genre, chaleur en plus, valeur]
// teinture -> [nom, couleur, rang (0 : la laine du mouton, l'écorce, la noix, au chaudron de chacun ; 1 : le teinturier ; 2 : chère), d'où elle vient]
export const DYES = Object.freeze({
  0: ['écru', 0x9c8e70, 0, 'laissée telle quelle'], 1: ['bis', 0x6a6248, 0, 'la laine des moutons bruns'], 2: ['brun noyer', 0x5a4632, 0, 'le brou de noix'], 3: ['gris cendre', 0x52504a, 0, 'la cendre et l\'écorce'],
  4: ['rouge garance', 0x6a2a24, 1, 'la racine de garance'], 5: ['roux garance', 0x7a3a24, 1, 'la garance, second bain'], 6: ['bleu guède', 0x2e3e5a, 1, 'les feuilles de guède'], 7: ['jaune gaude', 0x8a6a2a, 1, 'la gaude'],
  8: ['vert gaude', 0x3a5a3a, 1, 'la gaude sur la guède'], 9: ['lie-de-vin', 0x5a2a36, 2, 'la garance et la guède'], a: ['violet orseille', 0x4a2e4a, 2, 'l\'orseille des rochers'], b: ['bleu de mer', 0x35555a, 1, 'la guède pâle'],
  c: ['vert mousse', 0x3a4a2e, 0, 'la fougère et l\'ortie'], d: ['bleu ardoise', 0x44485c, 1, 'la guède et la galle'], e: ['noir de galle', 0x26242a, 2, 'la noix de galle et le fer'], f: ['ocre', 0x7a6a3a, 0, 'la terre d\'ocre']
});
export const PLACES = Object.freeze(['over', 'head', 'cape']), PLACE_FR = Object.freeze({ over: 'sur le corps', head: 'sur la tête', cape: 'aux épaules' });
const CUT_OF = Object.fromEntries(Object.entries(CUTS).map(([k, v]) => [v[0], k])), C = new Map();
export const cutOf = (piece) => CUT_OF[piece] || ''; // modèle -> coupe
export const isCloth = (k) => typeof k === 'string' && k.startsWith('cl_') && !!garb(k.slice(3));

// L'habit d'un code de trois lettres, ou null : { code, key, piece, at, sex, units, days, grams, warm, col, rank, value (de l'étoffe), label }.
export function garb(code) {
  let g = C.get(code); if (g !== undefined) return g;
  const c = CUTS[code && code[0]], w = WEAVES[+(code && code[1])], d = DYES[code && code[2]];
  if (!c || !w || !d || code.length !== 3) g = null;
  else {
    const dye = d[0] === 'écru' ? (w[1] === 'f' ? 'écrue' : 'écru') : d[0] === 'bis' ? (w[1] === 'f' ? 'bise' : 'bis') : d[0];
    g = Object.freeze({ code, key: 'cl_' + code, piece: c[0], at: c[1], sex: c[4], units: c[5], days: c[6], grams: c[7], warm: c[8] + w[2], col: d[1], rank: d[2], value: w[3], name: c[2], fem: c[3] === 'f' ? 1 : 0, label: `${c[2]} de ${w[0]} ${dye}` });
  }
  if (C.size > 2000) C.clear(); C.set(code, g); return g;
}
const WARMTH = ['légère', 'bonne', 'bonne', 'bonne', 'grande', 'grande', 'grande', 'grande'], hex = (c) => '#' + c.toString(16).padStart(6, '0');
// Fiche d'un habit au format d'inventory.itemInfo, ou null.
export function clothInfo(key) {
  const g = isCloth(key) ? garb(key.slice(3)) : null; if (!g) return null;
  return { key, kind: 'armor', label: g.label, icon: 'cl_' + g.piece + ':' + hex(g.col), grams: g.grams, use: 'Enfiler / ôter', stats: { Porté: PLACE_FR[g.at], Chaleur: '+' + g.warm + ' (' + WARMTH[Math.min(7, g.warm - 1)] + ')', Teinture: DYES[g.code[2]][3] } };
}

const B36 = (d) => ((((d | 0) % 1296) + 1296) % 1296).toString(36).padStart(2, '0'); // le jour tient sur deux chiffres : il tourne tous les 1296 jours (wornOf.age)
// Ce qu'un être porte de cousu : { over, head, cape } -> { g (garb), day } ou absent. Le héros : seulement ce qui est encore au sac.
export function wornOf(e, me = false) {
  const v = e && e.vt, out = {}; if (!v) return out;
  for (let p = 0; p + 5 <= v.length; p += 5) { const g = garb(v.slice(p, p + 3)); if (g && !(me && !((e.inv || {})[g.key] > 0))) out[g.at] = { g, day: parseInt(v.slice(p + 3, p + 5), 36) }; }
  return out;
}
// Met l'habit `code` à sa place (jour d'aujourd'hui) ; rend le code de celui qu'il remplace, ou ''. code vide : ôte ce qui est à la place `at`.
export function putOn(e, code, day, at = '') {
  const W = wornOf(e), g = code ? garb(code) : null, p = g ? g.at : at; if (!p || (code && !g)) return '';
  const old = W[p] ? W[p].g.code : ''; if (g) W[p] = { g, day }; else delete W[p];
  const t = PLACES.map((k) => (W[k] ? W[k].g.code + B36(W[k].day) : '')).join(''); if (t) e.vt = t; else delete e.vt;
  return old;
}
wornOf.age = (w, day) => ((((day | 0) - w.day) % 1296) + 1296) % 1296; // jours depuis qu'il est porté
export const wearing = (e, key) => { const g = isCloth(key) ? garb(key.slice(3)) : null, w = g && wornOf(e, true)[g.at]; return !!w && w.g === g; };
// Le sac du héros (inventory.useItem) : enfile l'habit, ou l'ôte s'il le porte déjà. Il reste au sac, marqué.
export function wearItem(s, i, key) {
  const e = s.ext[i], g = garb(key.slice(3)); if (!g || !e || !((e.inv || {})[key] > 0)) return { ok: false, reason: 'missing' };
  const sx = wearItem.sex ? wearItem.sex(s, i) : e.sex != null ? e.sex & 1 : -1; // le sexe du corps (npc_names.personOf, posé par textile_day.js)
  if (g.sex >= 0 && sx >= 0 && sx !== g.sex && g.at === 'over') return { ok: false, reason: 'cut', text: 'Pas taillé pour toi : les épaules tirent, la taille flotte.' };
  const off = wearing(e, key); if (off) putOn(e, '', 0, g.at); else putOn(e, g.code, s.day);
  s.events.push({ t: 'equip', idx: i, slot: 'cloth', key: off ? null : key, tick: s.tick });
  return { ok: true, key, gear: 1, off, text: off ? `${g.name} ${g.fem ? 'rangée' : 'rangé'} dans le sac` : `${g.label} : ${g.fem ? 'enfilée' : 'enfilé'}` };
}
// Chaleur des habits portés (body.warmthOf) : l'étoffe usée tient moins chaud.
export function clothWarm(e, me = false) { let w = 0; if (e && e.vt) { const W = wornOf(e, me); for (const k in W) w += W[k].g.warm; } return w; }

// Coudre soi-même à l'Atelier (craft_book) : lin ou laine, fil, aiguille (qui reste au sac), et les teintures qu'on fait au chaudron.
const HAND = [['00', { flax: 1 }, 'Lin écru'], ['11', { wool: 1 }, 'Laine bise'], ['12', { wool: 1, twig: 2 }, 'Laine, écorce'], ['1c', { wool: 1, herb: 1 }, 'Laine, herbes'], ['19', { wool: 1, berries: 2 }, 'Laine, baies']];
const sewn = (c, u, [x, inp, tag]) => { const I = { needle: 1, thread: Math.max(1, Math.round(u)) }; for (const k in inp) I[k] = k === 'flax' || k === 'wool' ? Math.max(1, Math.round(u * 1.4)) : inp[k]; return { out: 'cl_' + c + x, inp: I, n: 1, tag, make: (s, i) => makeSew(s, i, 'cl_' + c + x, I, 1, 'needle') }; };
export const CLOTH_BOOK = Object.freeze([...'tgsbvmpcyxo'].map((c) => ({ id: 'cl_' + CUTS[c][0], cat: 'armor', label: CUTS[c][2], bench: 'hand', icon: 'cl_' + CUTS[c][0] + ':#6a6248', note: 'Cousu à l\'aiguille, qui reste au sac', vars: HAND.map((d) => sewn(c, CUTS[c][5], d)) })));
