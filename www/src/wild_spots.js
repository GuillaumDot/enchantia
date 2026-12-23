// www/src/wild_spots.js — Les lieux que personne n'a relevés (pur, 0 DOM/Three/aléa) : étangs, clairières, cercles de pierres, chaos de
// roche, bosquets anciens, bois brûlés, ruines et tanières que la nature pose loin des routes (biome_feat.js), et les quelques lieux-dits
// absents des cartes (cabanes, corons, pierres : settle_sites.js). Tant que nul ne les a vus, ils n'ont pas de nom : « un étang ». Qui les
// trouve les nomme : de son prénom (« l'Étang de Renaud »), de la bête qu'il y a vue (« la Tanière aux Loups ») ou de ce qui l'a frappé
// (« les Pierres Muettes »). Numéro d'un lieu : celui de sa maille de nature, ou 20000 + le lieu-dit. Un autre fil ajoute les siens par
// spotsOf.more(s) -> [{ id (30000 et plus), k, x, y, r, name? }] (une entrée de mine, une grotte).
import { featsIn } from './biome_feat.js';
import { SITES } from './settle_sites.js';
import { MAP_IDS } from './wr_tale.js';

export const WILD = Object.freeze({ site: 20000, more: 30000, half: 256 });
// Nature du lieu (biome_feat.FEAT ; 9 : lieu-dit) : article et nom, comment on le dit avant qu'il ait un nom, ce qui peut le distinguer. Plus de noms que
// la graine la plus riche n'a de lieux d'une nature (24 étangs, 24 ruines, 20 bosquets sur 30 graines) ; un nom s'ajoute EN FIN de liste (le rang est sauvegardé).
const K = (art, noun, un, tail) => Object.freeze({ art, noun, un, tail: Object.freeze(tail.split('|')) });
export const SPOT_FR = Object.freeze([null,
  K('l\'', 'Étang', 'un étang', 'aux Hérons|Noir|aux Libellules|du Reflet|Dormant|aux Joncs|de la Lune|aux Loutres|Vert|du Silence|aux Grenouilles|Profond|des Saules Gris|aux Canards|Blanc|de l\'Anguille|aux Nénuphars|du Brochet|Gelé|aux Sarcelles|de la Brume|Rond|aux Carpes|du Vieux Pêcheur|Clair|aux Roseaux|de la Noyée|aux Tritons'),
  K('la ', 'Clairière', 'une clairière en fleurs', 'aux Biches|Dorée|des Abeilles|Secrète|aux Papillons|du Matin|des Amants|Bleue|aux Fraises|de l\'Aube|Perdue|aux Merles|Ronde|des Fées|aux Lièvres|Claire|du Bûcheron|aux Jacinthes|Tranquille|des Trois Hêtres'),
  K('les ', 'Pierres', 'un cercle de pierres levées', 'Muettes|du Serment|des Sept Sœurs|Penchées|du Vieux Culte|qui Veillent|Grises|du Solstice|des Géants|sans Nom|Dressées|du Berger|Blanches|de la Lune|aux Runes|Couchées|du Sabbat|des Ancêtres|Moussues|du Pacte|qui Chantent|de l\'Orage'),
  K('le ', 'Chaos', 'un chaos de roche', 'du Géant|Gris|aux Corbeaux|Fendu|du Tonnerre|aux Vipères|Rouge|de l\'Éboulis|du Bouquetin|des Marmites|du Diable|Noir|aux Aigles|des Trois Dents|Écroulé|de la Foudre'),
  K('le ', 'Bosquet', 'un bosquet de très vieux arbres', 'aux Chouettes|des Aïeux|Sacré|du Vieux Chêne|aux Murmures|Moussu|du Cerf Blanc|de l\'Ermite|aux Geais|Tordu|des Druides|du Hêtre Creux|aux Écureuils|Sombre|de la Source|au Gui|du Grand If|aux Loirs|Millénaire|des Sept Troncs|aux Ronces|de la Dame|Chenu|aux Pics'),
  K('le ', 'Bois', 'un bois brûlé', 'Brûlé|de Cendre|Noir|du Grand Feu|Calciné|aux Tisons|des Braises|sans Oiseaux|de Suie|Mort|du Foudroyé|aux Fumerolles|des Troncs Nus|Roussi'),
  K('les ', 'Ruines', 'des ruines', 'Oubliées|du Vieux Mur|au Lierre|sans Toit|du Clocher Muet|des Anciens|aux Corneilles|de la Veuve|du Dernier Feu|aux Orties|Noires|du Puits Sec|des Disparus|aux Chats|du Guet Perdu|Penchées|Blanches|du Moulin Mort|aux Ronces|de la Tour Fendue|Muettes|du Vieux Pont|aux Hiboux|des Moines|du Seigneur Oublié|aux Lézards|de la Peste|Grises'),
  K('la ', 'Tanière', 'une tanière dans la roche', 'aux Os|du Loup Borgne|Noire|aux Griffes|du Vieux Mâle|Profonde|aux Mouches|du Blaireau|Vide|Puante|de la Ravine|aux Crânes|de la Louve|Froide|aux Ronces|du Grand Gris|Basse|aux Plumes|de l\'Éboulis|Maudite|aux Racines|du Solitaire'),
  K('', '', 'un lieu-dit', '')]);
