// www/src/zone_canon.js — Canon des 5 zones de l'île PvE et de leurs 3 variantes géographiques (pur, ZÉRO import : land.js le lit).
// La graine tire 1 variante parmi 3 pour chacune des 5 zones : 243 pays possibles. Une variante = un profil de terrain, c'est-à-dire
// des retouches aux formules de land.js : k… multiplie (neutre : 1), a… ajoute (neutre : 0), c… habille le sol de la zone.
//   kh ah  hautes terres (socle relevé, crêtes)   kl al  basses terres (sol affaissé)   kf af  pays de forêt   km am  pays de marais
//   kr  hauteur des crêtes   ae  socle   ap av  aplani (0..1) vers le niveau 0,5 + av   kc  creusement des rivières (gorges)
//   so  sommets arrondis (0..1, land.elev) : de hautes crêtes se tassent en pics au lieu d'être rabotées à plat au plafond du relief
//   gg  gorges (0..1, land.raw) : un plateau tranché de canyons au fil des rivières
//   kn an  pluie, humidité   kt at  froid qui monte avec la zone, température   ca cendre  cr roche nue  cs neige (-1 : aucune)  cd bois morts
//   cw  le pays planté des Terres Basses (zone_dress.js) : 1 futaie de sapins, 2 bocage, 3 coteaux en bancs de roche ; ni sol ni relief n'en dépendent
// La combinaison « historique » (Vallée Fluviale, Forêt de Pins, Marais Brumeux, Mines Effondrées, Terres Foudroyées) est le pays
// d'avant les variantes : son profil est neutre, land.js y rend ses valeurs d'origine au bit près. SALT est choisi pour que les deux
// graines de référence de la suite (7 et 5) la tirent, et que les graines de tools/gen.mjs (7, 4242, 99, 123) couvrent à elles
// quatre les 15 variantes. style : la façon de bâtir que le milieu impose au lieu de vie de la zone (lue par les étapes suivantes).
// L'île PvP n'a pas de variante : 5 anneaux fixes, Z1 au rivage (coordonnée de bord 5) … Z5 au centre (coordonnée 1) : profileAt.rings.
export const SUB = Object.freeze({ FARM: 1, TROC: 2, LOOT: 3, MOBS: 4, PVP: 0x80 }); // octet subZone : bits 0-2 le pôle, bit 7 l'île PvP
export const SUB_NAME = Object.freeze(['', 'Farm', 'Troc', 'Loot', 'Mobs']);
export const ZSTATE = Object.freeze({ WILD: 0, HELD: 1, CORRUPT: 2, PEACE: 3 });
export const ZSTATE_NAME = Object.freeze(['Sauvage', 'Occupé', 'Corrompu', 'Pacifié']);

