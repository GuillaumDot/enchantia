// www/src/talk_vary.js — « Comment vas-tu ? » : ce qu'un habitant répond, lu dans son état (CORE pur, 0 DOM/Three/aléa).
// D'abord son corps ou son cœur (faim, froid, fatigue, blessure, ce qu'il pense du héros), puis une phrase vraie à cet instant : le temps
// qu'il fait, la saison, l'heure, son métier. Le tirage est stable (même habitant, même demi-heure : même réponse) : redemander aussitôt
// ne lui fait pas changer d'avis, et rien n'est gardé en mémoire. Les nouvelles du pays restent à npc_news, son salut à voice et npc_talk.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { personOf } from './npc_names.js';
import { illOf } from './body.js';
import { windOf, airTemp } from './climate.js';

const FL = MATH_CAPS.FLAGS, N = {};
const SKY_FR = {
  rain: ['Cette pluie détrempe les chemins.', 'Il pleut à noyer les taupes.', 'Un temps à garder la cape serrée et la porte close.'],
  storm: ['Le ciel gronde comme une bête blessée.', 'Par un temps pareil, personne de sensé ne traîne sur la lande.', 'Quand le ciel noircit ainsi, mieux vaut un âtre.'],
  fog: ['Dans cette brume, on ne voit pas à dix pas.', 'Méfie-toi : la brume cache aussi bien les loups que les brigands.', 'Le brouillard étouffe jusqu\'au bruit des pas.'],
  snow: ['Toute cette neige, et il faut encore dégager la porte.', 'La neige garde les traces. Regarde où tu marches, d\'autres le font.', 'Il neige. Le bois va filer vite.'],
  wind: ['Le vent coupe le visage comme une lame.', 'Avec ce vent, on entend tout, et de loin.'],
  hot: ['Il fait lourd. On cherche l\'ombre.', 'Par cette chaleur, la viande ne tient pas deux jours.'],
  clear: ['Le ciel est clair, profitons-en.', 'L\'air est sec. Bonne journée pour la route.'],
};
const PART_FR = {
  dawn: ['La journée commence à peine.', 'Les premiers feux fument déjà.'],
  day: [],
  eve: ['Le jour baisse. On va bientôt ranger les outils.', 'Le soir vient, et c\'est tant mieux.'],
  night: ['À cette heure, je devrais dormir.', 'Parle bas, les gens dorment.'],
};
const JOB_FR = {
  guard: ['Les rondes sont longues, mais le guet tient.', 'Si tu vois du louche sur la route, préviens le poste.'],
  smith: ['J\'ai les mains noires de suie et la gorge sèche.', 'Une bonne lame se juge à son équilibre, pas à son éclat.'],
  merchant: ['Les affaires vont et viennent.', 'Un bon marché, c\'est quand chacun repart en croyant y gagner.'],
  farmer: ['La terre ne donne que ce qu\'on lui arrache.', 'Entre les corbeaux et le ciel, une récolte ne tient à rien.'],
  hunter: ['Le gibier se méfie quand les meutes rôdent.', 'Un bon pisteur regarde ses pieds avant l\'horizon.'],
  scout: ['Une bonne sentinelle ne parle pas longtemps au même endroit.', 'Les sentes changent plus vite que les cartes.'],
  priest: ['Il vient du monde au temple. Rarement par bonheur.', 'Une prière ne referme pas une plaie, mais elle aide à tenir.'],
  beggar: ['Les gens pressés ne regardent jamais en bas.', 'On apprend beaucoup, assis au coin d\'un mur.'],
  scholar: ['Les chroniques disent que ces terres ont connu pire.', 'Chaque ruine raconte un oubli des hommes.'],
  carter: ['Mes roues connaissent chaque trou de la route.', 'Une charrette vide coûte autant qu\'une pleine.'],
  bandit: ['La route nourrit ceux qui osent.', 'On dort mal, dans le métier.'],
  wanderer: ['La route use les semelles, mais elle ouvre les yeux.', 'On finit toujours par croiser les mêmes visages.'],
};
const KID_FR = ['Bien ! Tu as vu des monstres, dehors ?', 'Ça va. Dis, elle est vraie, ton épée ?', 'Bien. Faut pas que je m\'éloigne de la maison.', 'Tu viens de loin, toi ?'];
// {e} : accord avec l'habitant ; {h} : accord avec le héros.
const SELF_FR = {
  cold: ['Pas grand mot à dire : tu ne vois pas que ça me coûte de te parler ?', 'Qu\'est-ce que ça peut te faire ?', 'Mieux avant que tu arrives.'],
  hurt: ['J\'ai connu mieux. Ça tire, mais ça tient.', 'Je suis debout, c\'est déjà beaucoup avec cette blessure.'],
  ill: ['Mal. Quelque chose me ronge, et je dors peu.', 'Ne t\'approche pas trop, je couve un mal.'],
  hungry: ['J\'ai le ventre creux.', 'Je ne dirais pas non à un morceau de pain.'],
  chilled: ['Je suis gelé{e} jusqu\'aux os.', 'Je ne sens plus mes doigts.'],
  tired: ['Je tombe de fatigue.', 'J\'ai hâte de retrouver mon lit.'],
  warm: ['Bien, et mieux de te voir.', 'Bien. Tu es toujours bienvenu{h} ici.', 'Ça va. Ça fait plaisir qu\'on demande.'],
  fine: ['Ça va, on tient debout.', 'Comme un jour ordinaire.', 'Je n\'ai pas à me plaindre.', 'Ça va.'],
};

