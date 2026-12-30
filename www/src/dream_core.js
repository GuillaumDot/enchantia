// www/src/dream_core.js — Le rêve d'avant (pur, headless, aléa = sel du rêve). Une seule loi pour toutes les parties, seul ou en ligne :
// le rêve donne un visage, une histoire, des liens, un lieu et une heure où ouvrir les yeux ; jamais un avantage. Tout le monde s'éveille
// vagabond, faible, les mains vides (hero_start.startLife).
//   LIVES    les réveils possibles ; ax = ce que disent les trois visions : 1 le pain (0 la lame), 2 la porte close (0 la main tendue),
//            4 la neige (0 le feu) ; h = heures où l'on s'y réveille (rang de HOURS) ; cue = le son du réel qui perce le rêve ; line = ce
//            qu'on en devine, les yeux encore fermés ;
//   OMENS    les paires d'images à toucher : à chaque rêve, une autre image de la même idée ;
//   FATE     ce que le joueur peut fixer lui-même ; -1 = le rêve décide.
// hero.fate = { life, hour, season, kin, foe, fault, scar, voice, salt } (cleanFate) ; dreamOf(fiche, sel, visions) remplit ce qui manque ;
// wakeOf(fate) dit l'instant du réveil.
import { hash2D } from './state.js';

const L = (k, ax, h, cue, line, fr) => Object.freeze({ k, ax, h: Object.freeze(h), cue: Object.freeze(cue), line, fr });
export const LIVES = Object.freeze([
  L('slum', 3, [0, 2, 1], ['syn_bells', 0.5], 'Une cloche. Des pas, tout près de ta tête.', 'Les bas-fonds'),
  L('comer', 1, [0, 1, 2], ['beast_rooster', 0.7], 'Un coq. Un village, donc.', 'Au bord d\'un village'),
  L('wolf', 4, [0, 2, 3], ['amb_wolf_howl', 0.8], 'Un loup. Il n\'est pas loin.', 'La lisière'),
  L('hermit', 7, [0, 1, 2], ['amb_wind_high', 0.7], 'Le vent passe entre deux planches.', 'Un abri abandonné'),
  L('convoy', 5, [0, 2, 1], ['fol_whinny', 0.6], 'Un cheval se plaint, puis se tait.', 'Une charrette pillée'),
  L('ambush', 0, [3, 0], ['amb_fire_bright', 0.6], 'Des voix basses. Un feu. Ce ne sont pas des amis.', 'Le bivouac des pillards'),
  L('inn', 2, [0, 3], ['fol_knock', 0.8], 'On frappe à une porte. Personne ne répond.', 'Une auberge, à côté d\'un mort'),
  L('jail', 2, [0], ['syn_lock', 0.6], 'Une clé tourne. Ce n\'est pas pour te laisser sortir.', 'La geôle, le jour du jugement'),
  L('pit', 6, [0, 2, 1], ['fol_dig', 0.8], 'Une pelle. Quelqu\'un creuse, juste là.', 'Parmi les tombes'),
  L('master', 1, [0, 1], ['beast_rooster', 0.7], 'Un pied dans les côtes. On te crie dessus.', 'Le foin d\'une ferme'),
  L('wreck', 5, [0, 1, 2], ['fol_water', 0.8], 'De l\'eau dans la bouche. Du sable sous les doigts.', 'Une rive, parmi les planches'),
  L('blaze', 3, [3, 2], ['amb_fire_bright', 0.8], 'Ça sent la fumée. Quelqu\'un hurle.', 'Une maison en feu'),
  L('sewer', 6, [1, 3, 0], ['fol_water', 0.5], 'Des gouttes. L\'odeur te réveille avant le bruit.', 'Sous la ville'),
  L('mine', 4, [1, 0, 2], ['fol_dig', 0.6], 'La roche craque. Puis plus rien.', 'Une mine éboulée')
]);
export const lifeOf = (k) => LIVES.find((l) => l.k === k) || null;

export const HOURS = Object.freeze([['Aube', 335, 70], ['Jour', 520, 380], ['Soir', 1110, 80], ['Nuit', 1330, 280]]); // nom, première minute, étendue
export const SEASONS = Object.freeze([['Belle saison', 1], ['Arrière-saison', 16], ['Hiver', 21]]); // jour de l'an où l'on s'éveille (climate.seasonPhase)
const SKY = [[0, 0, 1, 0, 2], [2, 1, 0, 2, 1], [4, 1, 4, 0, 4]]; // temps du réveil par saison (life.js : 0 clair, 1 brume, 2 pluie, 3 orage, 4 neige)

const W = 'Le rêve décide';
export const FATE = Object.freeze({
  life: ['Lieu'], season: ['Saison', SEASONS.map((x) => x[0])], hour: ['Heure', HOURS.map((x) => x[0])],
  kin: ['Un proche', ['Personne', 'Une mère', 'Un père', 'Une sœur', 'Un frère', 'Un ami d\'enfance']],
  foe: ['Un ennemi', ['Personne', 'Un créancier', 'Un rival', 'Un ancien maître']],
  fault: ['Une faute', ['Aucune', 'Un vol', 'Une rixe', 'Du bois du seigneur']],
  scar: ['Une cicatrice', ['Aucune', 'Au visage', 'Au bras', 'À la jambe', 'Au flanc']],
  voice: ['Voix', ['Claire', 'Posée', 'Grave']],
  dream: W
});

