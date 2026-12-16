// www/src/clips_sim.js — Gestes de la vie en commun et réactions (format : anim_lib.js) : scruter au loin, appeler, « Halte ! »,
// menacer du poing, apaiser, implorer, étreindre, toper, bercer, pleurer, triompher, brandir une arme nommée, se protéger la tête,
// sursauter, cracher, jauger avant un combat, reculer les mains ouvertes, chuchoter, rengainer, ajuster sa tenue, mains liées,
// demander en mariage, s'étonner, trébucher (maladresse d'un novice), faire tournoyer sa lame (génie), invoquer, repousser un
// spectre, chercher son équilibre sur la glace, chaparder. Écrits pour que n'importe lequel puisse suivre n'importe quel autre :
// chaque geste part de la pose debout et y revient, les tenues (implorer, demander en mariage, se protéger) ont leur posture.
import { KNEE1, KNEE2, SIT } from './clips_move.js';
const SITL = SIT.replace(/ ua:\S+ fa:\S+/, ''); // assis par terre : jambes et bassin seuls
const K = (s) => s.replace(/\n\s*/g, '');
const UP = 'hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 ha:0'; // retour au repos du haut du corps
const LEGS = 'th:0 sh:0 ft:0';
export const SIM = {
  // Main en visière, on scrute l'horizon d'un côté puis de l'autre (guet, éclaireur, berger)
  shade_eyes: { d: 3, ev: '.5:look', k: '.45|uaR:-1.15,-.9,.2 faR:-2.25 haR:.25 ch:-.03 hd:-.1,.25;1.4|hd:-.1,-.2 ch:-.03,-.06;2.3|hd:-.08,.1;3|uaR:0 faR:0 haR:0 ch:0 hd:0' },
  // Mains en porte-voix, le buste se cambre et l'appel part (alarme, appel d'un ami au loin)
  call_out: { d: 1.8, ev: '.55:cry', k: K(`.35|ua:-1.25,-.85,.35 fa:-2.2 ha:.2 ch:-.12 hd:-.2 sp:-.05;.6|ua:-1.3,-.85,.38 fa:-2.15 ch:-.2 hd:-.32;
    1.2|ua:-1.25,-.85,.35 fa:-2.2 ch:-.16 hd:-.25;1.8|ua:0 fa:0 ha:0 ch:0 hd:0 sp:0`) },
  // « Halte ! » : le bras tendu, la paume face à l'autre, le menton levé
  halt: { d: 1.6, ev: '.35:halt', k: '.3|uaR:-1.5,.2,.12 faR:-.1 haR:-1.2 ch:-.05 hd:-.08;1.1|uaR:-1.5,.2,.12 faR:-.12 haR:-1.2 ch:-.05 hd:-.08;1.6|uaR:0 faR:0 haR:0 ch:0 hd:0' },
  // Le poing levé, secoué, le buste en avant (colère, volé, foule hostile)
  fist_shake: { d: 1.5, k: '.25|uaR:-2.2,.3,.4 faR:-1.3 haR:.3 ch:.08 hd:-.12;.45|faR:-1.6;.65|faR:-1.2;.85|faR:-1.6;1.05|faR:-1.3;1.5|uaR:0 faR:0 haR:0 ch:0 hd:0' },
  // Paumes vers le sol qui descendent doucement : « tout doux, calme-toi »
  calm_hands: { d: 1.9, k: '.3|ua:-.85,.2,.35 fa:-.6 ha:-.5 ch:.04 hd:.05;.8|ua:-.65,.2,.32 fa:-.45;1.2|ua:-.85,.2,.35 fa:-.6;1.6|ua:-.65,.2,.32 fa:-.45;1.9|ua:0 fa:0 ha:0 ch:0 hd:0' },
  // À genoux, mains jointes levées vers celui qui décide (grâce, pitié)
  beg_mercy: { d: 2.4, loop: 1, k: `0|${KNEE2} sp:.2 ch:.12 hd:-.25 ua:-1.3,-.7,.05 fa:-1.5 ha:-.2;1.2|sp:.26 ch:.16 hd:-.18 ua:-1.4,-.7,.05 fa:-1.4` },
  // Étreinte : on s'approche, les bras entourent l'autre, on serre, on se sépare
  hug: { d: 2.4, k: K(`.45|hp:0,0,0,0,-.02,.08 sp:.08 ch:.1 hd:.1,.4 ua:-1.4,-.9,.25 fa:-1.25 ha:.2;1.1|sp:.1 ch:.14 ua:-1.35,-1.05,.2 fa:-1.45;
    1.7|sp:.08 ch:.1 ua:-1.4,-.9,.25 fa:-1.25;2.4|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) },
  // Toper : la main droite saisit celle de l'autre et la secoue deux fois (marché conclu, embauche)
  handshake: { d: 1.6, ev: '.4:grab', k: '.4|uaR:-.95,-.15,.08 faR:-.55 haR:0,0,-.2 ch:.05 hd:.08;.6|uaR:-.8,-.15,.08;.8|uaR:-1.02,-.15,.08;1|uaR:-.85,-.15,.08;1.6|uaR:0 faR:0 haR:0 ch:0 hd:0' },
  // Bercer un nourrisson au creux du bras gauche, la droite qui soutient ; gardé en marchant
  cradle: { d: 2.6, loop: 1, k: '0|uaL:-.55,-.75,.1 faL:-1.65 uaR:-.5,-.95,.1 faR:-1.4 ch:.06,.06 hd:.35,.1;1.3|uaL:-.6,-.82,.1 faL:-1.6 uaR:-.55,-.98,.1 ch:.06,-.06 hd:.38,-.05' },
  // Pleurer, les mains sur le visage, les épaules secouées
  weep: { d: 1.6, loop: 1, k: '0|ua:-1.05,-.55,.05 fa:-2.45 ha:.3 ch:.25 hd:.35 sp:.08;.4|ch:.31 hd:.4 ua:-1.1,-.55,.07;.8|ch:.24 hd:.34;1.2|ch:.3 hd:.4 ua:-1.08,-.55,.06' },
  // Triompher : le poing serré tiré vers soi, le buste qui se redresse (exploit, rang gagné, quête finie)
  fist_pump: { d: 1.3, k: '.18|uaR:-1.2,.2,.3 faR:-1.9 haR:.3 ch:-.05;.38|uaR:-.4,.1,.25 faR:-2.1 ch:.08 hd:.08;.55|uaR:-.6,.1,.25 faR:-2;.75|uaR:-.35,.1,.25 faR:-2.15 ch:.06;1.3|uaR:0 faR:0 haR:0 ch:0 hd:0' },
  // L'arme qui a un nom : levée vers le ciel, le regard qui la suit, tenue un instant
  raise_blade: { d: 2.4, ev: '.7:raise', k: K(`.35|uaR:-1.6,0,.3 faR:-1.2 ch:-.05 hd:-.15;.75|uaR:-2.95,0,.2 faR:-.15 haR:.2 ch:-.15 hd:-.45 sp:-.06;
    1.7|uaR:-2.9,0,.2 faR:-.2 ch:-.14 hd:-.42 sp:-.06;2.4|uaR:0 faR:0 haR:0 ch:0 hd:0 sp:0`) },
  // Se protéger la tête : accroupi, les avant-bras croisés au-dessus (toit qui tombe, secousse, spectre qui se lève)
  cover_head: { d: 1.4, loop: 1, k: K(`0|hp:0,0,0,0,-.38,-.1 sp:.55 ch:.25 hd:.35 th:-1.3,0,.2 sh:1.95 ft:-.6 ua:-2.1,-.6,.2 fa:-2.05 ha:.2;
    .7|hp:0,0,0,0,-.4,-.1 sp:.58 ch:.27 hd:.38 ua:-2.05,-.6,.22 fa:-2.1`) },
  // Sursaut : le corps se rejette en arrière, les mains montent devant le visage, puis on se reprend
  startle: { d: 1, k: K(`.12|hp:-.08,0,0,0,-.02,-.08 sp:-.2 ch:-.25 hd:-.3 ua:-1.2,.6,.4 fa:-1.9 ha:-.4 thL:.1 shL:.2 thR:-.15 shR:.15;
    .4|hp:-.04,0,0,0,-.03,-.06 sp:-.1 ch:-.12 hd:-.12 ua:-.9,.5,.35 fa:-1.6 ha:-.2;1|${UP} ${LEGS}`) },
  // Cracher par terre, la tête qui se détourne : mépris
  spit: { d: 1.1, ev: '.45:spit', k: '.3|hd:-.2,.3 ch:-.06,.15;.45|hd:.25,.35 ch:.12,.2;.7|hd:.05,.2 ch:0,.1;1.1|hd:0 ch:0' },
  // Jauger l'autre avant d'en venir aux mains : poids sur la jambe d'arrière, buste de biais, tête penchée
  size_up: { d: 2.4, k: K(`.5|hp:0,-.25,0,.03,-.02,-.04 sp:-.04,-.15 ch:-.04,-.12 hd:.05,.15,-.1 uaL:-.15,0,.1 faL:-.6 uaR:-.1,0,.12 faR:-.4 thL:-.15 shL:.1 thR:.12 shR:.2;
    1.6|hp:0,-.25,0,.03,-.02,-.04 sp:-.04,-.12 ch:-.04,-.15 hd:.08,.2,-.12;2.4|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 th:0 sh:0`) },
  // Reculer d'un pas, les mains ouvertes devant soi : « je ne cherche pas d'ennuis »
  back_off: { d: 1.4, k: K(`.3|hp:0,0,0,0,-.03,-.12 sp:-.06 ch:-.06 ua:-1.05,.35,.3 fa:-.65 ha:-1 thL:.35 shL:.3 thR:-.1 shR:.15;
    .8|hp:0,0,0,0,-.02,-.2 ua:-1,.35,.3 fa:-.6 ha:-1 thL:.1 shL:.15 thR:0 shR:.1;1.4|${UP} ${LEGS}`) },
  // Chuchoter : on se penche vers l'autre, une main devant la bouche (complot, secret, rumeur)
  whisper: { d: 2.2, k: '.4|sp:.12,0,.1 ch:.1,0,.1 hd:.1,-.3,.1 uaR:-.85,-.6,.1 faR:-2.35 haR:.3;1.6|sp:.13,0,.11 ch:.12,0,.1 hd:.12,-.28,.12;2.2|sp:0 ch:0 hd:0 uaR:0 faR:0 haR:0' },
  // Rengainer : la main droite ramène la lame au fourreau, à la hanche gauche, et l'y pousse
  sheathe: { d: 1, ev: '.6:sheathe', k: '.3|uaR:-1.3,-.3,.3 faR:-.6 ch:0,-.15 hd:.1,-.1;.6|uaR:-.35,-1.1,.05 faR:-1.45 ch:.05,.25 hd:.25,.2;.75|uaR:-.38,-1.08,.05 faR:-1.4 ch:.05,.22 hd:.22,.18;1|uaR:0 faR:0 ch:0 hd:0' },
  // Ajuster ce qu'on vient d'enfiler : les mains tirent sur le col, les épaules roulent
  don_armor: { d: 1.8, ev: '.5:cloth', k: K(`.35|ua:-.95,-.9,.15 fa:-2.2 ha:.3 hd:.15;.6|ua:-1,-.85,.2 fa:-2.1 ch:-.05;.9|ua:-.2,0,.35 fa:-.5 ch:.05,0,.06;
    1.2|ua:-.2,0,.35 fa:-.5 ch:.05,0,-.06;1.8|ua:0 fa:0 ha:0 hd:0 ch:0`) },
  // Mains liées dans le dos, tête basse (prisonnier qu'on mène) ; gardé en marchant
  bound: { d: 3, loop: 1, k: '0|ua:.45,-.55,.12 fa:-.85 ha:.2 ch:.1 hd:.3;1.5|ua:.47,-.55,.13 fa:-.88 ch:.12 hd:.34' },
  // Demander en mariage : un genou à terre, la main tendue paume en l'air vers l'élu(e)
  propose: { d: 3, loop: 1, k: `0|${KNEE1} sp:.1 ch:.05 hd:-.15 uaR:-1.2,.6,.1 faR:-.45 haR:-.35 uaL:-.4,-.6,.05 faL:-1.4;1.5|sp:.12 hd:-.2 uaR:-1.25,.6,.1 faR:-.4` },
  // S'étonner (joie, effroi) : les deux mains à la bouche, le buste qui recule
  gasp: { d: 1.5, k: '.22|ua:-1.15,-.5,.05 fa:-2.6 ha:.3 ch:-.12 hd:-.12 sp:-.05;1|ua:-1.12,-.5,.05 fa:-2.55 ch:-.08 hd:-.06;1.5|ua:0 fa:0 ha:0 ch:0 hd:0 sp:0' },
  // Trébucher : la lame part trop loin, un pas de rattrapage, les bras qui moulinent (maladresse d'un novice)
  stumble: { d: 1.15, k: K(`.15|hp:.15,.2,0,0,-.05,.12 sp:.25,.15 ch:.15 hd:-.25 uaL:-1.2,0,.9 faL:-.4 uaR:-.3,0,1.1 faR:-.3 thL:-.8 shL:.6 thR:.3 shR:.4;
    .4|hp:.08,.1,0,0,-.1,.2 sp:.15 ch:.05 hd:-.15 uaL:-.4,0,1.2 faL:-.6 uaR:-1.4,0,.8 faR:-.5 thL:-.5 shL:.9 thR:.15 shR:.6;
    .7|hp:0,0,0,0,-.04,.1 sp:.06 uaL:-.2,0,.5 uaR:-.4,0,.4 thL:-.2 shL:.3 thR:0 shR:.2;1.15|${UP} ${LEGS}`) },
  // La lame tournoie dans la main, passe derrière le dos et revient en garde (rang « génie », coup de grâce)
  flourish: { d: 1.3, ev: '.6:swish', k: K(`.2|uaR:-1.3,0,.6 faR:-.8 haR:0,0,.8 ch:0,-.15;.4|uaR:-1.5,.6,.9 faR:-.4 haR:0,0,-.8 ch:0,-.3;
    .6|uaR:-.9,1.1,1.2 faR:-1.3 haR:0,0,.9 ch:0,.1;.85|uaR:-.4,-.4,.3 faR:-1.6 haR:.2 ch:0,.2 hd:0,-.1;1.3|uaR:0 faR:0 haR:0 ch:0 hd:0`) },
  // Invoquer : bras levés paumes au ciel, tête renversée, le chant monte (rituel du Cercle, prière d'un prêtre)
  invoke: { d: 2.8, ev: '1.1:invoke', k: K(`.5|ua:-1.9,.6,.6 fa:-.4 ha:-.3 ch:-.1 hd:-.25;1.1|ua:-2.6,.6,.55 fa:-.25 ch:-.2 hd:-.5 sp:-.08;
    2|ua:-2.55,.6,.55 fa:-.3 ch:-.18 hd:-.45 sp:-.07;2.8|ua:0 fa:0 ha:0 ch:0 hd:0 sp:0`) },
  // Repousser un spectre : le bras droit tendu tient le symbole, le gauche protège le visage, un pas en avant
  ward_off: { d: 1.7, ev: '.5:ward', k: K(`.4|hp:0,0,0,0,-.05,.08 sp:.12 uaR:-1.55,0,.05 faR:-.05 haR:-.3 uaL:-1.3,-.7,.2 faL:-1.9 hd:.05 thL:-.45 shL:.4;
    1.2|hp:0,0,0,0,-.05,.08 sp:.14 uaR:-1.6,0,.05 faR:-.05 haR:-.3 uaL:-1.3,-.7,.2 faL:-1.9 thL:-.45 shL:.4;1.7|hp:0 sp:0 ${UP} ${LEGS}`) },
  // Sur la glace qui craque : jambes fléchies, bras écartés, le corps qui cherche son équilibre
  balance: { d: 1.6, loop: 1, k: K(`0|hp:0,0,.05,0,-.1 sp:.15,0,-.08 ch:.05,0,-.05 hd:.25 ua:-.2,0,1.25 fa:-.2 th:-.35,0,.12 sh:.6 ft:-.2;
    .8|hp:0,0,-.05,0,-.1 sp:.15,0,.08 ch:.05,0,.05 hd:.25 ua:-.25,0,1.3 fa:-.25 th:-.35,0,.12 sh:.6 ft:-.2`) },
  // Chaparder : la main glisse basse vers la bourse de l'autre, l'œil ailleurs
  filch: { d: 1, ev: '.5:grab', k: '.4|uaR:-.55,-.3,.2 faR:-.3 haR:.3 ch:.08,.12 hd:-.1,-.35;.55|haR:.8;.8|uaR:-.2,-.6,.1 faR:-1.3 haR:.5 ch:0,0 hd:0,-.2;1|uaR:0 faR:0 haR:0 ch:0 hd:0' },
  // S'adosser au mur (Red Dead : les gens s'appuient où ils peuvent) : le dos contre la pierre, un pied à plat contre le mur, bras croisés
  lean_back: { d: 4, loop: 1, k: K(`0|hp:-.05,0,0,0,-.03,-.06 sp:-.1 ch:-.06 hd:.06 thR:-.55,0,.12 shR:1.35 ftR:.25 thL:.05,0,.06 shL:.08 uaL:-.3,-1.1,.12 faL:-1.55 uaR:-.4,-1.2,.12 faR:-1.72;
    2|hp:-.05,0,0,0,-.03,-.06 sp:-.1 ch:-.04 hd:.1,.15 uaL:-.32,-1.1,.12 faL:-1.57 uaR:-.42,-1.2,.12 faR:-1.74`) },
  // L'épaule gauche contre le mur (roulis négatif = vers la gauche du corps), les jambes croisées, l'avant-bras appuyé (miroir : lean_side_r)
  lean_side: { d: 4.4, loop: 1, k: K(`0|hp:0,0,-.06,0,-.02 sp:0,0,-.1 ch:0,0,-.08 hd:.05,0,.12 thR:-.05,-.2,-.2 shR:.1 ftR:.35 thL:0,0,.08 uaL:-.4,0,.75 faL:-1.9 haL:.3 uaR:-.3,-1.1,.12 faR:-1.5;
    2.2|hp:0,0,-.06,0,-.02 sp:0,0,-.11 ch:.02,0,-.09 hd:.08,.1,.12`) },
  lean_side_r: { mir: 'lean_side' },
  // Assis par terre à attendre (npc_wait / wait_anim) : penché en arrière sur les mains, la tête qui suit ce qui passe
  sit_rest: { d: 5, loop: 1, k: K(`0|${SITL} sp:-.22 ch:-.12 hd:.12 ua:.6,0,.28 fa:-.15 ha:.7;
    2.4|sp:-.24 ch:-.12 hd:.16,.35 ua:.6,0,.28 fa:-.15 ha:.7;3.6|sp:-.23 ch:-.11 hd:.1,-.2;5|sp:-.22 ch:-.12 hd:.12,0`) },
  // Assis, les bras autour des genoux, le menton qui tombe un peu : il s'ennuie, il a froid
  sit_hug: { d: 4.4, loop: 1, k: K(`0|${SITL} sp:.32 ch:.3 hd:.18 ua:-.95,-.35,.05 fa:-1.25 ha:.1;
    2.2|sp:.36 ch:.32 hd:.3,.1;4.4|sp:.32 ch:.3 hd:.18,0`) },
  // Accoudé à une barrière, une rambarde, un étal : avant-bras posés devant soi, un pied sur la traverse basse
  lean_rail: { d: 4.2, loop: 1, k: K(`0|hp:.05,0,0,0,-.04,.05 sp:.3 ch:.2 hd:-.25 ua:-1.15,-.45,.1 fa:-1.55 ha:.2 thR:-.85 shR:1.25 ftR:-.2 thL:.08 shL:.05;
    2.1|hp:.05,0,0,0,-.04,.05 sp:.32 ch:.22 hd:-.2,.2 ua:-1.17,-.45,.1 fa:-1.53`) }
};