// Le temps vu par quelqu'un qui parle (codes de life.js : 0 clair, 1 brume, 2 pluie, 3 orage, 4 neige).
export function skyOf(s) {
  const w = s.weather | 0; if (w) return ['', 'fog', 'rain', 'storm', 'snow'][w] || 'clear';
  return windOf(s).f >= 2 ? 'wind' : airTemp(s) >= 24 ? 'hot' : 'clear';
}
export function dayPart(minute) {
  const h = ((minute | 0) / 60) % 24;
  return h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 18 ? 'day' : h >= 18 && h < 21 ? 'eve' : 'night';
}
// Ce qui se sent d'abord chez lui : clé de SELF_FR.
function feelOf(n, e) {
  if ((e.op | 0) <= -25) return 'cold';
  if (n.hp < n.maxHp * 0.5) return 'hurt';
  if (illOf(n).sev >= 4) return 'ill';
  if (n.hunger > 150) return 'hungry';
  if (n.cold > 140) return 'chilled';
  if (n.fatigue > 155) return 'tired';
  return (e.op | 0) >= 40 ? 'warm' : 'fine';
}

export function smallTalk(s, i, short = false) { // short : lui seul, sans la phrase de plus (quand il retourne la question)
  const n = getNpc(s, i, N), e = (s.ext && s.ext[i]) || {}, r = npcRole(n, e); if (n.bitFlags & FL.BEAST) return '';
  const h = hash2D(i * 31 + 7, (s.day | 0) * 48 + (((s.minute | 0) / 30) | 0), (s.seed | 0) ^ 0x7a1c) >>> 0, one = (L, k) => L[(h >>> k) % L.length];
  const feel = feelOf(n, e); if (r === 'child' && feel === 'fine') return one(KID_FR, 3);
  const self = one(SELF_FR[feel], 3).replace('{e}', personOf(s, i).sex ? 'e' : '').replace('{h}', personOf(s, s.playerIdx).sex ? 'e' : '');
  if (short || feel === 'cold' || r === 'child') return self;
  const sky = SKY_FR[skyOf(s)], job = JOB_FR[r] || JOB_FR.wanderer, more = PART_FR[dayPart(s.minute)].concat(sky, job); // une phrase de plus, vraie en ce moment
  return self + ' ' + one(more, 11);
}
smallTalk.feel = (s, i) => feelOf(getNpc(s, i, N), (s.ext && s.ext[i]) || {}); // ce qui se sent d'abord : cold, hurt, ill, hungry, chilled, tired, warm, fine
