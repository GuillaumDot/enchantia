// www/src/pet_lines.js — Ce que font voir les bêtes domptées, espèce par espèce (pur, données). Une bête ne parle pas : la phrase
// raconte son geste, à la manière de son espèce (le loup gémit et fixe ton sac, le sanglier le pousse du groin, le lynx se frotte à
// tes jambes, le cerf souffle par les naseaux). Rien n'est tiré au hasard : ce qui la pousse vient de pet_life.js (sa faim, l'heure,
// le froid, une bête qui rôde). %n : son nom ; %d : une direction ; %f : ce qu'elle mange. Pas d'adjectif genré (Croc, Brume…).
import { foodFr } from './taming.js';

// Demandes : [loup, renard, lynx, ours, sanglier, cerf, chamois, wyrm] ; '' : l'espèce ne le fait pas.
const SP = ['wolf', 'fox', 'lynx', 'bear', 'boar', 'stag', 'chamois', 'wyrm'], LIKE = { roe: 'stag', tarpan: 'stag' }; // le chevreuil et le tarpan ont les gestes du cerf
export const PET_ASK = Object.freeze({
  hunger: ['%n gémit doucement et fixe ton sac.', '%n tourne autour de ton sac, le museau frémissant.', '%n miaule, grave, et frotte sa tête contre ta besace.', '%n grogne et renifle ton sac avec insistance.',
    '%n pousse ton sac du groin en grognant.', '%n tend le cou vers ton sac et souffle par les naseaux.', '%n bêle et cherche ta main du museau.', '%n gronde, les crocs découverts, les yeux sur ton sac.'],
  remind: ['%n ne te lâche plus d\'une semelle et gémit.', '%n jappe d\'impatience devant ton sac.', '%n te suit de près, la queue battante.', '%n grogne plus fort, la faim au ventre.',
    '%n fouille le sol autour de toi, en vain.', '%n frappe le sol du sabot.', '%n bêle plus fort.', 'Le grondement de %n fait trembler l\'air.'],
  pet: ['%n pose la tête sur ta jambe et attend une caresse.', '%n s\'approche de côté et frôle ta main.', '%n se frotte contre tes jambes en ronronnant.', '%n s\'assoit tout contre toi et te pousse du museau.',
    '%n te pousse du groin, doucement cette fois.', '%n baisse la tête vers toi, les oreilles en avant.', '%n vient poser son museau contre ton épaule.', '%n incline son long cou vers toi.'],
  play: ['%n t\'apporte un bâton et le laisse tomber à tes pieds.', '%n bondit autour de toi, la queue en l\'air.', '%n joue avec une pomme de pin et te regarde.', '%n se roule dans l\'herbe, les pattes en l\'air.',
    '%n court en rond, ivre de joie.', '%n gambade autour de toi.', '%n saute d\'un rocher à l\'autre et revient vers toi.', ''],
  fear: ['', '', '', '', '', '%n tremble et colle son flanc contre toi.', '%n se serre contre toi, les naseaux ouverts.', '']
});
// Ce qu'elle fait d'elle-même.
export const PET_ACT = Object.freeze({
  warm: '%n se couche contre toi. Sa chaleur te gagne.', howl: '%n lève le museau et hurle à la lune.', howlBack: ' Au loin, une meute lui répond.', howlNone: ' Personne ne répond.',
  gift: '%n dépose un lièvre encore chaud à tes pieds.', fish: '%n plonge la patte dans l\'eau et en ressort un poisson.', fishEat: '%n plonge la patte dans l\'eau, attrape un poisson et le dévore.',
  root: '%n retourne la terre et se régale de racines.', alert: '%n se fige, les oreilles dressées %d.', hunted: '%n revient le museau rouge : la faim a parlé, la chasse aussi.',
  helped: '%n a fouillé ton sac sans attendre : %f en moins.', starve: '%n n\'a plus rien trouvé à manger. Il faut lui donner à manger.'
});
// Réponses du menu (pet_menu.js).
export const PET_DO = Object.freeze({
  play: ['Tu lances le bâton. %n le rapporte et recommence, encore et encore.', 'Tu fais mine de l\'attraper : %n file et revient aussitôt.', 'Tu joues un moment avec %n. Ça fait du bien à tous les deux.'],
  calm: '%n se calme sous ta main. Son souffle ralentit.', hunt: '%n file entre les arbres, le nez au sol.', huntOk: '%n revient avec un lièvre.', huntNo: '%n revient bredouille, la langue pendante.',
  graze: '%n broute à côté de toi, tranquille.', fish: '%n patauge dans l\'eau, à l\'affût.'
});

const idx = (sp) => { const k = SP.indexOf(LIKE[sp] || sp); return k < 0 ? 0 : k; };
const fill = (t, nm, d = '', f = '') => t.replace(/%n/g, nm).replace(/%d/g, d).replace(/%f/g, foodFr(f));
// La phrase k de l'espèce sp pour la bête nommée nm ('' : l'espèce ne le fait pas).
export const petAsk = (sp, k, nm) => { const L = PET_ASK[k]; const t = L ? L[idx(sp)] : ''; return t ? fill(t, nm) : ''; };
export const petAct = (k, nm, d, f) => fill(PET_ACT[k] || '', nm, d, f);
export const petDo = (k, nm, salt = 0) => { const v = PET_DO[k]; return fill(Array.isArray(v) ? v[(salt >>> 0) % v.length] : v || '', nm); };