const BEAST = { 0: 'aux Loups', 1: 'aux Sangliers', 2: 'de l\'Ours', 3: 'aux Cerfs', 4: 'du Wyrm', 9: 'aux Brigands', 10: 'des Chasseurs' }; // ce qui gîte là (wr_maps.densNear)
const C = { seed: null, n: -1, L: [], by: new Map() };

// Tous les lieux sauvages de l'île (une fois par graine) : [{ id, k, x, y, r, name? }].
export function spotsOf(s) {
  const X = spotsOf.more ? spotsOf.more(s) || [] : [];
  if (C.seed === s.seed && C.n === X.length) return C.L;
  const h = WILD.half, L = featsIn(s.seed, -h, -h, h - 1, h - 1, []).map((f) => ({ id: f.id, k: f.k, x: f.x, y: f.y, r: f.r }));
  for (const t of SITES) if (!MAP_IDS.includes(t.id)) L.push({ id: WILD.site + t.id, k: 9, x: Math.round(t.x), y: Math.round(t.y), r: t.r || 3, name: t.name });
  L.push(...X); C.seed = s.seed; C.n = X.length; C.L = L; C.by = new Map(L.map((p) => [p.id, p]));
  return L;
}
spotsOf.more = null;
export const spotById = (s, id) => { spotsOf(s); return C.by.get(id) || null; };
// Le lieu sauvage le plus proche de (x, y) à moins de r cases de son bord ; ok(p) le retient ou non.
export function spotNear(s, x, y, r = 2, ok = null) {
  let best = null, bd = 1e9;
  for (const p of spotsOf(s)) { const d = Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) - p.r; if (d <= r && d < bd && (!ok || ok(p))) { bd = d; best = p; } }
  return best;
}
const ART = { Charbonnière: 'la ', Cabane: 'la ', Hutte: 'la ', Houillère: 'la ', Aiguille: 'l\'', Saule: 'le ', Coron: 'le ' }; // lieux-dits : leur article
const SITE_UN = { Charbonnière: 'une charbonnière', Cabane: 'une cabane', Hutte: 'une hutte', Houillère: 'une houillère', Aiguille: 'une aiguille de pierre', Saule: 'un saule immense', Coron: 'un coron' }; // un lieu-dit, dit par qui ne sait pas son nom
const deOf = (n) => (/^([AEIOUHÉÈÊÎÔ]|Y(?![aeiouéè]))/i.test(n) ? 'd\'' : 'de ') + n; // d'Héloïse, d'Yves, de Yolande

// Nom d'un lieu. code : prénom de qui l'a trouvé (texte), 100 + bête qui y gîte, ou rang dans la liste des noms de sa nature.
export function spotName(p, code) {
  if (!p) return 'un lieu perdu';
  if (p.name) return (ART[p.name.split(' ')[0]] || '') + p.name;
  const F = SPOT_FR[p.k] || SPOT_FR[9], t = typeof code === 'string' ? deOf(code) : code >= 100 ? BEAST[code - 100] || 'Sauvage' : F.tail[(code | 0) % F.tail.length];
  return `${F.art}${F.noun} ${t}`;
}
spotName.bare = (n) => { const t = n.replace(/^(les |le |la |l')/, ''); return t[0].toUpperCase() + t.slice(1); }; // sur une carte : sans article
spotName.at = (n) => (n.startsWith('les ') ? 'aux ' + n.slice(4) : n.startsWith('le ') ? 'au ' + n.slice(3) : 'à ' + n); // « aux Pierres Muettes »
spotName.un = (p) => (p.name ? SITE_UN[p.name.split(' ')[0]] || p.un || SPOT_FR[9].un : (SPOT_FR[p.k] || SPOT_FR[9]).un); // « des ruines », « une cabane »
spotName.call = (n) => (n.startsWith('les ') ? 'Je les ai appelées ' : /^(la |l'Aig)/.test(n) ? 'Je l\'ai appelée ' : 'Je l\'ai appelé ') + n; // l'accord : les Pierres, les Ruines, la Clairière
spotName.seen = (p) => { const u = spotName.un(p); return u.startsWith('des ') ? ['les avait vues', 'leur'] : u.startsWith('une ') ? ['l\'avait vue', 'lui'] : ['l\'avait vu', 'lui']; }; // des ruines, une clairière, un étang
spotName.tails = (k) => (SPOT_FR[k] || SPOT_FR[9]).tail.length;
