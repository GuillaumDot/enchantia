// www/src/mate_lines.js — Ce que disent les compagnons quand ils vivent leur vie (pur, données) : soins, repas, corvées, camp, veille,
// ce qu'ils remarquent en route (Dragon's Dogma : le pion qui prévient, qui sait ce que chasse le loup), et leurs causeries au feu
// (Final Fantasy XV, Baldur's Gate 3). lineOf choisit sans hasard (hash2D sur la graine) ; le caractère (hero_traits) colore la phrase.
import { hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { FAUNA, faunaName } from './fauna.js';

export const MATE_LINES = Object.freeze({
  heal_hero: ['Bouge pas, tu saignes.', 'Laisse-moi voir cette plaie.', 'Serre les dents, je te panse.', 'Assieds-toi, que je regarde ça.'],
  potion_hero: ['Bois ça, ça va te remettre d\'aplomb.', 'Tiens, avale. C\'est amer, mais ça soigne.'],
  heal_self: ['Je me rafistole, deux minutes.', 'Une égratignure… enfin, presque.', 'Je m\'occupe de ma jambe.'],
  heal_mate: ['Viens là, que je te bande ça.', 'Tu saignes, toi aussi. Bouge pas.'],
  eat: ['Je mange un morceau.', 'Un peu de pain, ça ne se refuse pas.', 'Je casse la croûte, tant qu\'on est arrêtés.'],
  meal: ['À table !', 'On mange tous ensemble, ça fait du bien.', 'Rien de tel qu\'un repas partagé.'],
  ask_food: ['Il ne me reste rien à manger. Tu aurais un morceau ?', 'Mon sac est vide. On partage ?'],
  gather: ['Je vais voir ce que donne ce buisson.', 'Des baies, là. Je reviens.', 'Je cueille de quoi tenir.'],
  drink: ['Je vais boire un coup à l\'eau.', 'J\'ai la gorge sèche, je reviens.'],
  fish: ['Je tente ma chance au bord de l\'eau.', 'Un poisson pour ce soir, qui sait.'],
  chop: ['Je vais chercher du bois pour le feu.', 'Il nous faut du bois. J\'y vais.'],
  build: ['Deux planches, quelques pierres : voilà un foyer.', 'Je monte un feu, ce ne sera pas long.'],
  brew: ['Je prépare un remède, au cas où.', 'Avec ces herbes, je peux faire quelque chose.'],
  ward: ['Je trace un cercle de garde autour du camp.', 'Rien ne passera ce cercle sans que je le sente.'],
  camp: ['Bon. On s\'installe ici ?', 'On monte le camp, alors.', 'Si on ne bouge plus, autant camper.'],
  resume: ['Ah, te revoilà. On a monté le camp.', 'Tu somnolais. On s\'est installés.', 'Le camp est prêt, chef.'],
  shift: ['À ton tour de veiller.', 'Relève-moi, je tombe de sommeil.', 'Je prends la suite, va dormir.'],
  watch: ['Dors, je veille.', 'Repose-toi, je garde un œil ouvert.'],
  night_calm: ['Bien dormi ? Rien à signaler.', 'Nuit tranquille. Juste le vent.'],
  night_alert: ['Debout ! Quelque chose approche.', 'Réveille-toi, on a de la visite !'],
  dusk: ['Le soleil baisse. On campe bientôt ?', 'Il se fait tard. On cherche un coin pour la nuit ?'],
  rain: ['Voilà la pluie.', 'On va être trempés.'],
  hero_bleed: ['Tu saignes, il faudrait bander ça.', 'Ta plaie s\'est rouverte.'],
  hero_cold: ['Tu grelottes. Il nous faut un feu.', 'Tu es gelé, ça se voit.'],
  hero_tired: ['Tu tiens à peine debout. On devrait dormir.', 'Repose-toi, tu vas tomber.'],
  hero_hungry: ['Tu devrais manger quelque chose.', 'J\'entends ton ventre d\'ici.'],
  bandit: ['Des brigands, là-bas. Ne les laisse pas nous encercler.', 'Attention, des hommes armés.'],
  beast: ['Un %b, là-bas. %l', 'Regarde, un %b. %l'],
  game: ['Un %b. Doucement, il va filer.', 'Un %b. Du gibier, si on s\'approche sans bruit.'],
  ground: ['Il y a quelque chose par terre, là.', 'On a laissé traîner quelque chose ici.'],
  ruin: ['%n. On dit que %w', '%n… on raconte que %w'],
  town: ['%n. Enfin un toit.', 'Voilà %n.'],
  morning: ['Bien dormi ?', 'Debout, la journée commence.']
});
// Causeries du soir : la première réplique, la réponse.
export const BANTER = Object.freeze([
  ['Tu crois qu\'on mangera chaud demain ?', 'Si personne ne brûle le ragoût, oui.'], ['Tu ronfles, tu sais.', 'Moi ? Jamais.'],
  ['D\'où tu viens, au juste ?', 'D\'un bourg où il pleut plus qu\'ici.'], ['Le chef sait où il va ?', 'Mieux que nous, j\'espère.'],
  ['J\'ai mal aux pieds.', 'Tout le monde a mal aux pieds.'], ['Tu as entendu ce bruit ?', 'Le vent. Dors.'],
  ['Ma mère disait qu\'il ne faut jamais dormir sans feu.', 'Elle avait raison, la tienne.'], ['Tu sais compter les étoiles ?', 'Jusqu\'à ce que je m\'endorme.']
]);
const TONE = { grim: (t) => t.replace(/[.!]$/, '…'), jovial: (t) => t, proud: (t) => t, hot: (t) => t.replace(/\.$/, ' !') };
const BEASTS = ['loup', 'sanglier', 'ours', 'cerf', 'wyrm'], LORE = ['Ça chasse en meute.', 'Ça charge tête baissée.', 'Puissant, mieux vaut l\'éviter.', 'Ça fuit au moindre bruit.', 'Ça crache, puis ça reprend son souffle.'];

// Une réplique du genre k pour le compagnon i ; o : { b (espèce 0-3, 4 : wyrm), sp (espèce à fiche), n (nom), w (ce qu'on raconte) }.
export function lineOf(s, i, k, o = {}) {
  const pool = MATE_LINES[k]; if (!pool) return '';
  let t = pool[(hash2D(i, (s.day | 0) * 1440 + (s.minute | 0), (s.seed | 0) ^ 0x3a7e) >>> 0) % pool.length];
  if (FAUNA[o.sp]) t = t.replace(/([Uu])n %b/, (_, u) => u + faunaName.un(o.sp).slice(1)).replace('%l', 'Ça ' + FAUNA[o.sp].lore.split('. ')[0] + '.'); // la faune : sa fiche (fauna.js)
  else if (o.b !== undefined) t = t.replace('%b', BEASTS[o.b]).replace('%l', LORE[o.b]);
  if (o.n) t = t.replace('%n', o.n).replace('%w', o.w || 'il s\'y est passé de vilaines choses.');
  const f = TONE[traitsOf(s, i).temper.k];
  return f ? f(t) : t;
}
lineOf.banter = (s, a) => BANTER[(hash2D(a, s.day | 0, (s.seed | 0) ^ 0xba7) >>> 0) % BANTER.length];
