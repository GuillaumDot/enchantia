// www/src/npc_names.js — Le nom de chacun (pur, 0 DOM/Three/aléa). Avant : 20 prénoms pour 500 habitants, des Aldric partout.
// Ici : 64 prénoms par sexe, un nom de famille pour tous (celui du foyer, sinon tiré du métier ou du lieu natal), un sobriquet quand
// la vie en a laissé un (brigands, chasseurs, mendiants, estropiés), un titre pour les gens d'Église et de savoir. Le prénom est
// unique dans un même bourg (ou camp, ou bande) : l'index est refait quand la population change, jamais sauvegardé. Un être hors de
// l'index (nouveau-né du jour, monde d'essai) garde un prénom tiré de son numéro : jamais vide.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { npcRole, deriveNpcLook } from './npc_look.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {}; // B : réservé à la reconstruction de l'index (personOf garde N)
export const FIRST = Object.freeze([
  Object.freeze(['Aldric', 'Gaspard', 'Mathis', 'Roland', 'Thibaut', 'Enguerrand', 'Godefroy', 'Bertrand', 'Anselme', 'Hugues', 'Arnaud', 'Baudouin', 'Clovis',
    'Denis', 'Eudes', 'Ferrand', 'Garin', 'Gautier', 'Guérin', 'Hamon', 'Hervé', 'Josselin', 'Lancelin', 'Lothaire', 'Mainfroi', 'Milon', 'Odon', 'Onfroi',
    'Pépin', 'Raoul', 'Renaud', 'Robert', 'Rolf', 'Sigismond', 'Tancrède', 'Thierry', 'Urbain', 'Vivien', 'Wilfrid', 'Yves', 'Aubin', 'Benoît', 'Colin',
    'Amaury', 'Étienne', 'Fulbert', 'Gilles', 'Hubert', 'Isambard', 'Jehan', 'Lambert', 'Martin', 'Norbert', 'Oudin', 'Perrin', 'Quentin', 'Rémi', 'Simon',
    'Tristan', 'Ulric', 'Valéry', 'Achard', 'Bastien', 'Corentin']),
  Object.freeze(['Berthe', 'Isaure', 'Ombeline', 'Sibylle', 'Yolande', 'Mahaut', 'Ermengarde', 'Clémence', 'Guenièvre', 'Aliénor', 'Adèle', 'Agnès', 'Alix',
    'Aude', 'Blanche', 'Brunehaut', 'Catherine', 'Cunégonde', 'Douce', 'Éloïse', 'Emma', 'Ermessinde', 'Félicie', 'Gisèle', 'Héloïse', 'Hersende', 'Iseult',
    'Jehanne', 'Jordane', 'Liétarde', 'Mabille', 'Marguerite', 'Mélisende', 'Mélusine', 'Oda', 'Odile', 'Pernelle', 'Perrine', 'Richilde', 'Rosalinde',
    'Sancie', 'Tiphaine', 'Ursule', 'Victoire', 'Ysabeau', 'Aénor', 'Bérengère', 'Constance', 'Denise', 'Esclarmonde', 'Flore', 'Garsende', 'Hildegarde',
    'Ide', 'Jacquette', 'Laure', 'Marthe', 'Nicolette', 'Olive', 'Pétronille', 'Quitterie', 'Roberte', 'Thècle', 'Viviane'])
]);
// Noms de métier (ce que faisaient les aïeux), noms de pays (d'où l'on vient) : pour ceux qui n'ont pas de foyer au bourg.
const BY_TRADE = { smith: ['Lefèvre', 'Ferrand', 'Maréchal', 'Fabre'], farmer: ['Laboureur', 'Berger', 'Meunier', 'Vigneron', 'Pasquier'], merchant: ['Mercier', 'Marchal', 'Cordier', 'Potier'],
  hunter: ['Fauconnier', 'Corbin', 'Brisebois', 'Veneur'], scout: ['Delorme', 'Duval', 'Courtecuisse'], priest: ['Lacroix', 'Chapelain', 'Clerc'], scholar: ['Lescrivain', 'Clerc', 'Delisle'],
  guard: ['Lancier', 'Sergent', 'Hautecœur', 'Malpas'], beggar: ['Sansterre', 'Malpas', 'Pauvret'] };
const FOLK = ['Poitevin', 'Normand', 'Picard', 'Breton', 'Flamand', 'Lombard', 'Gascon', 'Champenois'];
// Sobriquets : ce que la vie a laissé (borgne, manchot), sinon le pli du métier. 1 = d'abord pour un homme, 2 = pour une femme.
const NICK = { bandit: [['le Borgne', 'la Borgne'], ['Trois-Doigts', 'Trois-Doigts'], ['la Belette', 'la Belette'], ['Sans-Nom', 'Sans-Nom'], ['le Roux', 'la Rousse'],
  ['Mâchefer', 'Mâchefer'], ['Corbeau', 'la Corneille'], ['Tord-Cou', 'Tord-Cou'], ['le Balafré', 'la Balafrée'], ['Coupe-Bourse', 'Coupe-Bourse']],
  hunter: [['l\'Affût', 'l\'Affût'], ['Pied-de-Loup', 'Pied-de-Loup'], ['l\'Archer', 'l\'Archère'], ['Œil-de-Pie', 'Œil-de-Pie']],
  beggar: [['le Chétif', 'la Chétive'], ['Va-nu-pieds', 'Va-nu-pieds'], ['le Muet', 'la Muette']], scout: [['la Fouine', 'la Fouine'], ['Pas-de-Velours', 'Pas-de-Velours']] };
