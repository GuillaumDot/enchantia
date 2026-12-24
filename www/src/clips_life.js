// www/src/clips_life.js — Gestes de la vie de tous les jours (format : anim_lib.js) : saluer, manger, boire, dormir au lit, prier,
// pleurer un mort, se réchauffer, s'étirer, réfléchir… Un geste qui ne cite ni bassin ni jambes ne prend que le haut du corps : il se
// joue debout, assis ou en marchant. Les tenues assises ou à genoux reprennent la pose exacte des clips du modèle (clips_move.js).
import { SIT, CHAIR, KNEE1, KNEE2, BED } from './clips_move.js';
const K = (s) => s.replace(/\n\s*/g, '');
const MOUTH = 'uaR:-1.21,-.23,-.71 faR:-2.82 haR:.4', BOWL = 'uaL:-.25,-.5,.05 faL:-1.5 haL:-.2', LAP = 'uaR:-.3,-.45,.05 faR:-1.45 haR:0';
const SITL = SIT.replace(/ ua:\S+ fa:\S+/, ''), CHL = CHAIR.replace(/ uaL:\S+ faL:\S+ uaR:\S+ faR:\S+/, ''); // jambes et bassin seuls
export const LIFE = {
  // Saluer de la main : tête qui s'incline avant le bras, trois battements souples du poignet
  wave: { d: 1.9, k: K(`.18|hd:.04,0,.06 ch:0,0,-.02 uaR:-.22,.7,.75 faR:-.75 haR:0,0,-.12;.36|uaR:-.35,1.25,1.35 faR:-1.25 haR:0,0,.24 hd:.05,0,.08 ch:0,0,-.04;
    .58|faR:-1.86 haR:0,0,-.28;.81|faR:-1.14 haR:0,0,.28 hd:.03,0,.06;1.04|faR:-1.86 haR:0,0,-.26;1.3|uaR:-.34,1.22,1.32 faR:-1.18 haR:0,0,.2 ch:0,0,-.03;
    1.6|uaR:-.16,.55,.6 faR:-.55 haR:0,0,-.06 hd:.02,0,.02;1.9|uaR:0 faR:0 haR:0 hd:0 ch:0`) },
  // Oui de la tête : petit contre-mouvement puis deux hochements nets
  nod: { d: 0.9, k: '.08|hd:-.04;.2|hd:.31 nk:.06;.42|hd:-.05 nk:-.01;.62|hd:.21 nk:.04;.76|hd:.06 nk:.01;.9|hd:0 nk:0' },
  // Non de la tête : trois balancements amortis
  shake_head: { d: 1.2, k: '.18|hd:.04,.44;.48|hd:.04,-.44;.76|hd:.03,.3;.98|hd:.01,-.14;1.1|hd:0,.04;1.2|hd:0' },
  // S'incliner main sur le cœur : tête en avance, bassin reculé avec pieds tenus (jambes < 0.42), remontée buste puis tête
  bow: { d: 1.7, k: K(`.2|hd:.18 ch:.1 uaR:-.28,-.5,.05 faR:-1.1 haR:.08 uaL:.05,0,.04 faL:-.1 haL:-.06 th:-.1 sh:.18 ft:-.08;
    .52|hp:0,0,0,0,-.02,-.052 sp:.5 ch:.3 uaR:-.56,-.96,.05 faR:-2.06 haR:.22 uaL:.1,0,.08 faL:-.22 haL:-.14 th:-.22 sh:.37 ft:-.14;
    .64|hd:.24;.98|hp:0,0,0,0,-.02,-.052 sp:.48 ch:.28 hd:.22 uaR:-.54,-.94,.05 faR:-2.02 haR:.16 th:-.21 sh:.36 ft:-.14;
    1.34|hp:0,0,0,0,-.006,-.015 sp:.16 ch:.1 hd:.14 uaR:-.22,-.38,.03 faR:-.85 haR:.06 uaL:.04,0,.03 faL:-.08 haL:-.04 th:-.08 sh:.14 ft:-.06;
    1.7|hp:0 sp:0 ch:0 hd:0 uaR:0 faR:0 haR:0 uaL:0 faL:0 haL:0 th:0 sh:0 ft:0`) },
  // Salut martial poing sur la poitrine : claquement net, souffle retenu, relâchement ferme
  salute: { d: 1.3, k: K(`.16|ch:.02 hd:.06 uaR:-.34,-.55,.06 faR:-1.25 haR:.08;.3|uaR:-.56,-.96,.05 faR:-2.08 haR:.24 ch:.06;
    .4|hd:.15;.62|uaR:-.54,-.94,.05 faR:-2.04 haR:.18 ch:.04 hd:.13;.88|uaR:-.56,-.95,.05 faR:-2.06 haR:.22 ch:.05 hd:.14;
    1.1|uaR:-.22,-.38,.03 faR:-.85 haR:.06 ch:.01 hd:.04;1.3|uaR:0 faR:0 haR:0 hd:0 ch:0`) },
  // Hausser les épaules : asymétrie douce, paumes qui s'ouvrent en dernier
  shrug: { d: 1.2, k: K(`.18|hd:.04,0,.1 ch:-.03 uaR:-.12,.52,.2 faR:-.7 haR:-.16 uaL:-.08,.4,.15 faL:-.58 haL:-.1;
    .36|uaR:-.22,.92,.34 faR:-1.18 haR:-.38 uaL:-.18,.86,.3 faL:-1.12 haL:-.32 ch:-.06 hd:.06,0,.14;
    .62|ua:-.19,.88,.31 fa:-1.1 ha:-.34 ch:-.04 hd:.04,0,.11;.82|ua:-.21,.9,.32 fa:-1.14 ha:-.36 ch:-.05 hd:.05,0,.12;
    1.02|ua:-.08,.36,.14 fa:-.48 ha:-.1 ch:-.02 hd:.02,0,.04;1.2|ua:0 fa:0 ha:0 hd:0 ch:0`) },
  // Montrer du doigt : regard d'abord, buste qui pivote, bras tendu et poignet net
  point: { d: 1.6, k: K(`.18|hd:0,-.09 ch:.03,.12 uaR:-.72,.04,.12 faR:-.45 haR:.14;.36|uaR:-1.46,0,.08 faR:-.12 haR:-.18 ch:.06,.23 hd:0,-.11;
    .74|uaR:-1.48,0,.09 faR:-.08 haR:-.22 ch:.07,.24 hd:.01,-.1;1.1|uaR:-1.4,0,.08 faR:-.14 haR:-.12 ch:.05,.2 hd:0,-.08;
    1.36|uaR:-.6,0,.05 faR:-.32 haR:.06 ch:.02,.08 hd:0,-.03;1.6|uaR:0 faR:0 haR:0 ch:0 hd:0`) },
  // « Viens par ici » : deux appels francs du poignet et de l'avant-bras
  beckon: { d: 1.5, k: '.16|uaR:-.52,.5,.1 faR:-.35 haR:-.12;.3|uaR:-.96,.9,.12 faR:-.58 haR:-.34;.54|faR:-1.78 haR:.42;.8|faR:-.62 haR:-.34;1.06|faR:-1.78 haR:.42;1.28|uaR:-.45,.4,.06 faR:-.65 haR:-.06;1.5|uaR:0 faR:0 haR:0' },
  // Applaudir (boucle 0,5 s) : claquement asymétrique avec poignets souples
  clap: { d: 0.5, loop: 1, k: '0|uaL:-.7,-.58,.05 uaR:-.68,-.56,.05 faL:-1.52 faR:-1.48 haL:.18 haR:.18 ch:-.03 hd:-.05;.12|haL:.04 haR:.04;.24|ua:-.7,-.14,.11 fa:-1.42 ha:-.2 ch:0 hd:-.02;.38|ua:-.7,-.36,.08 fa:-1.48 ha:.08 ch:-.02 hd:-.04' },
  // Acclamer bras au ciel : deux élans avec genoux souples (< 0.42) et poignets vifs
  cheer: { d: 1.7, k: K(`.16|hp:0,0,0,0,-.025,0 th:-.16 sh:.28 ft:-.12 ua:-1.3,0,.35 fa:-.9 ha:.18 ch:-.04 hd:-.08;
    .32|ua:-2.76,0,.4 fa:-.28 ha:-.24 ch:-.13 hd:-.22 hp:0,0,0,0,.03,0 th:0 sh:0 ft:0;
    .62|ua:-2.18,0,.5 fa:-1.12 ha:.26 hp:0,0,0,0,-.032,0 th:-.2 sh:.38 ft:-.18 ch:-.04 hd:-.08;
    .92|ua:-2.8,0,.35 fa:-.24 ha:-.28 ch:-.14 hd:-.22 hp:0,0,0,0,.03,0 th:0 sh:0 ft:0;
    1.28|ua:-1.5,0,.38 fa:-.65 ha:.14 ch:-.05 hd:-.08 hp:0,0,0,0,-.012,0 th:-.08 sh:.15 ft:-.07;1.7|ua:0 fa:0 ha:0 ch:0 hd:0 hp:0 th:0 sh:0 ft:0`) },
  // Rire : tête qui bascule, trois secousses de poitrine et main au ventre souple
  laugh: { d: 1.6, k: K(`.16|hd:-.18 ch:-.1 uaR:-.2,-.5,.04 faR:-.95 haR:.14 uaL:-.08,0,.1 faL:-.3 haL:-.1;
    .28|ch:-.18 hd:-.3 uaR:-.3,-.82,.05 faR:-1.52 haR:.24 uaL:-.12,0,.14 faL:-.44 haL:-.18;
    .46|ch:-.08 hd:-.18 haR:.08;.66|ch:-.18 hd:-.31 haR:.26 uaL:-.14,0,.16 faL:-.5 haL:-.22;.86|ch:-.07 hd:-.16 haR:.06;
    1.08|ch:-.15 hd:-.25 uaR:-.3,-.8,.05 faR:-1.48 haR:.2 uaL:-.1,0,.12 faL:-.38 haL:-.12;
    1.34|ch:-.05 hd:-.09 uaR:-.12,-.32,.03 faR:-.6 haR:.06 uaL:-.04,0,.05 faL:-.15 haL:-.04;1.6|ch:0 hd:0 uaR:0 faR:0 haR:0 uaL:0 faL:0 haL:0`) },
  // Bâiller et s'étirer : main devant la bouche, bras gauche qui s'ouvre progressivement
  yawn: { d: 2.7, k: K(`.36|hd:-.16 ch:-.06 uaR:-.68,-.14,-.38 faR:-1.5 haR:.16 uaL:-.2,0,.6 faL:-.4 haL:-.1;
    .72|${MOUTH.replace('-2.82', '-2.6')} uaL:-.4,0,1.2 faL:-.52 haL:-.22 ch:-.14 hd:-.32;
    1.22|uaL:-.55,0,1.38 faL:-.26 haL:-.32 ch:-.19 hd:-.38;1.64|${MOUTH.replace('-2.82', '-2.6')} uaL:-.6,0,1.46 faL:-.15 haL:-.24 ch:-.21 hd:-.41;
    2.18|uaR:-.5,-.1,-.28 faR:-1.1 haR:.1 uaL:-.25,0,.65 faL:-.28 haL:-.08 ch:-.08 hd:-.14;2.7|uaR:0 faR:0 haR:0 uaL:0 faL:0 haL:0 ch:0 hd:0`) },
  // Grand étirement : bras qui montent en chaîne, dos cambré, ouverture large des poignets
  stretch: { d: 3, k: K(`.45|sp:-.03 ch:-.06 hd:-.08 ua:-1.45,0,.22 fa:-.95 ha:.14;.92|ua:-2.9,0,.3 fa:-.9 ha:-.24 ch:-.12 hd:-.16 sp:-.06;
    1.45|ua:-2.98,0,.42 fa:-.35 ha:-.36 ch:-.2 hd:-.26 sp:-.1;1.84|ua:-3,0,.5 fa:-.15 ha:-.32 ch:-.23 hd:-.32 sp:-.13;
    2.32|ua:-1.5,0,1.2 fa:-.32 ha:.2 ch:-.1 hd:-.1 sp:-.04;2.68|ua:-.55,0,.45 fa:-.22 ha:.08 ch:-.03 hd:-.03 sp:-.01;3|ua:0 fa:0 ha:0 ch:0 hd:0 sp:0`) },
  // Se gratter la tête : tête qui s'incline d'abord, trois grattages vifs du poignet
  scratch_head: { d: 2.1, k: K(`.24|hd:.14,0,-.08 uaR:-1.3,0,.32 faR:-1.25 haR:.1;.5|uaR:-2.45,0,.55 faR:-2.25 haR:.28 hd:.17,0,-.11;
    .76|faR:-2.02 haR:-.16 hd:.15,0,-.09;1.02|faR:-2.32 haR:.28 hd:.18,0,-.11;1.28|faR:-2.02 haR:-.14;
    1.54|uaR:-2.42,0,.54 faR:-2.22 haR:.2 hd:.15,0,-.09;1.84|uaR:-1.1,0,.25 faR:-1 haR:.06 hd:.05,0,-.03;2.1|uaR:0 faR:0 haR:0 hd:0`) },
  // Réfléchir (boucle 4 s) : respiration, regard pensif qui balaye et doigts qui caressent le menton
  think: { d: 4, loop: 1, k: K(`0|uaR:-.75,-.5,-.15 faR:-2.5 haR:.3 uaL:-.25,-1.1,.1 faL:-1.5 haL:.1 hd:.12,.1 ch:.04;
    .85|faR:-2.46 haR:.18 hd:.14,.04 ch:.02 haL:.18;1.75|uaR:-.77,-.5,-.15 faR:-2.44 haR:.32 hd:.1,-.14,.05 ch:.06;
    2.55|faR:-2.52 haR:.14 hd:.08,-.1,.03 ch:.03 haL:.06;3.3|uaR:-.76,-.5,-.15 faR:-2.48 haR:.26 hd:.11,.04 ch:.05`) },
  // Bras croisés (boucle 3,6 s) : souffle visible, léger desserrage des poignets et regard
  arms_crossed: { d: 3.6, loop: 1, k: K(`0|uaL:-.3,-1.1,.12 faL:-1.55 haL:.08 uaR:-.4,-1.2,.12 faR:-1.72 haR:-.06 ch:-.04 hd:0;
    .75|ch:-.01 hd:.01,.05 haL:.2 haR:-.16;1.5|uaL:-.33,-1.1,.12 faL:-1.58 haL:.06 uaR:-.43,-1.2,.12 faR:-1.75 haR:.12 ch:-.05 hd:.02,.03;
    2.25|ch:-.02 hd:.01,-.05 haL:.18 haR:-.14;2.95|uaL:-.31,-1.1,.12 faL:-1.56 haL:.1 uaR:-.41,-1.2,.12 faR:-1.73 haR:-.08 ch:-.04 hd:0,-.02`) },
  // Mains sur les hanches (boucle 3,8 s) : souffle fier, poignets vivants, regard qui scrute
  hands_hips: { d: 3.8, loop: 1, k: K(`0|ua:.18,-.9,.62 fa:-1.45 ha:.1 ch:-.05 hd:0;
    .8|ua:.2,-.91,.64 fa:-1.48 haL:.22 haR:.16 ch:-.02 hd:.01,.07;1.6|ua:.21,-.9,.65 fa:-1.47 haL:.08 haR:.24 ch:-.06 hd:0,.09;
    2.4|ua:.19,-.89,.63 fa:-1.44 haL:.2 haR:.08 ch:-.03 hd:-.01,-.06;3.15|ua:.18,-.9,.62 fa:-1.46 ha:.14 ch:-.05 hd:0,-.03`) },
  // Grelotter (boucle 0,42 s) : frisson asymétrique rapide avec poignets crispés
  shiver: { d: 0.42, loop: 1, k: '0|ua:-.4,-1.05,.05 fa:-1.95 ha:.16 ch:.2,.035 hd:.16,.02;.1|uaL:-.43,-1.05,.05 uaR:-.39,-1.05,.05 fa:-1.92 ha:.24 ch:.21,0 hd:.15,-.02;.21|ua:-.42,-1.05,.05 fa:-1.89 ha:.1 ch:.22,-.035 hd:.14,.02;.32|uaL:-.39,-1.05,.05 uaR:-.43,-1.05,.05 fa:-1.96 ha:.22 ch:.2,0 hd:.16,-.01' },
  // Se réchauffer les mains au feu (boucle 3,2 s) : paumes tendues qui respirent puis frottement asymétrique
  warm_hands: { d: 3.2, loop: 1, k: K(`0|ua:-1.08,0,-.05 fa:-.7 ha:-.55 ch:.14 hd:.1;.55|ua:-1.06,0,-.04 fa:-.74 ha:-.42 ch:.11 hd:.08;
    1.15|ua:-1.05,0,-.03 fa:-.72 ha:-.58 ch:.16 hd:.12;1.62|ch:.12 hd:.15;1.78|ua:-.8,-.5,0 fa:-1.3 ha:.04;
    2|uaL:-.88,-.5,0 uaR:-.72,-.5,0 faL:-1.25 faR:-1.36 haL:.24 haR:-.16;2.22|uaL:-.72,-.5,0 uaR:-.88,-.5,0 faL:-1.36 faR:-1.25 haL:-.16 haR:.24;
    2.44|uaL:-.88,-.5,0 uaR:-.72,-.5,0 faL:-1.26 faR:-1.35 haL:.22 haR:-.14;2.74|ua:-.82,-.46,0 fa:-1.24 ha:-.14 ch:.13 hd:.11`) },
  // S'essuyer le front : tête en avance, geste ample d'une tempe à l'autre avec poignet souple
  wipe_brow: { d: 1.6, k: K(`.2|hd:.14,.1 uaR:-.85,-.2,-.55 faR:-1.35 haR:.1;.46|uaR:-1.55,-.3,-.95 faR:-2.3 haR:-.24 hd:.18,.13;
    .74|uaR:-1.57,-.3,-.65 faR:-2.26 haR:-.34 hd:.19,0;1.02|uaR:-1.54,-.3,-.34 faR:-2.3 haR:.16 hd:.17,-.13;
    1.32|uaR:-.7,-.14,-.18 faR:-1.05 haR:.08 hd:.06,-.04;1.6|uaR:0 faR:0 haR:0 hd:0`) },
  // Tousser : main qui monte avant la secousse, deux quintes nettes et souffle
  cough: { d: 1.3, k: K(`.16|ch:.06 hd:.06 uaR:-.75,-.15,-.45 faR:-1.6 haR:.2;.28|${MOUTH.replace('-2.82', '-2.55')} ch:.14 hd:.1;
    .44|ch:.32 hd:.24 haR:.48;.6|ch:.14 hd:.1 haR:.3;.76|ch:.31 hd:.23 haR:.46;.94|${MOUTH.replace('-2.82', '-2.55')} ch:.11 hd:.09;
    1.12|uaR:-.5,-.1,-.28 faR:-1.1 haR:.1 ch:.03 hd:.03;1.3|uaR:0 faR:0 haR:0 ch:0 hd:0`) },
  // Regarder autour de soi : tête en avance sur les épaules, double balayage vivant
  look_around: { d: 3.2, k: '.4|hd:0,.54 ch:0,.08;.66|hd:.02,.72 ch:0,.21;1.28|hd:.04,.7 ch:-.02,.2;1.64|hd:-.01,.04 ch:0,0;1.96|hd:0,-.64 ch:0,-.1;2.18|hd:.02,-.72 ch:-.01,-.21;2.64|hd:.04,-.66 ch:-.02,-.18;2.94|hd:.01,-.18 ch:0,-.05;3.2|hd:0 ch:0' },
  // Manger debout (ev .75:bite) : main à la bouche exacte à .75, mastication et regard vivant
  eat: { d: 2.6, loop: 1, ev: '.75:bite', k: K(`0|${BOWL} ${LAP} hd:.2 ch:.06;.5|${BOWL} ${LAP} hd:.18 ch:.05;.8|${MOUTH} hd:.05 ch:.03;
    1.15|${MOUTH} hd:.06 ch:.04;1.56|${LAP} haR:-.12 hd:.15,.06 ch:.07 uaL:-.26,-.52,.06 faL:-1.52 haL:-.12;
    1.84|hd:.09,.08 ch:.05 haR:.08;2.1|hd:.17,-.04 ch:.07 haR:-.06;2.36|hd:.11,-.02 ch:.05 haL:-.22`) },
  // Manger assis au sol (ev .8:bite) : contact exact à .8, mastication et respiration
  sit_eat: { d: 2.8, loop: 1, ev: '.8:bite', k: K(`0|${SITL} ${BOWL} ${LAP} hd:.22;.55|${BOWL} ${LAP} hd:.2;.85|${MOUTH} hd:.06;
    1.2|${MOUTH} hd:.07;1.64|${LAP} haR:-.14 hd:.17,.06 uaL:-.27,-.52,.06 faL:-1.52 haL:-.12;
    1.94|hd:.1,.08 haR:.08;2.24|hd:.18,-.05 haR:-.08;2.52|hd:.11,-.02 haL:-.22`) },
  // Boire assis au sol (ev 1:sip) : contact exact à 1, gorgée, souffle et regard autour
  sit_drink: { d: 3.6, loop: 1, ev: '1:sip', k: K(`0|${SITL} uaL:-.9,0,-.1 faL:-.9 haL:.06 ${LAP} hd:.05;.6|uaL:-.9,0,-.1 faL:-.9 haL:.06 ${LAP} hd:.04;
    1|${MOUTH} hd:-.3;1.58|${MOUTH} hd:-.42 haR:.46;2.15|${LAP} haR:-.12 hd:.06,.05 uaL:-.88,0,-.1 faL:-.88 haL:.16;
    2.62|hd:.02,.12 haR:.08 uaL:-.92,0,-.1 faL:-.92 haL:.04;3.1|hd:.07,-.06 haR:-.06`) },
  // Manger à table (ev .8:bite) : contact exact à .8, coude souple, mastication vivante
  chair_eat: { d: 2.8, loop: 1, ev: '.8:bite', k: K(`0|${CHL} sp:.24 ch:.12 uaL:-.85,0,-.1 faL:-1.05 haL:.06 uaR:-.9,0,-.15 faR:-1 haR:0 hd:.2;
    .5|uaL:-.85,0,-.1 faL:-1.05 uaR:-.9,0,-.15 faR:-1 haR:.06 hd:.2;.85|${MOUTH} hd:.1 sp:.18 ch:.08;
    1.2|${MOUTH} hd:.11 sp:.19 ch:.09;1.64|uaR:-.9,0,-.15 faR:-1 haR:-.12 hd:.2,.05 sp:.24 ch:.12 haL:.16;
    1.98|hd:.13,.07 ch:.1 haR:.08;2.3|hd:.21,-.04 ch:.13 haR:-.06 haL:.04;2.58|hd:.15,-.02 ch:.11`) },
  // Boire à table (ev 1.1:sip) : contact exact à 1.1, gorgée, soupir et reprise vivante
  chair_drink: { d: 3.8, loop: 1, ev: '1.1:sip', k: K(`0|${CHL} sp:.1 ch:.05 uaL:-.85,0,-.1 faL:-1.05 haL:.06 uaR:-.9,0,-.05 faR:-1 haR:0 hd:0;
    .7|uaL:-.85,0,-.1 faL:-1.05 uaR:-.9,0,-.05 faR:-1 haR:.06 hd:.02 sp:.1 ch:.05;1.1|${MOUTH} hd:-.3 sp:.02 ch:.01;
    1.68|${MOUTH} hd:-.43 sp:0 ch:-.02 haR:.46;2.26|uaR:-.9,0,-.05 faR:-1 haR:-.12 hd:.04,.06 sp:.1 ch:.05 haL:.16;
    2.78|sp:.13 ch:.08 hd:.08,.1 haR:.08 uaL:-.88,0,-.1 faL:-1.08 haL:.04;3.3|sp:.09 ch:.04 hd:.02,-.06 haR:-.06`) },
  // Dormir au lit (boucle 4,4 s) : respiration profonde du buste, léger roulis de tête et main
  sleep_bed: { d: 4.4, loop: 1, k: K(`0|${BED} haL:.06 haR:-.04;.95|ch:-.04 sp:-.03 hd:.1,.28 uaL:.05,-1.4,.17 haL:.18 haR:-.14;
    1.85|ch:-.07 sp:-.02 hd:.11,.25 uaL:.05,-1.4,.2 haL:.12 haR:-.06;2.75|ch:-.02 sp:-.05 hd:.1,.29 uaL:.05,-1.4,.16 haL:.2 haR:-.16;
    3.6|ch:.01 sp:-.06 hd:.09,.31 uaL:.05,-1.4,.15 haL:.08 haR:-.06`) },
  // Assis près du feu (boucle 3,4 s) : souffle et paumes qui bougent dans la chaleur
  sit_warm: { d: 3.4, loop: 1, k: K(`0|${SITL} sp:.3 ua:-1.3,0,0 fa:-.45 ha:-.55 hd:-.1;.7|sp:.32 uaL:-1.27,0,-.03 uaR:-1.31,0,.01 fa:-.48 haL:-.42 haR:-.58 hd:-.07,.04;
    1.45|sp:.34 ua:-1.26,0,-.04 fa:-.52 haL:-.58 haR:-.42 hd:-.05,-.02;2.15|sp:.31 uaL:-1.31,0,0 uaR:-1.27,0,-.03 fa:-.46 ha:-.46 hd:-.08,-.05;
    2.8|sp:.29 ua:-1.29,0,-.01 fa:-.44 ha:-.54 hd:-.11,.02`) },
  // Mendier assis (boucle 3 s) : main tendue qui implore en rythme doux, regard qui cherche
  beg: { d: 3, loop: 1, k: K(`0|${SITL} sp:.28 uaL:-.9,0,.05 faL:-.9 haL:.08 uaR:-1.15,.9,.1 faR:-.55 haR:-.3 hd:-.12;
    .65|sp:.3 uaR:-1.2,.9,.1 faR:-.48 haR:-.42 hd:-.17,.06 haL:.16;1.35|sp:.32 uaR:-1.24,.9,.1 faR:-.44 haR:-.22 hd:-.21,-.04;
    2.05|sp:.29 uaR:-1.17,.9,.1 faR:-.52 haR:-.38 hd:-.15,-.06 haL:.04;2.55|sp:.27 uaR:-1.14,.9,.1 faR:-.56 haR:-.28 hd:-.11,.03`) },
  // À un genou (boucle 3,4 s) : respiration, main posée sur le genou qui s'ajuste, regard vivant
  kneel: { d: 3.4, loop: 1, k: K(`0|${KNEE1} sp:.12 ch:.05 uaL:-.75,0,-.05 faL:-.75 haL:.08 uaR:-.1,0,.1 faR:-.3 haR:-.04 hd:.05;
    .75|sp:.14 ch:.08 hd:.08,.06 haL:.2 haR:.1 uaR:-.12,0,.11 faR:-.34;1.5|sp:.15 ch:.07 hd:.09,-.03 haL:.06 haR:-.12;
    2.25|sp:.13 ch:.04 hd:.06,-.07 haL:.18 haR:.08 uaR:-.09,0,.09 faR:-.28;2.85|sp:.11 ch:.05 hd:.04,.02 haL:.1 haR:-.04`) },
  // Prier à deux genoux (boucle 4 s) : recueillement, souffle lent, mains jointes qui pressent doucement
  pray: { d: 4, loop: 1, k: K(`0|${KNEE2} sp:.12 ch:.08 ua:-.5,-.65,.05 fa:-2.05 ha:-.3 hd:.32;.85|sp:.15 ch:.11 ua:-.52,-.65,.05 fa:-2.08 ha:-.18 hd:.38;
    1.75|sp:.17 ch:.12 ua:-.53,-.65,.05 fa:-2.06 ha:-.36 hd:.42;2.55|sp:.14 ch:.09 ua:-.51,-.65,.05 fa:-2.02 ha:-.22 hd:.36;
    3.3|sp:.11 ch:.07 ua:-.49,-.65,.05 fa:-2.04 ha:-.32 hd:.31`) },
  // Pleurer un mort (boucle 1,6 s) : sanglots irréguliers, épaules secouées, poignets crispés sur le visage
  mourn: { d: 1.6, loop: 1, k: K(`0|hp:0,0,0,0,-.6,-.06 th:.1,0,.1 sh:2.3 ft:.6 sp:.5 ch:.32 hd:.4 ua:-.9,-.5,.05 fa:-2.6 ha:.14;
    .34|ch:.42 hd:.47 ua:-.93,-.5,.05 fa:-2.64 ha:.28;.58|ch:.32 hd:.41 ha:.12;.82|ch:.42 hd:.45 ua:-.92,-.5,.05 fa:-2.63 ha:.26;
    1.12|ch:.29 hd:.39 fa:-2.56 ha:.1;1.38|ch:.34 hd:.42 ha:.2`) },
  // Lire un livre (boucle 5 s) : yeux qui suivent les lignes, page tournée nette avec poignet souple
  read: { d: 5, loop: 1, k: K(`0|uaL:-.45,-.45,.05 faL:-1.75 haL:-.1 uaR:-.45,-.45,.05 faR:-1.75 haR:-.1 hd:.36,.06 ch:.06;
    1.1|hd:.38,0 ch:.05 haL:-.16 haR:-.06;2.2|hd:.41,-.09 ch:.07 haL:-.08 haR:-.14;3.5|uaR:-.45,-.45,.05 faR:-1.75 haR:-.1 hd:.39,-.06;
    3.92|uaR:-.52,-.82,.05 faR:-1.92 haR:.32 hd:.34,.04;4.35|uaR:-.45,-.45,.05 faR:-1.75 haR:-.14 hd:.36,.07 ch:.06`) },
  // Lire un rouleau (boucle 5 s) : déroulement progressif, poignets qui tournent, yeux qui descendent
  read_scroll: { d: 5, loop: 1, k: K(`0|uaL:-.5,-.2,.15 faL:-1.45 haL:-.12 uaR:-.5,-.2,.15 faR:-1.45 haR:-.12 hd:.3,0 ch:.05;
    1.2|hd:.36,.05 ch:.06 haL:-.22 haR:-.06;2.4|hd:.43,.01 uaL:-.48,-.2,.16 uaR:-.48,-.2,.16 haL:-.08 haR:-.24 ch:.07;
    3.4|hd:.47,-.04 faL:-1.48 faR:-1.42 haL:-.2 haR:-.1;4.35|uaL:-.5,-.2,.15 faL:-1.45 haL:-.14 uaR:-.5,-.2,.15 faR:-1.45 haR:-.14 hd:.31,0 ch:.05`) },
  // Lire une carte (boucle 6 s) : penché, balayage large des yeux et tension des mains sur les bords
  read_map: { d: 6, loop: 1, k: K(`0|uaL:-.62,-.08,.22 faL:-.95 haL:-.12 uaR:-.62,-.08,.22 faR:-.95 haR:-.12 hd:.52,0 ch:.14;
    1.3|hd:.55,.21 ch:.15,.04 haL:-.24 haR:-.06;2.7|hd:.61,.02 ch:.17,0 uaL:-.64,-.08,.23 uaR:-.64,-.08,.23 haL:-.14 haR:-.24;
    4.1|hd:.55,-.21 ch:.15,-.04 haL:-.06 haR:-.22;5.2|uaL:-.62,-.08,.22 faL:-.95 haL:-.14 uaR:-.62,-.08,.22 faR:-.95 haR:-.14 hd:.51,-.04 ch:.14,0`) },
  // Lire un panneau d'affichage (boucle 6,4 s) : regard qui devance le doigt, balayage de deux affiches
  read_board: { d: 6.4, loop: 1, k: K(`0|uaR:-.1,0,.08 faR:-.2 haR:.04 uaL:-.05,0,.06 faL:-.15 haL:0 hd:.02,.22 ch:0,.06;
    .9|hd:0,.18 ch:0,.09;1.15|uaR:-1.3,-.05,.1 faR:-.45 haR:-.26 haL:.08;2.25|uaR:-1.24,.14,.1 faR:-.5 haR:-.18 hd:.04,-.1 ch:0,.02;
    3.25|uaR:-.1,0,.08 faR:-.2 haR:.08 hd:.02,-.24 ch:0,-.06 haL:-.06;4.4|hd:-.04,-.04 ch:-.02,0 haR:-.04;
    5.4|uaR:-.1,0,.08 faR:-.2 haR:.06 hd:.02,.18 ch:0,.05 haL:.06`) },
  // Danser à la fête (boucle 1,6 s) : déhanché, pieds sans enfoncer le sol, poignets dansants
  dance: { d: 1.6, loop: 1, k: K(`0|hp:0,.12,.05,.04,-.025 sp:0,-.1,-.05 ch:0,-.1 uaL:-1.9,0,.5 faL:-1 haL:.24 uaR:-.3,0,.4 faR:-1.2 haR:-.18 thL:-.42 shL:.7 ftL:-.22 thR:-.12 shR:.24 ftR:-.12;
    .4|hp:0,0,0,0,0 sp:0 ch:0 uaL:-1.1,0,.45 faL:-1.1 haL:-.12 uaR:-1.1,0,.45 faR:-1.1 haR:.12 thL:-.06 shL:.12 ftL:-.06 thR:-.06 shR:.12 ftR:-.06;
    .8|hp:0,-.12,-.05,-.04,-.025 sp:0,.1,.05 ch:0,.1 uaR:-1.9,0,.5 faR:-1 haR:.24 uaL:-.3,0,.4 faL:-1.2 haL:-.18 thR:-.42 shR:.7 ftR:-.22 thL:-.12 shL:.24 ftL:-.12;
    1.2|hp:0,0,0,0,0 sp:0 ch:0 uaL:-1.1,0,.45 faL:-1.1 haL:.12 uaR:-1.1,0,.45 faR:-1.1 haR:-.12 thR:-.06 shR:.12 ftR:-.06 thL:-.06 shL:.12 ftL:-.06;
    1.44|hp:0,.08,.03,.02,-.016 sp:0,-.06,-.03 ch:0,-.06 haL:.18 haR:-.14`) }
};