const N0 = { kh: 1, ah: 0, kl: 1, al: 0, kf: 1, af: 0, km: 1, am: 0, kr: 1, ae: 0, ap: 0, av: 0, so: 0, kc: 1, kn: 1, an: 0, kt: 1, at: 0, gg: 0, ca: 0, cr: 0, cs: 0, cd: 0, cw: 0 };
const P = (o) => Object.freeze({ ...N0, ...o }), fz = Object.freeze;
const V = (key, name, style, o) => fz({ key, name, style, P: P(o) });
const Z = (z, key, name, res, threats, vars) => fz({ z, key, name, res: fz(res), threats: fz(threats), vars: fz(vars) });
export const ZONES = fz([
  Z(1, 'foyer', 'Le Foyer', ['wood', 'clay', 'flax', 'limestone'], ['gang'], [ // hub, agriculture, ports ; bois, argile, lin, calcaire ; les bas-fonds
    V('valley', 'Vallée Fluviale', 'river', {}),
    V('hill', 'Bourg de Colline', 'terrace', { kr: 1.9, ae: 0.04, ap: 0.2, av: 0.13, an: -0.14 }),
    V('port', 'Port de Brume', 'harbor', { ae: -0.05, an: 0.09, at: -0.02, am: 0.3 })]),
  Z(2, 'basses', 'Terres Basses', ['copper', 'coal', 'stone'], ['wolf', 'bandit'], [ // cuivre, charbon de surface, pierre, relais ; loups, bandits
    V('pines', 'Forêt de Pins', 'timber', { cw: 1 }),
    V('bocage', 'Plaines de Bocage', 'hedge', { kf: 0.15, kr: 0.5, ap: 0.3, av: -0.04, an: -0.03, cw: 2 }),
    V('slopes', 'Coteaux Rocailleux', 'drystone', { kf: 0.4, kr: 2.2, ae: 0.04, an: -0.11, cr: 0.05, cw: 3 })]),
  Z(3, 'marches', 'Marches Sauvages', ['herb', 'iron', 'flint', 'sulfur'], ['bear', 'clan', 'nomad'], [ // plantes rares, fer, silex, soufre ; nomades, marché noir, ours, clans
    V('marsh', 'Marais Brumeux', 'stilts', {}),
    V('gorges', 'Gorges Venteuses', 'ledge', { km: 0, kl: 0, gg: 1, an: -0.09 }),
    V('oldwood', 'Forêt Millénaire', 'canopy', { km: 0.2, kl: 0, ae: 0.04, af: 1, an: 0.12, at: 0.08 })]),
  Z(4, 'ruines', 'Ruines / Souterrains', ['iron', 'coke', 'silver', 'gold', 'crystal'], ['golem', 'spirit', 'vampire', 'circle'], [ // fer riche, coke, argent, or, cristaux ; Golems, Esprits, Vampires, Le Cercle
    V('sunken', 'Citadelle Engloutie', 'causeway', { kh: 0.15, al: 0.8, am: 0.9, ae: -0.02, an: 0.04, kr: 0.8 }),
    V('mines', 'Mines Effondrées', 'gallery', {}),
    V('crypts', 'Catacombes Royales', 'crypt', { kh: 0.55, kr: 0.6, ap: 0.4, av: -0.06, an: -0.08 })]),
  Z(5, 'frontiere', 'Frontière Maudite', ['basalt', 'starsteel'], ['master', 'alpha', 'dragon'], [ // basalte, légendaire ; Maîtres cachés, Alphas, Dragon ; accès au Pont PvP
    V('caldera', 'Caldeira Volcanique', 'basalt', { at: 0.22, an: -0.16, kr: 1.3, ap: 0.2, av: 0.05, ca: 0.62, cr: 0.28, cs: -1, cd: 0.92 }),
    V('glacier', 'Pics Glaciaires', 'ice', { at: -0.2, an: 0.06, kr: 1.9, ae: 0.07, so: 1, cs: 0.8, cd: 0.12 }),
    V('blasted', 'Terres Foudroyées', 'scorched', { ca: 0.6, cd: 0.82 })])
]);
// Île PvP : 5 anneaux fixes, sans formule de zone (seuls les ajouts comptent). Z1 au rivage … Z5 au centre.
const RG = (z, key, name, o) => fz({ z, key, name, P: P(o) });
const RINGS = fz([
  RG(1, 'mistshore', 'Rivage des Brumes', { al: 0.45, am: 0.8, an: 0.06, at: -0.03, kr: 0.5 }), // rivage bas, humide, brumeux : la sortie du pont
  RG(2, 'heath', 'Lande Rase', { an: -0.22, kn: 0.8, ae: 0.03, kr: 0.8 }),
  RG(3, 'deepwood', 'Bois Profond', { ae: 0.03, af: 1.4, an: 0.12, at: 0.06 }),
  RG(4, 'crags', 'Chaos des Crêtes', { ah: 1, kr: 2.2, so: 1, kc: 1.5, cr: 0.2 }),
  RG(5, 'ashplateau', 'Plateau des Cendres', { ap: 0.85, av: 0.18, an: -0.22, kn: 0.75, ca: 0.7, cd: 0.85 })]); // plateau central relevé et plat : la citadelle
const PVP = [null, 5, 4, 3, 2, 1].map((z) => (z ? RINGS[z - 1].P : null)); // rangés par coordonnée de bord (1 centre … 5 rivage)

