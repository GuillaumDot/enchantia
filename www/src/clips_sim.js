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
  // Main en visière (ev .5:look) : regard qui précède, balayage lent de l'horizon
  shade_eyes: { d: 3, ev: '.5:look', k: K(`.2|hd:-.06,.16 ch:-.02 uaR:-.62,-.5,.12 faR:-1.25 haR:.1;.46|uaR:-1.15,-.9,.2 faR:-2.25 haR:.25 ch:-.03 hd:-.1,.26;
    .95|hd:-.11,.22 ch:-.04,.04 haR:.28;1.42|hd:-.1,-.22 ch:-.03,-.07 haR:.2;1.92|hd:-.09,-.16 ch:-.04,-.04;
    2.32|hd:-.08,.12 uaR:-1.12,-.88,.19 faR:-2.2 haR:.22 ch:-.02;2.66|uaR:-.48,-.38,.09 faR:-.95 haR:.08 hd:-.02,.04;3|uaR:0 faR:0 haR:0 ch:0 hd:0`) },
  // Mains en porte-voix (ev .55:cry) : inspiration, buste cambré à l'appel, souffle qui retombe
  call_out: { d: 1.8, ev: '.55:cry', k: K(`.2|sp:-.02 ch:-.06 hd:-.1 ua:-.7,-.48,.22 fa:-1.25 ha:.1;.42|ua:-1.26,-.85,.36 fa:-2.18 ha:.22 ch:-.15 hd:-.24 sp:-.05;
    .62|ua:-1.3,-.85,.38 fa:-2.14 ha:.26 ch:-.21 hd:-.33 sp:-.08;1.02|ua:-1.28,-.85,.36 fa:-2.18 ha:.18 ch:-.18 hd:-.28 sp:-.06;
    1.28|ua:-1.18,-.8,.32 fa:-2.1 ha:.14 ch:-.12 hd:-.18 sp:-.03;1.56|ua:-.48,-.32,.14 fa:-.9 ha:.05 ch:-.04 hd:-.05 sp:0;1.8|ua:0 fa:0 ha:0 ch:0 hd:0 sp:0`) },
  // « Halte ! » (ev .35:halt) : bras ferme à .35, tension contenue et souffle dans la tenue
  halt: { d: 1.6, ev: '.35:halt', k: K(`.16|ch:-.03 hd:-.05 uaR:-.85,.12,.08 faR:-.35 haR:-.5;.32|uaR:-1.5,.2,.12 faR:-.1 haR:-1.2 ch:-.05 hd:-.08;
    .64|uaR:-1.52,.21,.13 faR:-.08 haR:-1.24 ch:-.07 hd:-.1;1.06|uaR:-1.48,.19,.11 faR:-.13 haR:-1.16 ch:-.04 hd:-.07;
    1.34|uaR:-.68,.08,.06 faR:-.3 haR:-.42 ch:-.01 hd:-.02;1.6|uaR:0 faR:0 haR:0 ch:0 hd:0`) },
  // Poing levé secoué : buste qui part d'abord, trois secousses vives du poignet et du coude
  fist_shake: { d: 1.5, k: K(`.14|ch:.05 hd:-.08 uaR:-1.2,.18,.25 faR:-.9 haR:.16;.26|uaR:-2.2,.3,.4 faR:-1.3 haR:.32 ch:.09 hd:-.13;
    .46|faR:-1.64 haR:.42 ch:.11;.66|faR:-1.18 haR:.14 ch:.07 hd:-.1;.86|faR:-1.64 haR:.4 ch:.11 hd:-.14;
    1.08|faR:-1.28 haR:.22 ch:.06 hd:-.08;1.3|uaR:-.9,.12,.16 faR:-.6 haR:.08 ch:.02 hd:-.03;1.5|uaR:0 faR:0 haR:0 ch:0 hd:0`) },
  // Apaiser des deux mains : paumes vers le sol, deux descentes lentes et asymétriques
  calm_hands: { d: 1.9, k: K(`.18|hd:.04 ch:.02 uaR:-.52,.14,.22 uaL:-.44,.12,.18 fa:-.45 ha:-.28;.34|ua:-.86,.2,.35 fa:-.6 ha:-.52 ch:.05 hd:.06;
    .78|ua:-.64,.2,.31 fa:-.44 ha:-.32 ch:.03 hd:.04;1.18|uaL:-.84,.2,.34 uaR:-.88,.21,.36 fa:-.62 ha:-.54 ch:.05 hd:.06;
    1.56|ua:-.62,.18,.3 fa:-.42 ha:-.28 ch:.02 hd:.03;1.9|ua:0 fa:0 ha:0 ch:0 hd:0`) },
  // Implorer à genoux (boucle 2,4 s) : souffle implorant, mains qui montent et redescendent
  beg_mercy: { d: 2.4, loop: 1, k: K(`0|${KNEE2} sp:.2 ch:.12 hd:-.25 ua:-1.3,-.7,.05 fa:-1.5 ha:-.2;
    .55|sp:.23 ch:.14 hd:-.22 ua:-1.36,-.7,.05 fa:-1.46 ha:-.32;1.15|sp:.27 ch:.17 hd:-.17 ua:-1.42,-.7,.05 fa:-1.38 ha:-.14;
    1.7|sp:.24 ch:.14 hd:-.21 ua:-1.35,-.7,.05 fa:-1.46 ha:-.28;2.1|sp:.21 ch:.13 hd:-.24 ua:-1.31,-.7,.05 fa:-1.49 ha:-.18`) },
  // Étreinte : buste qui avance sans glisser les pieds (jambes < 0.42), bras qui serrent puis relâchent
  hug: { d: 2.4, k: K(`.22|hd:.08,.3 ch:.08 sp:.08 th:-.06 sh:.12 ft:-.06 ua:-.55,-.32,.14 fa:-.45 ha:.08;
    .44|hp:0,0,0,0,-.012,.014 sp:.14 ch:.14 hd:.1,.4 ua:-1.4,-.9,.25 fa:-1.18 th:-.1 sh:.2 ft:-.1;
    .58|fa:-1.3 ha:.24;1.08|hp:0,0,0,0,-.014,.016 sp:.16 ch:.18 hd:.12,.42 ua:-1.35,-1.06,.2 fa:-1.48 ha:.32 th:-.11 sh:.22 ft:-.11;
    1.68|hp:0,0,0,0,-.01,.012 sp:.12 ch:.12 hd:.08,.34 ua:-1.4,-.9,.25 fa:-1.22 ha:.16 th:-.09 sh:.18 ft:-.09;
    2.06|hp:0,0,0,0,-.004,.004 sp:.04 ch:.04 hd:.03,.12 ua:-.55,-.35,.1 fa:-.48 ha:.05 th:-.03 sh:.06 ft:-.03;2.4|${UP} ${LEGS}`) },
  // Toper (ev .4:grab) : prise exacte à .4, deux secousses franches du poignet et du coude
  handshake: { d: 1.6, ev: '.4:grab', k: K(`.2|ch:.03 hd:.05 uaR:-.58,-.08,.06 faR:-.38 haR:0,0,-.08;.4|uaR:-.95,-.15,.08 faR:-.55 haR:0,0,-.2 ch:.05 hd:.08;
    .6|uaR:-.78,-.15,.08 faR:-.48 haR:.12,0,-.16 ch:.06 hd:.1;.82|uaR:-1.04,-.15,.08 faR:-.62 haR:-.12,0,-.24 ch:.04 hd:.06;
    1.04|uaR:-.84,-.15,.08 faR:-.5 haR:.1,0,-.16 ch:.05 hd:.08;1.32|uaR:-.38,-.06,.04 faR:-.24 haR:0,0,-.06 ch:.02 hd:.03;1.6|uaR:0 faR:0 haR:0 ch:0 hd:0`) },
  // Bercer un nourrisson (boucle 2,6 s) : balancement doux du buste et des poignets, regard tendre
  cradle: { d: 2.6, loop: 1, k: K(`0|uaL:-.55,-.75,.1 faL:-1.65 haL:.12 uaR:-.5,-.95,.1 faR:-1.4 haR:.14 ch:.06,.06 hd:.35,.1;
    .65|uaL:-.58,-.79,.1 faL:-1.63 haL:.2 uaR:-.53,-.97,.1 faR:-1.38 haR:.06 ch:.07,0 hd:.36,.03;
    1.3|uaL:-.6,-.82,.1 faL:-1.6 haL:.08 uaR:-.55,-.98,.1 faR:-1.42 haR:.22 ch:.06,-.06 hd:.38,-.05;
    1.95|uaL:-.57,-.78,.1 faL:-1.64 haL:.18 uaR:-.52,-.96,.1 faR:-1.4 haR:.1 ch:.05,0 hd:.36,.02;
    2.3|uaL:-.56,-.76,.1 faL:-1.65 haL:.14 uaR:-.51,-.95,.1 faR:-1.4 haR:.12 ch:.06,.04 hd:.35,.08`) },
  // Pleurer debout (boucle 1,6 s) : sanglots irréguliers, poignets crispés devant le visage
  weep: { d: 1.6, loop: 1, k: K(`0|ua:-1.05,-.55,.05 fa:-2.45 ha:.3 ch:.25 hd:.35 sp:.08;.35|ch:.32 hd:.41 sp:.1 ua:-1.1,-.55,.07 ha:.38;
    .68|ch:.24 hd:.34 sp:.07 ha:.22;1|ch:.31 hd:.41 sp:.1 ua:-1.09,-.55,.06 ha:.36;1.32|ch:.26 hd:.36 sp:.08 ha:.26`) },
  // Triompher : poing tiré avec élan, deuxième impulsion brève, relâchement fier
  fist_pump: { d: 1.3, k: K(`.18|uaR:-1.2,.2,.3 faR:-1.9 haR:.32 ch:-.06 hd:-.04;.38|uaR:-.4,.1,.25 faR:-2.12 haR:.14 ch:.09 hd:.09;
    .56|uaR:-.62,.1,.25 faR:-1.98 haR:.3 ch:.04 hd:.04;.76|uaR:-.34,.1,.25 faR:-2.16 haR:.16 ch:.07 hd:.08;
    1.04|uaR:-.18,.04,.1 faR:-.95 haR:.06 ch:.02 hd:.02;1.3|uaR:0 faR:0 haR:0 ch:0 hd:0`) },
  // Brandir une arme nommée (ev .7:raise) : montée ample jusqu'à -2.95, regard qui suit, tenue fière
  raise_blade: { d: 2.4, ev: '.7:raise', k: K(`.32|uaR:-1.55,0,.28 faR:-1.22 haR:.1 ch:-.05 hd:-.14;.72|uaR:-2.95,0,.2 faR:-.15 haR:.22 ch:-.15 hd:-.45 sp:-.06;
    1.22|uaR:-2.94,0,.22 faR:-.17 haR:.28 ch:-.17 hd:-.48 sp:-.07;1.72|uaR:-2.88,0,.2 faR:-.22 haR:.18 ch:-.13 hd:-.4 sp:-.05;
    2.08|uaR:-1.3,0,.16 faR:-.55 haR:.06 ch:-.04 hd:-.12 sp:-.01;2.4|uaR:0 faR:0 haR:0 ch:0 hd:0 sp:0`) },
  // Se protéger la tête accroupi (boucle 1,4 s) : frisson et bras qui se resserrent
  cover_head: { d: 1.4, loop: 1, k: K(`0|hp:0,0,0,0,-.38,-.1 sp:.55 ch:.25 hd:.35 th:-1.3,0,.2 sh:1.95 ft:-.6 ua:-2.1,-.6,.2 fa:-2.05 ha:.2;
    .35|hp:0,0,0,0,-.39,-.1 sp:.57 ch:.26 hd:.37 ua:-2.07,-.6,.21 fa:-2.08 ha:.28;
    .7|hp:0,0,0,0,-.4,-.1 sp:.59 ch:.28 hd:.39 ua:-2.04,-.6,.22 fa:-2.12 ha:.16;
    1.05|hp:0,0,0,0,-.39,-.1 sp:.56 ch:.26 hd:.36 ua:-2.08,-.6,.21 fa:-2.07 ha:.26;
    1.24|hp:0,0,0,0,-.38,-.1 sp:.55 ch:.25 hd:.35 ha:.22`) },
  // Sursaut : recul vif du buste et des bras sur genoux souples (pieds tenus, jambes < 0.42)
  startle: { d: 1, k: K(`0|thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0;.03|thL:-.17 shL:.39 ftL:-.21 thR:-.04 shR:.07;.07|thL:-.07 shL:.36 ftL:-.26;.1|thL:.15 shL:.07;.12|hp:-.04,0,0,0,.018,-.018 sp:-.2 ch:-.26 hd:-.32 ua:-.65,.35,.22 fa:-1 ha:-.15;.13|thL:.15 ftL:0 ftR:.12;.24|ua:-1.2,.6,.4 fa:-1.9 ha:-.42 sp:-.18 ch:-.22 hd:-.26;.37|ftL:-.09;.4|thR:-.03;.43|ftR:0;.46|hp:-.02,0,0,0,.002,-.012 sp:-.1 ch:-.12 hd:-.12 ua:-.88,.48,.34 fa:-1.55 ha:-.18;.5|ftL:-.11;.53|ftL:-.17;.57|thL:.15 shL:.07;.6|thL:.07 shL:.2;.63|thL:0 ftL:-.27;.67|shL:.31;.73|thL:-.09 shL:.25 thR:-.05 ftR:.08;.74|hp:0,0,0,0,.015,-.005 sp:-.03 ch:-.04 hd:-.04 ua:-.35,.2,.14 fa:-.65 ha:-.06;.77|ftL:-.08;.8|thL:-.04 shL:.07;.83|ftL:.05;.93|ftL:-.01 shR:.07;.97|thL:-.04 shL:.07 thR:-.04 shR:.07 ftR:-.03;1|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 ha:0 thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0`) },
  // Cracher par terre (ev .45:spit) : armé en arrière puis coup de tête net vers le sol
  spit: { d: 1.1, ev: '.45:spit', k: '.16|hd:-.1,.18 ch:-.03,.08;.3|hd:-.22,.32 ch:-.07,.16;.45|hd:.26,.36 ch:.13,.21;.64|hd:.12,.26 ch:.04,.14;.86|hd:.03,.1 ch:0,.04;1.1|hd:0 ch:0' },
  // Jauger l'adversaire : buste de biais (pieds fixes < 3 cm, jambes < 0.42), poignets en garde basse
  size_up: { d: 2.4, k: K(`0|thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0;.03|thL:-.04 shL:.07 ftL:-.03 thR:-.04 shR:.07 ftR:-.03;.07|thR:-.04 shR:.07 ftR:-.03;.1|thR:-.13 shR:.26 ftR:-.13;.17|thR:-.17,.01 ftR:-.22,0,.01;.2|shR:.41;.24|hd:.04,.12,-.08 ch:-.02,-.1 uaL:-.1,0,.08 faL:-.35 haL:.1 uaR:-.06,0,.08 faR:-.25 haR:-.08;.27|thR:-.03,.08,-.03 shR:.34 ftR:-.31,.04,.03;.3|shR:.22;.33|thR:.17,.12,-.05 shR:.07 ftR:-.22,.06,.03;.4|thR:.19,.14,-.06 ftR:-.14,.07,.02;.43|thL:-.05,.03,-.01 ftR:-.09,.07,.02;.52|hp:0,-.04,0,.01,.004,-.018 sp:-.04,-.24 ch:-.04,-.2 hd:.06,.24,-.11 uaL:-.16,0,.11 faL:-.62 haL:.22 uaR:-.12,0,.13 faR:-.42 haR:-.16;.53|ftL:.02,.01,.01;.67|shL:.07;1.1|hp:0,-.04,0,.01,0,-.02 sp:-.05,-.26 ch:-.05,-.22 hd:.09,.28,-.13 haL:.14 haR:-.22;1.17|ftL:-.01,.01,.01;1.23|ftR:-.11,.07,.02;1.3|thR:.19,.13,-.06 ftR:-.2,.07,.03;1.37|thR:.17,.13,-.05 shR:.07;1.4|thR:.1,.13,-.04 shR:.2;1.43|ftR:-.3,.07,.03;1.47|shR:.26;1.5|thR:.02,.13,-.03 ftR:-.25,.06,.02;1.57|thL:-.06,.03,-.01 thR:.07,.13,-.03 shR:.07;1.6|ftR:-.07,.07,.02;1.62|hp:0,-.04,0,.01,.006,-.018 sp:-.04,-.22 ch:-.04,-.22 hd:.08,.26,-.12 uaL:-.15,0,.1 faL:-.58 haL:.2 uaR:-.1,0,.12 faR:-.4 haR:-.12;1.8|ftR:-.05,.07,.02;1.83|ftR:-.11,.07,.02;1.87|thR:.08,.14,-.04 shR:.07;1.93|thR:-.02,.11,-.03 shR:.23;1.97|ftR:-.22,.04,.02;2|ftL:.06 shR:.29;2.03|thR:-.1,.04,-.01;2.04|hp:0,-.01,0,0,.012,-.006 sp:-.01,-.08 ch:-.01,-.08 hd:.03,.08,-.04 ua:-.05,0,.04 fa:-.2 ha:0;2.07|thR:-.1,.02,-.01 shR:.23 ftR:-.13,.01,.01;2.13|thR:-.04 shR:.07;2.17|ftR:.03;2.33|ftR:-.02;2.37|thL:-.04 shL:.07 ftL:-.03 thR:-.04 shR:.07;2.4|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 ha:0 thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0`) },
  // Reculer d'un pas mains ouvertes (MOBILE, jambes < 0.42, pieds hors du sol)
  back_off: { d: 1.4, k: K(`.16|sp:-.03 ch:-.04 hd:.02 ua:-.65,.22,.2 fa:-.45 ha:-.55 thL:.15 shL:.16 ftL:-.16;
    .34|hp:0,0,0,0,-.022,-.11 sp:-.06 ch:-.06 hd:.03 ua:-1.06,.35,.3 fa:-.65 ha:-1 thL:.34 shL:.32 ftL:-.32 thR:-.14 shR:.26 ftR:-.14;
    .78|hp:0,0,0,0,-.018,-.18 sp:-.05 ch:-.05 ua:-1,.35,.3 fa:-.6 ha:-.96 thL:.12 shL:.22 ftL:-.18 thR:-.06 shR:.14 ftR:-.1;
    1.1|hp:0,0,0,0,-.008,-.07 sp:-.02 ch:-.02 ua:-.45,.16,.14 fa:-.28 ha:-.42 thL:.04 shL:.08 ftL:-.06 thR:-.02 shR:.05 ftR:-.04;1.4|${UP} ${LEGS}`) },
  // Chuchoter : buste penché, main en écran devant la bouche, regard furtif
  whisper: { d: 2.2, k: K(`.18|sp:.08,0,.07 ch:.07,0,.07 hd:.06,-.16,.06;.34|sp:.12,0,.1 ch:.1,0,.1 hd:.1,-.3,.1 uaR:-.52,-.38,.08 faR:-1.45 haR:.16;
    .52|uaR:-.85,-.6,.1 faR:-2.36 haR:.32;1.04|sp:.14,0,.11 ch:.13,0,.11 hd:.13,-.32,.12 uaR:-.87,-.62,.1 faR:-2.38 haR:.24;
    1.62|sp:.12,0,.1 ch:.11,0,.1 hd:.11,-.28,.11 uaR:-.84,-.58,.1 faR:-2.32 haR:.3;
    1.94|sp:.04,0,.03 ch:.04,0,.03 hd:.04,-.1,.04 uaR:-.34,-.24,.04 faR:-.95 haR:.1;2.2|sp:0 ch:0 hd:0 uaR:0 faR:0 haR:0`) },
  // Rengainer (ev .6:sheathe) : arc propre jusqu'au fourreau à .6, poussée du poignet
  sheathe: { d: 1, ev: '.6:sheathe', k: K(`.16|ch:0,-.08 hd:.06,-.06 uaR:-.8,-.18,.2 faR:-.45 haR:.1;.32|uaR:-1.3,-.3,.3 faR:-.6 haR:.2 ch:0,-.16 hd:.1,-.12;
    .6|uaR:-.35,-1.1,.05 faR:-1.45 haR:.24 ch:.05,.25 hd:.25,.2;.76|uaR:-.38,-1.08,.05 faR:-1.4 haR:-.12 ch:.05,.22 hd:.22,.18;
    .9|uaR:-.16,-.45,.02 faR:-.6 haR:.04 ch:.02,.08 hd:.08,.06;1|uaR:0 faR:0 haR:0 ch:0 hd:0`) },
  // Ajuster son armure ou sa tunique (ev .5:cloth) : tirage sur le col à .5 puis roulé d'épaules
  don_armor: { d: 1.8, ev: '.5:cloth', k: K(`.2|hd:.1 ua:-.6,-.58,.1 fa:-1.4 ha:.16;.38|ua:-.95,-.9,.15 fa:-2.2 ha:.3 hd:.15 ch:-.02;
    .6|ua:-1,-.85,.2 fa:-2.1 ha:.24 ch:-.06 hd:.12;.92|ua:-.2,0,.35 fa:-.5 ha:-.14 ch:.05,0,.07 hd:.04;
    1.24|ua:-.2,0,.35 fa:-.5 ha:.14 ch:.05,0,-.07 hd:.02;1.54|ua:-.08,0,.14 fa:-.22 ha:.04 ch:.02 hd:0;1.8|ua:0 fa:0 ha:0 hd:0 ch:0`) },
  // Mains liées dans le dos (boucle 3 s) : souffle pesant, tête basse qui bouge, poignets qui tirent
  bound: { d: 3, loop: 1, k: K(`0|ua:.45,-.55,.12 fa:-.85 ha:.2 ch:.1 hd:.3;.65|ua:.47,-.55,.13 fa:-.88 ha:.28 ch:.12 hd:.34,.04;
    1.35|ua:.46,-.56,.12 fa:-.86 ha:.14 ch:.09 hd:.32,-.02;2|ua:.48,-.55,.13 fa:-.89 ha:.26 ch:.13 hd:.35,-.05;
    2.55|ua:.45,-.55,.12 fa:-.86 ha:.18 ch:.11 hd:.31,.02`) },
  // Demander en mariage (boucle 3 s) : un genou à terre, souffle ému, main offerte qui palpite
  propose: { d: 3, loop: 1, k: K(`0|${KNEE1} sp:.1 ch:.05 hd:-.15 uaR:-1.2,.6,.1 faR:-.45 haR:-.35 uaL:-.4,-.6,.05 faL:-1.4 haL:.08;
    .65|sp:.12 ch:.07 hd:-.19 uaR:-1.24,.6,.1 faR:-.42 haR:-.42 haL:.14;1.35|sp:.13 ch:.06 hd:-.22 uaR:-1.26,.6,.1 faR:-.39 haR:-.3 haL:.06;
    2.05|sp:.11 ch:.04 hd:-.18 uaR:-1.22,.6,.1 faR:-.44 haR:-.4 haL:.12;2.55|sp:.1 ch:.05 hd:-.16 uaR:-1.2,.6,.1 faR:-.46 haR:-.34`) },
  // S'étonner : sursaut du buste puis mains à la bouche, souffle puis redescente
  gasp: { d: 1.5, k: K(`.14|sp:-.05 ch:-.13 hd:-.14 ua:-.55,-.24,.05 fa:-1.2 ha:.1;.28|ua:-1.15,-.5,.05 fa:-2.6 ha:.32 ch:-.12 hd:-.12 sp:-.05;
    .66|ua:-1.14,-.5,.05 fa:-2.58 ha:.24 ch:-.09 hd:-.09 sp:-.04;1.02|ua:-1.1,-.5,.05 fa:-2.52 ha:.28 ch:-.07 hd:-.06 sp:-.03;
    1.28|ua:-.48,-.22,.03 fa:-1.1 ha:.1 ch:-.02 hd:-.02 sp:-.01;1.5|ua:0 fa:0 ha:0 ch:0 hd:0 sp:0`) },
  // Trébucher (MOBILE) : pas de rattrapage sans enfoncer le pied, bras qui moulinent avec poignets souples
  stumble: { d: 1.15, k: K(`.16|hp:.15,.2,0,0,-.02,.12 sp:.25,.15 ch:.15 hd:-.25 uaL:-1.2,0,.9 faL:-.4 haL:.28 uaR:-.3,0,1.1 faR:-.3 haR:-.22 thL:-.75 shL:.75 ftL:-.28 thR:.15 shR:.35 ftR:-.38;
    .4|hp:.08,.1,0,0,-.035,.16 sp:.15 ch:.05 hd:-.15 uaL:-.4,0,1.2 faL:-.6 haL:-.26 uaR:-1.4,0,.8 faR:-.5 haR:.3 thL:-.48 shL:.86 ftL:-.44 thR:.05 shR:.38 ftR:-.34;
    .66|hp:0,0,0,0,-.02,.08 sp:.06 ch:.02 hd:-.05 uaL:-.22,0,.52 faL:-.25 haL:.12 uaR:-.42,0,.42 faR:-.25 haR:-.12 thL:-.22 shL:.42 ftL:-.24 thR:-.06 shR:.18 ftR:-.14;
    .9|hp:0,0,0,0,-.008,.02 sp:.02 uaL:-.08,0,.18 uaR:-.14,0,.14 ha:0 thL:-.08 shL:.16 ftL:-.1 thR:-.02 shR:.06 ftR:-.05;1.15|${UP} ${LEGS}`) },
  // Moulinet de lame (ev .6:swish) : passage exact à .6, poignet vif et buste qui accompagne
  flourish: { d: 1.3, ev: '.6:swish', k: K(`.2|uaR:-1.3,0,.6 faR:-.8 haR:0,0,.8 ch:0,-.15 hd:0,-.06;.4|uaR:-1.5,.6,.9 faR:-.4 haR:0,0,-.8 ch:0,-.3 hd:0,-.1;
    .6|uaR:-.9,1.1,1.2 faR:-1.3 haR:0,0,.9 ch:0,.1 hd:0,.06;.86|uaR:-.4,-.4,.3 faR:-1.6 haR:.22 ch:0,.2 hd:0,-.1;
    1.1|uaR:-.18,-.18,.12 faR:-.7 haR:.08 ch:0,.08 hd:0,-.04;1.3|uaR:0 faR:0 haR:0 ch:0 hd:0`) },
  // Invoquer (ev 1.1:invoke) : montée ample jusqu'à -2.6, paumes au ciel, tête renversée
  invoke: { d: 2.8, ev: '1.1:invoke', k: K(`.48|ua:-1.88,.6,.6 fa:-.42 ha:-.28 ch:-.1 hd:-.24 sp:-.03;1.1|ua:-2.6,.6,.55 fa:-.25 ha:-.32 ch:-.2 hd:-.5 sp:-.08;
    1.58|ua:-2.58,.62,.58 fa:-.28 ha:-.4 ch:-.22 hd:-.52 sp:-.09;2.02|ua:-2.54,.6,.55 fa:-.32 ha:-.26 ch:-.17 hd:-.44 sp:-.06;
    2.44|ua:-1.15,.28,.28 fa:-.28 ha:-.1 ch:-.06 hd:-.16 sp:-.02;2.8|ua:0 fa:0 ha:0 ch:0 hd:0 sp:0`) },
  // Repousser un spectre (ev .5:ward) : pieds tenus sans glisser, bras droit tendu exact à .5, bouclier gauche
  ward_off: { d: 1.7, ev: '.5:ward', k: K(`0|thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0;.03|thL:-.04 shL:.08 ftL:-.04 thR:-.04 shR:.08;.07|thL:-.4 shL:.78 ftL:-.19 shR:.18;.1|thR:-.12 ftR:-.15;.13|ftL:-.09 shR:.36;.17|thL:-.73 shL:1.19 ftL:-.1;.18|sp:.1 ch:.04 hd:.05 uaR:-.8,0,.06 faR:-.25 haR:-.12 uaL:-.5,-.25,.1 faL:-.8 haL:.06;.23|thL:-.69 shL:.99 ftL:-.3;.27|thL:-.71 shL:.92 shR:.64;.3|thL:-.69 shL:.83 thR:-.27;.33|thL:-.64 shL:.7 shR:.73 ftR:-.44;.37|thL:-.55 shL:.53 ftL:.01;.4|shL:.57 shR:.78;.42|hp:0,0,0,0,-.07,.06 sp:.14 ch:.04 uaR:-1.55,0,.05 faR:-.05 haR:-.32 uaL:-1.1,-.55,.16 faL:-1.55 haL:.12 hd:.05;.53|thL:-.58 shL:.6 ftL:-.02;.54|uaL:-1.3,-.7,.2 faL:-1.9 haL:.2;.87|thR:-.32 shR:.81 ftR:-.5;.88|hp:0,0,0,0,-.075,.06 sp:.16 ch:.05 uaR:-1.6,0,.05 faR:-.04 haR:-.38 uaL:-1.32,-.72,.22 faL:-1.94 haL:.24 hd:.06;.93|thL:-.59;.97|shL:.61;1.07|ftL:-.02;1.17|thL:-.56 shL:.57;1.22|hp:0,0,0,0,-.065,.06 sp:.13 ch:.03 uaR:-1.56,0,.05 faR:-.06 haR:-.28 uaL:-1.28,-.68,.2 faL:-1.88 haL:.14 hd:.04;1.23|shL:.52;1.27|thL:-.52 shL:.48 ftL:.04 shR:.72;1.3|thL:-.72 shL:.79 ftR:-.41;1.33|ftL:.22;1.37|thL:-.88 shL:1.01 ftL:.26 shR:.6;1.4|thR:-.24;1.43|thL:-.81 shL:1.09 ftL:.02 shR:.49 ftR:-.27;1.47|thL:-.64 shL:.97 ftL:-.29;1.48|hp:0,0,0,0,-.02,.006 sp:.05 uaR:-.68,0,.03 faR:-.15 haR:-.1 uaL:-.55,-.3,.1 faL:-.85 haL:.06 hd:.02;1.53|ftL:-.38;1.57|thL:-.37 shL:.72 thR:-.13 shR:.27 ftR:-.14;1.6|thL:-.26 shL:.53 ftL:-.27;1.63|thL:-.06 shL:.13 ftL:-.07 shR:.13;1.67|thL:-.04 shL:.07 ftL:-.04 thR:-.04 shR:.07;1.7|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 ha:0 thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0`) },
  // Équilibre sur la glace (boucle 1,6 s) : genoux fléchis sans enfoncer le pied, bras balanciers et poignets souples
  balance: { d: 1.6, loop: 1, k: K(`0|hp:0,0,.015,0,-.055 sp:.15,0,-.1 ch:.05,0,-.08 hd:.25 uaL:-.2,0,1.25 uaR:-.24,0,1.28 fa:-.22 haL:.22 haR:-.16 th:-.3,0,.04 sh:.58 ft:-.28;
    .4|hp:0,0,0,0,-.055 sp:.14,0,0 ch:.05,0,0 hd:.24 ua:-.22,0,1.18 fa:-.25 haL:-.1 haR:.12 th:-.3,0,.04 sh:.58 ft:-.28;
    .8|hp:0,0,-.015,0,-.055 sp:.15,0,.1 ch:.05,0,.08 hd:.25 uaL:-.26,0,1.3 uaR:-.2,0,1.24 fa:-.24 haL:-.2 haR:.22 th:-.3,0,.04 sh:.58 ft:-.28;
    1.2|hp:0,0,0,0,-.055 sp:.14,0,0 ch:.05,0,0 hd:.24 ua:-.22,0,1.18 fa:-.25 haL:.12 haR:-.1 th:-.3,0,.04 sh:.58 ft:-.28;
    1.44|hp:0,0,.01,0,-.055 sp:.15,0,-.06 ch:.05,0,-.05 hd:.25 haL:.18 haR:-.14 th:-.3,0,.04 sh:.58 ft:-.28`) },
  // Chaparder (ev .5:grab) : regard détourné, main basse qui saisit à .5 et rentre vite
  filch: { d: 1, ev: '.5:grab', k: '.2|hd:-.08,-.28 ch:.04,.08 uaR:-.34,-.18,.14 faR:-.2 haR:.14;.4|uaR:-.55,-.3,.2 faR:-.3 haR:.34 ch:.08,.12 hd:-.1,-.35;.55|uaR:-.55,-.3,.2 faR:-.32 haR:.82;.8|uaR:-.2,-.6,.1 faR:-1.3 haR:.48 ch:0,0 hd:0,-.2;1|uaR:0 faR:0 haR:0 ch:0 hd:0' },
  // Adossé au mur (boucle 4 s) : jambe d'appui fléchie sans enfoncer le pied, respiration, regard
  lean_back: { d: 4, loop: 1, k: K(`0|hp:-.04,0,0,0,-.028,-.04 sp:-.1 ch:-.06 hd:.06 thR:-.55,0,.12 shR:1.35 ftR:.25 thL:-.14,0,.05 shL:.28 ftL:-.14 uaL:-.3,-1.1,.12 faL:-1.55 haL:.1 uaR:-.4,-1.2,.12 faR:-1.72 haR:-.08;
    .95|ch:-.03 hd:.08,.08 haL:.2 haR:-.16;1.95|ch:-.04 hd:.1,.16 uaL:-.33,-1.1,.12 faL:-1.58 haL:.06 uaR:-.43,-1.2,.12 faR:-1.75 haR:.14;
    2.95|ch:-.07 hd:.08,.04 haL:.18 haR:-.14;3.55|ch:-.05 hd:.06,-.04 haL:.12 haR:-.06`) },
  // Épaule gauche au mur (boucle 4,4 s) : pieds hors du sol, souffle, regard qui passe (miroir lean_side_r intact)
  lean_side: { d: 4.4, loop: 1, k: K(`0|hp:0,0,-.04,0,-.016 sp:0,0,-.1 ch:0,0,-.08 hd:.05,0,.12 thR:-.14,-.18,-.16 shR:.3 ftR:-.08 thL:-.12,0,.05 shL:.24 ftL:-.12 uaL:-.4,0,.75 faL:-1.9 haL:.3 uaR:-.3,-1.1,.12 faR:-1.5 haR:-.08;
    1.1|ch:.02,0,-.06 hd:.07,.06,.12 haL:.22 haR:.14;2.2|sp:0,0,-.11 ch:.03,0,-.09 hd:.09,.12,.12 uaR:-.32,-1.1,.12 faR:-1.53 haL:.34 haR:-.12;
    3.2|ch:0,0,-.07 hd:.06,.04,.11 haL:.24 haR:.12;3.9|ch:.01,0,-.08 hd:.05,-.02,.12 haL:.28 haR:-.06`) },
  lean_side_r: { mir: 'lean_side' },
  // Assis au sol penché en arrière (boucle 5 s) : souffle calme, tête qui suit les passants, poignets souples
  sit_rest: { d: 5, loop: 1, k: K(`0|${SITL} sp:-.22 ch:-.12 hd:.12 ua:.6,0,.28 fa:-.15 ha:.7;
    1.15|sp:-.24 ch:-.1 hd:.14,.18 haL:.64 haR:.74;2.35|sp:-.25 ch:-.13 hd:.17,.36 ua:.61,0,.29 fa:-.16 haL:.74 haR:.64;
    3.55|sp:-.23 ch:-.11 hd:.1,-.22 haL:.66 haR:.72;4.35|sp:-.21 ch:-.12 hd:.11,-.08 ha:.68`) },
  // Assis genoux serrés (boucle 4,4 s) : souffle profond, menton qui tombe, poignets qui se resserrent
  sit_hug: { d: 4.4, loop: 1, k: K(`0|${SITL} sp:.32 ch:.3 hd:.18 ua:-.95,-.35,.05 fa:-1.25 ha:.1;
    1.05|sp:.35 ch:.33 hd:.25,.05 ua:-.97,-.35,.05 fa:-1.28 ha:.24;2.15|sp:.37 ch:.31 hd:.31,.11 ha:.12;
    3.2|sp:.34 ch:.28 hd:.24,-.04 ua:-.94,-.35,.05 fa:-1.24 ha:.22;3.85|sp:.32 ch:.3 hd:.2,-.02 ha:.14`) },
  // Accoudé à une rambarde (boucle 4,2 s) : jambe d'appui fléchie à plat, souffle et regard autour
  lean_rail: { d: 4.2, loop: 1, k: K(`0|hp:.04,0,0,0,-.032,.03 sp:.3 ch:.2 hd:-.25 ua:-1.15,-.45,.1 fa:-1.55 ha:.2 thR:-.85 shR:1.25 ftR:-.2 thL:-.18 shL:.36 ftL:-.18;
    1.05|sp:.32 ch:.23 hd:-.22,.12 haL:.28 haR:.14;2.1|sp:.33 ch:.21 hd:-.19,.22 ua:-1.18,-.45,.1 fa:-1.52 haL:.14 haR:.28;
    3.1|sp:.31 ch:.19 hd:-.22,-.08 haL:.26 haR:.16;3.7|sp:.3 ch:.2 hd:-.24,-.04 ha:.22`) }
};