const TITLE = { priest: ['Frère', 'Sœur'], scholar: ['Maître', 'Dame'], king: ['Roi', 'Reine'], consort: ['Prince', 'Reine'], prince: ['Prince', 'Princesse'], dowager: ['Prince', 'Reine mère'], mayor: ['Messire', 'Dame'] }; // rang de la cour (royals.js), maire (mayor.js)
const OUT = new Set(['bandit', 'raider_bow', 'cultist', 'warlord']);

const REG = { cnt: -1, seed: 0, day: 0, s: null, by: new Map() };
const hh = (id, k, seed) => hash2D(id | 0, k, seed | 0) >>> 0;
const sexOf = (n, e) => deriveNpcLook.sexOf(n, e) & 1;
// Prénom tiré de son seul numéro (hors index) : stable, jamais vide.
export const firstOf = (n, e, seed = 0) => FIRST[sexOf(n, e)][hh(n.entityId, 91, seed) % 64];

function groupKey(e) { return !e ? 'w' : e.town !== undefined ? 't' + e.town : e.site !== undefined ? 's' + e.site : e.grp !== undefined ? 'g' + e.grp : 'w'; }
function famOf(s, i, n, e, role) { // nom de famille : celui du foyer, sinon le métier des aïeux, sinon le pays d'origine
  if (e && e.fam) return e.fam;
  if (OUT.has(role) || role === 'child' || role === 'beast') return '';
  const h = hh(n.entityId, 17, s.seed), L = BY_TRADE[role];
  return L && h % 3 ? L[(h >>> 4) % L.length] : FOLK[(h >>> 4) % FOLK.length];
}
function nickOf(s, n, e, role, sex) {
  const lost = n.injuryFlags & 15, h = hh(n.entityId, 29, s.seed), key = role === 'raider_bow' || role === 'warlord' || role === 'cultist' ? 'bandit' : role;
  if (lost) return (lost & 3) ? (sex ? 'la Manchote' : 'le Manchot') : (sex ? 'la Boiteuse' : 'Pied-de-Bois'); // ce qui se voit d'abord
  const L = NICK[key]; if (!L || (key !== 'bandit' && h % 3)) return '';
  return L[(h >>> 3) % L.length][sex];
}

// Index des noms du monde s : prénoms uniques par bourg (et par camp, par bande). Refait si la population a changé.
export function namesOf(s) {
  if (REG.s === s && REG.cnt === s.npcCount && REG.seed === s.seed && REG.day === s.day) return REG.by; // un sobriquet vient avec la blessure : refait chaque jour
  REG.s = s; REG.cnt = s.npcCount; REG.seed = s.seed; REG.day = s.day; REG.by = new Map();
  const used = new Map();
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, B); if (n.bitFlags & (FL.BEAST | FL.PLAYER)) continue;
    const e = s.ext[i], role = npcRole(n, e), sex = sexOf(n, e), key = groupKey(e) + ':' + sex, P = FIRST[sex];
    let u = used.get(key); if (!u) used.set(key, (u = new Set()));
    let k = hh(n.entityId, 91, s.seed) % 64; for (let t = 0; t < 64 && u.has(k); t++) k = (k + 23) % 64; // 23 premier avec 64 : on parcourt tout
    u.add(k);
    const fam = famOf(s, i, n, e, role), nick = nickOf(s, n, e, role, sex), T = TITLE[role];
    const first = P[k], title = T && !(role === 'priest' && e && e.spouse != null) ? T[sex] : ''; // une femme de prêtre mariée n'est pas « Sœur »
    REG.by.set(n.entityId, { first, fam, nick, title, sex, full: [title, first, nick || (OUT.has(role) ? '' : fam)].filter(Boolean).join(' ') });
  }
  return REG.by;
}

// Le nom complet de l'être i : { first, fam, nick, title, sex, full }. Le héros garde le nom qu'il s'est donné.
export function personOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i];
  if (n.bitFlags & FL.PLAYER || (e && e.name)) { const first = (e && e.name) || firstOf(n, e, s.seed); return { first, fam: (e && e.fam) || '', nick: '', title: '', sex: sexOf(n, e), full: first }; }
  const id = n.entityId, r = namesOf(s).get(id);
  if (r) return r;
  const first = firstOf(n, e, s.seed); return { first, fam: (e && e.fam) || '', nick: '', title: '', sex: sexOf(n, e), full: first + (e && e.fam ? ' ' + e.fam : '') };
}

// Prénom affiché (titre du dialogue, journal, fiches) sans l'état sous la main : celui de l'index du monde courant, sinon le tiré.
export function shortName(n, e) {
  if (e && e.peer && e.name) return e.name; // un joueur en ligne porte le nom qu'il s'est donné
  if (REG.s && REG.cnt !== REG.s.npcCount) namesOf(REG.s); // une naissance depuis : l'index suit
  const r = REG.s && REG.by.get(n.entityId);
  return r ? (r.title ? r.title + ' ' : '') + r.first : firstOf(n, e, REG.seed);
}