const SALT = 0x207fa7; // voir l'en-tête : graines 7 et 5 = pays historique ; 7, 4242, 99, 123 = les 15 variantes
// Variante 0..2 de la zone z (1..5) pour cette graine. .combo(seed) : [v1..v5] ; .index(seed) : 0..242 ; .of(seed, z) : la fiche.
export function variantOf(seed, z) {
  let h = (seed ^ SALT ^ Math.imul(z | 0, 0x27d4eb2d)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) % 3;
}
const CM = new Map(); let LS = -1, LR = null; // tirages et profils gardés par graine ; LS, LR : la dernière graine lue (chemin court)
function drawn(seed) {
  let e = CM.get(seed);
  if (!e) { if (CM.size > 255) CM.clear(); const c = fz([1, 2, 3, 4, 5].map((z) => variantOf(seed, z))); e = { c, r: [null, ...c.map((v, i) => ZONES[i].vars[v].P)] }; CM.set(seed, e); }
  LS = seed; LR = e.r; return e;
}
variantOf.combo = (seed) => drawn(seed >>> 0).c;
variantOf.index = (seed) => variantOf.combo(seed).reduce((s, v, i) => s + v * 3 ** i, 0);
variantOf.of = (seed, z) => ZONES[z - 1].vars[variantOf(seed, z)];

const sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); }; // le même que land.js
// Profil de terrain à la coordonnée de bord zf (1 centre … 5,3 rivage) de l'île PvE de cette graine, ou de l'île PvP (pvp) :
// les retouches des deux zones voisines mêlées en douceur autour de leur frontière (de 0,25 à 0,75 entre deux numéros), appliquées
// aux formules d'origine. Écrit dans out : hi (hautes terres 0..1), low (basses terres), fo (forêt), ma (marais), tz (froid à
// retirer à la température), kr, ae, ap, av, so, kc, kn, an, et l'habillage de la zone où l'on est (pas de mélange) : ca, cr, cs, cd.
export function profileAt(seed, zf, pvp, out = {}) {
  const z = zf > 5.49 ? 5.49 : zf < 1 ? 1 : zf, i = Math.floor(z), R = pvp ? PVP : (seed >>>= 0) === LS ? LR : drawn(seed).r;
  const A = R[i], B = R[i + 1] || A, w = A === B ? 0 : sm(i + 0.25, i + 0.75, z), C = R[Math.round(z)];
  const ah = A.ah + (B.ah - A.ah) * w, al = A.al + (B.al - A.al) * w, af = A.af + (B.af - A.af) * w, am = A.am + (B.am - A.am) * w, at = A.at + (B.at - A.at) * w;
  if (pvp) { out.hi = ah; out.low = al; out.fo = af; out.ma = am; out.tz = -at; } else {
    out.hi = sm(3.2, 4.1, z) * (A.kh + (B.kh - A.kh) * w) + ah; // Z4 relevé
    out.low = sm(2.5, 3.0, z) * (1 - sm(3.5, 3.9, z)) * (A.kl + (B.kl - A.kl) * w) + al; // Z3 affaissé
    out.fo = sm(1.4, 2.0, z) * (1 - sm(2.6, 3.1, z)) * (A.kf + (B.kf - A.kf) * w) + af; // Z2 : grandes forêts
    out.ma = sm(2.4, 2.9, z) * (1 - sm(3.6, 4.0, z)) * (A.km + (B.km - A.km) * w) + am; // Z3 : pays des marais
    out.tz = (z - 1) * 0.05 * (A.kt + (B.kt - A.kt) * w) - at; // le froid monte en s'éloignant
  }
  out.kr = A.kr + (B.kr - A.kr) * w; out.ae = A.ae + (B.ae - A.ae) * w; out.ap = A.ap + (B.ap - A.ap) * w; out.av = A.av + (B.av - A.av) * w; out.so = A.so + (B.so - A.so) * w;
  out.gg = A.gg + (B.gg - A.gg) * w; out.kc = A.kc + (B.kc - A.kc) * w; out.kn = A.kn + (B.kn - A.kn) * w; out.an = A.an + (B.an - A.an) * w;
  out.ca = C.ca; out.cr = C.cr; out.cs = C.cs; out.cd = C.cd; out.cw = C.cw;
  return out;
}
profileAt.rings = RINGS;

// Libellé d'une zone : « Z3 Marches Sauvages », « Z1 PvP Rivage des Brumes ».
export function zoneLabel(z, pvp) { return pvp ? 'Z' + z + ' PvP ' + RINGS[z - 1].name : 'Z' + z + ' ' + ZONES[z - 1].name; }