// Les visions : [ [images de gauche], [images de droite] ] ; image = [clé du dessin (gfx_dream_omen.js), mots].
export const OMENS = Object.freeze([
  [[['sword', 'une lame'], ['axe', 'une hache'], ['spear', 'une lance']], [['bread', 'du pain'], ['wheat', 'du blé'], ['sacks', 'des sacs pleins']]],
  [[['hand', 'une main tendue'], ['call', 'quelqu\'un t\'appelle'], ['mother', 'quelqu\'un t\'attend']], [['door', 'une porte close'], ['grille', 'une grille baissée'], ['wall', 'un mur']]],
  [[['fire', 'un feu'], ['hearth', 'un âtre'], ['torch', 'une torche']], [['snow', 'la neige'], ['pine', 'un sapin blanc'], ['dead', 'un arbre mort']]]
]);

const u = (salt, k) => (hash2D(salt | 0, k, 0xd4ea) >>> 0) / 4294967296, pick = (list, salt, k) => list[Math.floor(u(salt, k) * list.length) % list.length];
export const omenPair = (axis, salt) => OMENS[axis].map((side, j) => pick(side, salt, 40 + axis * 2 + j)); // les deux images de cette nuit

// Ce que le joueur a fixé, ou ce qu'un autre téléphone envoie : bornes et clés connues, sinon « le rêve décide ». null : rien de rêvé.
export function cleanFate(f) {
  if (!f || typeof f !== 'object') return null;
  const n = (k) => { const v = f[k], m = FATE[k][1].length; return Number.isInteger(v) && v >= 0 && v < m ? v : -1; };
  return { life: lifeOf(f.life) ? f.life : '', season: n('season'), hour: n('hour'), kin: n('kin'), foe: n('foe'), fault: n('fault'), scar: n('scar'), voice: n('voice'), salt: f.salt | 0 };
}

const PAST = [[[8, 9, 12, 7, 11, 14], [0, 1, 2, 3, 4, 5, 13]], [[1, 3, 4, 7, 10, 13, 14, 15], [0, 2, 5, 6, 8, 9, 11, 12]]]; // origines : la lame, le pain ; tempéraments : le feu, la neige (hero_traits.js)
const dist = (a, b) => { const x = a ^ b; return (x & 1) + ((x >> 1) & 1) + ((x >> 2) & 1); };
// Le rêve achevé : la fiche du joueur, chaque réponse manquante tirée des visions (seen : trois 0 / 1, ou rien), puis du sel.
export function dreamOf(hero, salt, seen = null) {
  const h = { ...hero }, f = h.fate = cleanFate(hero.fate || {}), ax = seen ? (seen[0] & 1) | (seen[1] & 1) << 1 | (seen[2] & 1) << 2 : Math.floor(u(salt, 1) * 8), soft = ax & 1, shut = (ax >> 1) & 1, cold = (ax >> 2) & 1; f.salt = salt | 0;
  if (!f.life) { let L = []; for (let d = 0; !L.length; d++) L = LIVES.filter((l) => dist(l.ax, ax) === d); f.life = pick(L, salt, 2).k; }
  if (f.season < 0) f.season = cold ? (u(salt, 3) < 0.6 ? 2 : 1) : u(salt, 3) < 0.75 ? 0 : 1;
  if (f.hour < 0) f.hour = pick(lifeOf(f.life).h, salt, 4);
  const maybe = (k, i, p) => { if (f[k] < 0) f[k] = u(salt, 50 + i) < p ? 1 + Math.floor(u(salt, 60 + i) * (FATE[k][1].length - 1)) : 0; };
  maybe('kin', 0, shut ? 0.35 : 0.85); maybe('foe', 1, shut ? 0.75 : 0.35); maybe('fault', 2, soft ? 0.25 : 0.6); maybe('scar', 3, soft ? 0.3 : 0.65); // la main garde quelqu'un, la porte un ennemi, la lame une faute et sa marque
  if (f.voice < 0) f.voice = Math.floor(u(salt, 70) * 3);
  if (!(h.origin >= 0)) h.origin = pick(PAST[0][soft], salt, 71); if (!(h.temper >= 0)) h.temper = pick(PAST[1][cold], salt, 72);
  return h;
}
// L'instant du réveil d'un rêve achevé : { minute, day (jour de l'an), season (0 | 1 : life.js), wx (life.js) }.
export function wakeOf(f) {
  const H = HOURS[f.hour] || HOURS[1], q = SEASONS[f.season] ? f.season : 0;
  return { minute: (H[1] + Math.floor(u(f.salt, 5) * H[2])) % 1440, day: SEASONS[q][1], season: q === 2 ? 1 : 0, wx: f.life === 'blaze' ? 0 : SKY[q][Math.floor(u(f.salt, 6) * 5)] }; // une maison ne brûle pas sous la pluie
}

// Un visage tiré par le rêve (chemin « se laisser rêver », dés) : toute la fiche, sans rien qui avantage.
export function dreamFace(salt) {
  const r = (k, n) => Math.floor(u(salt, 80 + k) * n), sex = r(0, 2);
  return { name: '', sex, skin: r(1, 6), hair: ['short', 'long', 'pony', 'bun', 'topknot', 'wild', 'bald'][r(2, sex ? 6 : 7)], hairCol: r(3, 7), beard: sex ? 'none' : ['none', 'short', 'full', 'mustache', 'goatee'][r(4, 5)], tall: r(5, 3), origin: -1, temper: -1 };
}
