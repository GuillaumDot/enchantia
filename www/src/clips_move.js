// www/src/clips_move.js — Se déplacer et changer de posture (format : anim_lib.js). Toutes les allures partagent la même phase :
// t = 0, le pied gauche se pose devant ; à mi-cycle, le droit. anim_flow.js peut donc passer de la marche à la course, à la marche
// accroupie ou à la reptation sans que les pieds sautent. « stride » = mètres couverts par un cycle complet à l'échelle 1.
const K = (s) => s.replace(/\n\s*/g, '');
// Poses de référence des clips du modèle (là où un geste de passage doit arriver pile)
export const SIT = 'hp:0,0,0,0,-.71,0 sp:.14 ch:.17 hd:-.07 ua:-1.01,-.14,-.15 fa:-.87 th:-2.23,0,.24 sh:2.55 ft:-.31'; // sit_ground
export const CHAIR = 'hp:0,0,0,0,-.42,-.02 sp:.1 ch:.07 uaL:-.73,0,.14 faL:-1.22 uaR:-.7,0,.14 faR:-1.31 th:-1.54,0,.1 sh:1.57'; // sit_tavern
export const CURL = 'hp:-1.11,1.11,-1.49,0,-.69,0 sp:.38 ch:.24 nk:.17 hd:.25,.06,.24 uaL:-1.22,0,-.17 faL:-1.92 uaR:-.96,0,-.1 faR:-1.66 thL:-1.22 shL:1.66 ftL:-.35 thR:-1.01 shR:1.75 ftR:-.35'; // sleep_curled
export const BACK = 'hp:-1.57,0,0,0,-.8,0 sp:-.07 hd:.13,.43,-.06 uaL:-2.44,0,.66 faL:-.61 uaR:-1.92,0,.96 faR:-.44 thL:-.14,0,.14 shL:.21 ftL:.52 thR:.03,0,.21 shR:.07 ftR:.61'; // fin de death_fall_1
export const KNEE1 = 'hp:0,0,0,0,-.42,.02 thL:-1.54,0,.1 shL:1.61 ftL:-.07 thR:.14,0,.1 shR:1.83 ftR:.52'; // un genou à terre (heal_ally)
export const KNEE2 = 'hp:0,0,0,0,-.47,0 th:.05,0,.08 sh:1.62 ft:.55'; // à deux genoux, buste droit
export const BED = 'hp:-1.57,0,0,0,-.82,0 sp:-.05 ch:0 hd:.1,.3 uaL:.05,-1.4,.15 faL:-1.4 uaR:0,-.5,.3 faR:-.12 thL:-.15,0,.1 shL:.3 thR:0,0,.12 shR:.05 ft:.5'; // sur le dos, une main sur le ventre
const SQUAT = 'hp:0,0,0,0,-.4,-.12 sp:.45 ch:.15 hd:-.15 th:-1.4,0,.2 sh:2.1 ft:-.7';
const STAND = 'hp:0 sp:0 ch:0 nk:0 hd:0 ua:0 fa:0 ha:0 th:0 sh:0 ft:0';
export const MOVE = {
  // Debout, au repos : le haut du corps (le clip idle du modèle ne porte que le bassin et les jambes)
  stand: { d: 3.2, loop: 1, k: '0|ch:0 nk:0 hd:0 ua:.02,0,.05 fa:-.14 ha:0;.5|nk:-.02 hd:-.03,.04;1.1|uaL:.04,0,.06 faL:-.18 haL:.14;.6|ch:.03,.02 hd:-.015;1.6|ch:.035 hd:-.02 ua:.03,0,.06 fa:-.17;2.1|nk:.01 hd:.01,-.03;2.5|uaR:.03,0,.07 faR:-.18 haR:-.14;.9|ch:.01;2.7|ch:.025,0,.015;3.0|uaL:.02,0,.05 haL:0' },
  // Course : appui bref, genou qui monte, talon vers la fesse, coudes pliés, buste engagé, phase de vol
  run: { d: 0.66, loop: 1, stride: 2.9, k: K(`0|hp:.1,.14,0,0,-.03 sp:.14,-.16 ch:.05,.14 hd:-.12 uaL:.75,0,.12 faL:-1.45 haL:.2 uaR:-.6,0,.1 faR:-1.7 haR:-.1 thL:-.8 shL:.4 ftL:.05 thR:.5 shR:1.3 ftR:-.5;
    .08|hp:.1,.1,0,0,-.05 thL:-.5 shL:.65 ftL:-.34;
    .165|hp:.1,0,0,0,-.01 sp:.14,0 ch:.05,0 uaL:.1,0,.12 faL:-1.6 uaR:.1,0,.1 faR:-1.6 thL:-.05 shL:.45 ftL:-.1 thR:-.45 shR:2 ftR:-.3;
    .25|hp:.1,-.08,0,0,.02 thL:.35 shL:.5 ftL:-.55 thR:-.95 shR:1.2 ftR:0;
    .33|hp:.1,-.14,0,0,-.03 sp:.14,.16 ch:.05,-.14 uaR:.75,0,.12 faR:-1.45 haR:.2 uaL:-.6,0,.1 faL:-1.7 haL:-.1 thR:-.8 shR:.4 ftR:.05 thL:.5 shL:1.3 ftL:-.5;
    .41|hp:.1,-.1,0,0,-.05 thR:-.5 shR:.65 ftR:-.34;
    .495|hp:.1,0,0,0,-.01 sp:.14,0 ch:.05,0 uaR:.1,0,.12 faR:-1.6 uaL:.1,0,.1 faL:-1.6 thR:-.05 shR:.45 ftR:-.1 thL:-.45 shL:2 ftL:-.3;
    .58|hp:.1,.08,0,0,.02 thR:.35 shR:.5 ftR:-.55 thL:-.95 shL:1.2 ftL:0`) },
  // Marche accroupie : bassin bas et stable, pas courts et posés, bras en garde, regard devant
  crouch_walk: { d: 1.1, loop: 1, stride: 1.15, k: K(`0|hp:0,.1,0,0,-.345,-.1 sp:.42,-.08 ch:.14,.08 hd:-.26 uaL:-.3,0,.17 faL:-.8 haL:.15 uaR:-.75,0,.17 faR:-.95 haR:-.1 thL:-1.4 shL:1.5 ftL:-.2 thR:-.5 shR:1.75 ftR:-1.3;
    .275|hp:0,0,0,0,-.32,-.1 sp:.42,0 ch:.14,0 uaL:-.52,0,.17 faL:-.75 haL:.05 uaR:-.56,0,.17 faR:-.85 haR:.05 thL:-.92 shL:1.85 ftL:-.75 thR:-1.25 shR:2.3 ftR:-.7;
    .55|hp:0,-.1,0,0,-.345,-.1 sp:.42,.08 ch:.14,-.08 hd:-.26 uaR:-.3,0,.17 faR:-.8 haR:.15 uaL:-.75,0,.17 faL:-.95 haL:-.1 thR:-1.4 shR:1.5 ftR:-.2 thL:-.5 shL:1.75 ftL:-1.3;
    .825|hp:0,0,0,0,-.32,-.1 sp:.42,0 ch:.14,0 uaR:-.52,0,.17 faR:-.75 uaL:-.56,0,.17 faL:-.85 thR:-.92 shR:1.85 ftR:-.75 thL:-1.25 shL:2.3 ftL:-.7`) },
  // Reptation : bras et jambe opposés, le genou remonte sur le côté, le corps roule d'un coude sur l'autre
  crawl: { d: 1.5, loop: 1, stride: 0.95, k: K(`0|hp:1.57,.14,.06,0,-.8,0 sp:-.1,0,-.1 ch:-.14 hd:-.5 uaL:-2.95,0,.4 faL:-.8 haL:.15 uaR:-2.15,0,.7 faR:-2.1 haR:-.1 thL:0,.2,.1 shL:.1 ftL:-.79 thR:0,1.3,1.05 shR:1.5 ftR:-.79;
    .18|hd:-.46,.06 ch:-.12 uaL:-2.8,0,.45 faL:-1.15 haL:.05;
    .375|hp:1.57,0,0,0,-.78,0 sp:-.1,0,0 uaL:-2.6,0,.5 faL:-1.5 haL:-.1 uaR:-2.6,0,.55 faR:-1.5 haR:.1 thL:0,.7,.5 shL:.7 thR:0,.8,.6 shR:.9;
    .56|hd:-.48,-.05 sp:-.1,0,.05;
    .75|hp:1.57,-.14,-.06,0,-.8,0 sp:-.1,0,.1 ch:-.14 hd:-.5 uaR:-2.95,0,.4 faR:-.8 haR:.15 uaL:-2.15,0,.7 faL:-2.1 haL:-.1 thR:0,.2,.1 shR:.1 ftR:-.79 thL:0,1.3,1.05 shL:1.5 ftL:-.79;
    .93|hd:-.46,-.06 ch:-.12 uaR:-2.8,0,.45 faR:-1.15 haR:.05;
    1.125|hp:1.57,0,0,0,-.78,0 sp:-.1,0,0 uaR:-2.6,0,.5 faR:-1.5 haR:-.1 uaL:-2.6,0,.55 faL:-1.5 haL:.1 thR:0,.7,.5 shR:.7 thL:0,.8,.6 shL:.9;
    1.31|hd:-.48,.05 sp:-.1,0,-.05`) },
  // Se coucher à plat ventre : on plie les genoux, les mains vont au sol, les jambes partent en arrière (rejoué à l'envers pour se relever)
  go_prone: { d: 1.05, hold: 1, tr: 1, k: K(`0|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 th:0 sh:0 ft:0;.07|hp:.04,0,0,0,-.054,-.015;.1|hp:.09,0,0,0,-.136,-.03;.12|sp:.15 hd:-.12 ua:-.3,0,.1 fa:-.3 ha:.1 th:-.8 sh:1.4 ft:-.7;.16|hp:.21,0,0,0,-.292,-.064;.2|hp:.26,0,0,0,-.343,-.08;.26|hp:.41,0,0,0,-.422,-.113;.3|hp:.48,0,0,0,-.432,-.118 sp:.4 ch:.1 hd:-.3 ua:-1,0,.2 fa:-.5 th:-1.5 sh:2.2 ft:-.95;.36|th:-1.35 sh:2.2 ft:-1.05;.39|hp:.77,0,0,0,-.425,-.101;.4|sp:.3 ch:.06 hd:-.38 ua:-1.35,0,.3 fa:-.65 ha:.15 th:-1.0 sh:2.0 ft:-1.0;.46|hp:.91,0,0,0,-.459,-.082;.5|sp:.2 ch:.02 hd:-.45 ua:-1.65,0,.38 fa:-.8 thL:-.6 shL:1.9 ftL:-.6 thR:-.5 shR:1.9 ftR:-.6;.53|hp:1.04,0,0,0,-.536,-.066;.59|hp:1.15,0,0,0,-.72,-.055;.62|hp:1.21,0,0,0,-.784,-.048 sp:.1 ch:0 hd:-.5 ua:-1.9,0,.45 fa:-.9 ha:.05 thL:.15 shL:1.2 ftL:-.7 thR:.15 shR:1.15 ftR:-.7;.66|hp:1.26,0,0,0,-.813,-.042;.72|hp:1.36,0,0,0,-.839,-.024;.74|sp:0 ch:-.05 hd:-.45 ua:-2.25,0,.48 fa:-1.2 thL:.1 shL:.95 ftL:-.7 thR:.1 shR:.9 ftR:-.7;.88|sp:-.06 ch:-.08 hd:-.4 ua:-2.5,0,.5 fa:-1.5 ha:-.1 thL:-.1 shL:.5 ftL:-.7 thR:-.05 shR:.45 ftR:-.7;.89|hp:1.51,0,0,0,-.813,-.002;.95|hp:1.54,0,0,0,-.797;1.05|hp:1.57,0,0,0,-.81 sp:-.1 ch:-.1 hd:-.35 ua:-2.62,0,.52 fa:-1.66 th:0,0,.14 sh:.1 ft:-.79`) },
  // Demi-tour sur place : petits pas qui pivotent (mélangé à l'arrêt quand le corps tourne)
  shuffle: { d: 0.7, loop: 1, k: K(`0|hp:0,0,0,0,-.005 thL:-.22 shL:.5 ftL:-.3 thR:.04 shR:.05;.175|hp:0,0,0,0,0 thL:-.05 shL:.1 thR:0 shR:.05;
    .35|hp:0,0,0,0,-.005 thR:-.22 shR:.5 ftR:-.3 thL:.04 shL:.05;.525|hp:0,0,0,0,0 thR:-.05 shR:.1 thL:0 shL:.05`) },
  // S'asseoir par terre : on s'accroupit, une main cherche le sol, les jambes se replient (à l'envers : se relever)
  sit_down: { d: 1.1, hold: 1, tr: 1, k: K(`0|hp:0 sp:0 ch:0 nk:0 hd:0 ua:0 fa:0 ha:0 th:0 sh:0 ft:0;.08|sp:.06 hd:-.04 nk:-.03 th:-.4,0,.08 sh:.75 ft:-.32 uaL:-.15,0,.05;.1|hp:0,0,0,0,-.096,-.019;.13|hp:0,0,0,0,-.167,-.041;.18|sp:.25 ch:.06 hd:-.12 th:-.95,0,.15 sh:1.6 ft:-.62 uaL:-.5,0,.1 faL:-.3 uaR:-.15,0,.2 faR:-.2 haR:.1;.2|hp:0,0,0,0,-.299,-.079;.33|hp:0,0,0,0,-.448,-.119;.35|sp:.45 ch:.15 hd:-.15 th:-1.4,0,.2 sh:2.1 ft:-.7 uaL:-.9,0,.15 faL:-.5 uaR:-.3,0,.3 faR:-.4 haL:.15;.52|sp:.4 ch:.18 hd:-.13 uaR:.15,0,.35 faR:-.3 uaL:-1,0,.12 faL:-.7 th:-1.75,0,.22 sh:2.35 ft:-.55;.63|hp:-.09,0,0,0,-.653,-.067;.72|sp:.3 ch:.2 hd:-.1 uaR:.5,0,.35 faR:-.2 uaL:-1,0,.1 faL:-.8 haL:-.1 th:-2,0,.24 sh:2.5 ft:-.4;.77|hp:-.09,0,0,0,-.693,-.041;.9|sp:.2 ch:.18 hd:-.08 uaR:.1,0,.2 faR:-.5 haR:.1;1.1|hp:0,0,0,0,-.71 sp:.14 ch:.17 hd:-.07 ua:-1.01,-.14,-.15 fa:-.87 th:-2.23,0,.24 sh:2.55 ft:-.31`) },
  // S'asseoir sur un siège : le bassin recule, le buste se penche pour garder l'équilibre, puis se redresse
  chair_sit: { d: 0.9, hold: 1, tr: 1, k: K(`0|${STAND};.1|hp:0,0,0,0,-.04,-.03 sp:.1 hd:-.05 nk:-.03 th:-.3,0,.04 sh:.6 ft:-.28;
    .22|hp:0,0,0,0,-.12,-.09 sp:.3 ch:.06 hd:-.13 th:-.7,0,.08 sh:1.15 ft:-.42 ua:-.15,0,.1 fa:-.35;
    .4|hp:0,0,0,0,-.22,-.14 sp:.5 ch:.1 hd:-.2 ua:-.3,0,.15 fa:-.6 ha:.12 th:-1,0,.1 sh:1.3 ft:-.3;
    .62|hp:0,0,0,0,-.34,-.08 sp:.32 ch:.08 hd:-.1 ua:-.5,0,.15 fa:-.9 ha:-.05 th:-1.3,0,.1 sh:1.45 ft:-.15;
    .9|${CHAIR} hd:0 ft:0`) },
  // Se coucher en chien de fusil : accroupi, assis de côté sur une main, puis le flanc
  lie_down: { d: 1.6, hold: 1, tr: 1, k: K(`0|${STAND};.1|hp:0,0,0,0,-.06,-.02 sp:.08 hd:-.05 nk:-.03 th:-.4,0,.08 sh:.75 ft:-.32;
    .22|hp:0,0,0,0,-.22,-.07 sp:.26 ch:.08 hd:-.12 th:-1,0,.15 sh:1.65 ft:-.62 ua:-.4,0,.12 fa:-.3;
    .4|${SQUAT} ua:-.8,0,.2 fa:-.5 ha:.12;
    .62|hp:-.15,.2,-.25,0,-.55,-.06 sp:.4 ch:.18 hd:-.02 uaL:-.7,0,.35 faL:-.55 uaR:-.9,0,.1 faR:-.75 th:-1.65,0,.16 sh:2.2 ft:-.5;
    .9|hp:-.35,.45,-.55,0,-.66,0 sp:.3 ch:.2 hd:.1 uaL:-.6,0,.5 faL:-.6 uaR:-1,0,0 faR:-1 haL:-.1 thL:-2.2,0,.1 shL:2.35 ftL:.3 thR:-1.8,0,.1 shR:2.2 ftR:-.35;
    1.2|hp:-.75,.8,-1.05,0,-.68,0 sp:.35 ch:.22 hd:.18,.04,.1 uaL:-.9,0,.15 faL:-1.3 uaR:-1,0,-.05 faR:-1.35 thL:-1.8 shL:2.15 ftL:.1 thR:-1.45 shR:2 ftR:-.35;
    1.6|${CURL} ha:0`) },
  // Passer d'assis à couché (et retour) : on bascule sur un coude
  sit_lie: { d: 1.0, hold: 1, tr: 1, k: K(`0|${SIT};.18|hp:-.15,.15,-.2,0,-.71,0 sp:.2 ch:.18 hd:-.02 uaL:-1,0,.05 faL:-1 uaR:-1,0,-.05 faR:-1 haL:.1;
    .5|hp:-.5,.5,-.7,0,-.7,0 sp:.3 ch:.2 uaL:-.9,0,.3 faL:-1.3 uaR:-1,0,0 faR:-1.2 haR:-.12 thL:-2.2,0,.1 shL:2.35 ftL:0 thR:-1.7,0,.1 shR:2.1 ftR:-.35;
    .75|hp:-.85,.85,-1.15,0,-.7,0 sp:.35 ch:.22 hd:.12,.03,.1 uaL:-1.05,0,.05 faL:-1.6 uaR:-1,0,-.05 faR:-1.45 thL:-1.45 shL:1.9 ftL:-.2 thR:-1.4 shR:1.95 ftR:-.35;
    1|${CURL} ha:0`) },
  // Se mettre au lit : assis au bord, on bascule sur les coudes, puis le dos
  bed_in: { d: 1.7, hold: 1, tr: 1, k: K(`0|${STAND};.1|hp:-.02,0,0,0,-.05,-.01 sp:.03 hd:-.03 th:-.35,0,.05 sh:.65 ft:-.28;
    .25|hp:-.08,0,0,0,-.22,0 sp:.08 ch:.03 hd:-.02 th:-.9,0,.08 sh:1.3 ft:-.4 ua:.05,0,.2 fa:-.15;
    .5|hp:-.15,0,0,0,-.45,0 sp:.12 ch:.05 hd:0 th:-1.5,0,.1 sh:1.5 ft:0 ua:.1,0,.3 fa:-.3 ha:.1;
    .78|hp:-.5,0,0,0,-.58,0 sp:.22 ch:.12 hd:.15 th:-1.3,0,.1 sh:1.25 ft:.1 ua:.35,0,.3 fa:-.75 ha:-.2;
    1.05|hp:-.9,0,0,0,-.7,0 sp:.3 ch:.2 hd:.3 th:-1,0,.1 sh:.9 ft:.2 ua:.6,0,.3 fa:-1.2;
    1.38|hp:-1.3,0,0,0,-.77,0 sp:.12 ch:.1 hd:.2,.15 uaL:.3,-.6,.25 faL:-1.3 uaR:.3,-.15,.3 faR:-.65 haL:.18;
    1.7|${BED} ha:0`) },
  // Mettre un genou à terre
  kneel_down: { d: 0.8, hold: 1, tr: 1, k: K(`0|${STAND};.1|hp:0,0,0,0,-.05,-.01 sp:.08 hd:-.05 nk:-.03 th:-.3 sh:.55 ft:-.25;
    .2|hp:0,0,0,0,-.14,-.02 sp:.2 ch:.06 hd:-.08 thL:-.75,0,.1 shL:1.2 ftL:-.45 thR:-.15,0,.1 shR:1.2 ftR:-.7 ua:-.15,0,.1 fa:-.3;
    .35|hp:0,0,0,0,-.25,-.03 sp:.3 ch:.1 thL:-1.1,0,.1 shL:1.4 ftL:-.3 thR:-.3,0,.1 shR:1.6 ftR:-.6 ua:-.3,0,.15 fa:-.5 ha:.1;
    .48|thR:-.1,0,.1 shR:1.75 ftR:-.2 hd:-.05;
    .62|hp:0,0,0,0,-.36,.01 sp:.25 ch:.1 thL:-1.4,0,.1 shL:1.55 ftL:-.15 thR:.05,0,.1 shR:1.8 ftR:.3 ua:-.38,0,.13 fa:-.58 ha:-.2;
    .8|${KNEE1} sp:.2 ch:.1 ua:-.4,0,.12 fa:-.6 ha:0`) },
  // Se relever quand on est à terre sur le dos : on roule sur un coude, un genou, on pousse
  get_up: { d: 1.9, k: K(`0|hp:-1.57,0,0,0,-.8 sp:-.07 hd:.13,.43,-.06 uaL:-2.44,0,.66 faL:-.61 uaR:-1.92,0,.96 faR:-.44 thL:-.14,0,.14 shL:.21 ftL:.52 thR:.03,0,.21 shR:.07 ftR:.61;.1|hp:-1.53,.03,-.03,0,-.788;.25|hd:.1,.3 uaL:-1.8,0,.6 faL:-.8 haL:.15 uaR:-1.2,0,.8 faR:-.9 haR:-.1 thL:-.8 shL:1.3 thR:-.7 shR:1.2;.27|hp:-1.32,.16,-.16,0,-.778;.47|hp:-.96,.3,-.3,0,-.714;.5|sp:.4 ch:.3 hd:.1 uaL:.4,0,.5 faL:-.4 uaR:-.8,0,.3 faR:-.8 thL:-1.45,0,.1 shL:1.9 ftL:.1 thR:-1.2,0,.1 shR:1.4 ftR:0;.57|hp:-.76,.29,-.28,0,-.688;.67|hp:-.52,.23,-.19,0,-.626;.72|sp:.45 ch:.25 hd:-.05 uaL:-.2,0,.4 faL:-.5 uaR:-.85,0,.25 faR:-.6 thL:-1.7 shL:2.25 ftL:-.2 thR:-1.5 shR:2.2 ftR:-.3;.77|hp:-.3,.17,-.12,0,-.597;.87|hp:-.06,.07,-.05,0,-.513 thR:-1.7 shR:2.3 ftR:-.4;.93|hp:.05,.02,-.01,0,-.442;.95|thR:-.8 shR:2.35 ftR:.3 thL:-1.6 shL:1.9 ftL:-.4;.97|hp:.09,.01,0,0,-.412;1|sp:.5 ch:.2 hd:-.2 uaL:-.5,0,.3 faL:-.5 uaR:-.9,0,.2 faR:-.4 thL:-1.5,0,.1 shL:1.7 ftL:-.45 thR:-.2,0,.1 shR:1.8 ftR:.4;1.03|hp:.1,0,0,0,-.368;1.13|hp:.1,0,0,0,-.366 thR:-.8 shR:2.2 ftR:-.3;1.25|sp:.4 ch:.15 hd:-.15 thL:-1.3 shL:1.9 ftL:-.6 thR:-1.2 shR:1.9 ftR:-.8 ua:-.35,0,.15 fa:-.5 ha:.1;1.27|hp:.1,0,0,0,-.347;1.33|hp:.1,0,0,0,-.292;1.5|sp:.3 ch:.1 hd:-.1 thL:-.8 shL:1.25 ftL:-.5 thR:-.75 shR:1.2 ftR:-.5 ua:-.2,0,.15 fa:-.4;1.53|hp:.1,0,0,0,-.125;1.66|th:-.45 sh:.75 ft:-.35;1.72|sp:.12 ch:.05 hd:-.08 ua:-.08,0,.08 fa:-.2 ha:-.1;1.9|hp:0 sp:0 ch:0 nk:0 hd:0 ua:0 fa:0 ha:0 th:0 sh:0 ft:0`) }
};
