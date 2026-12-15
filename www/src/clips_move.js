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
  stand: { d: 3.2, loop: 1, k: '0|ch:0 nk:0 hd:0 ua:.02,0,.05 fa:-.14 ha:0;1.6|ch:.02 hd:-.015 ua:.03,0,.06 fa:-.17' },
  // Course : appui bref, genou qui monte, talon vers la fesse, coudes pliés, buste engagé, phase de vol
  run: { d: 0.66, loop: 1, stride: 2.9, k: K(`0|hp:.1,.14,0,0,-.06 sp:.14,-.16 ch:.05,.14 hd:-.12 uaL:.75,0,.12 faL:-1.45 uaR:-.6,0,.1 faR:-1.7 thL:-.8 shL:.4 ftL:.15 thR:.5 shR:1.3 ftR:-.5;
    .08|hp:.1,.1,0,0,-.1 thL:-.5 shL:.65 ftL:0;
    .165|hp:.1,0,0,0,-.04 sp:.14,0 ch:.05,0 uaL:.1,0,.12 faL:-1.6 uaR:.1,0,.1 faR:-1.6 thL:-.05 shL:.45 ftL:-.1 thR:-.45 shR:2 ftR:-.3;
    .25|hp:.1,-.08,0,0,.02 thL:.35 shL:.5 ftL:-.55 thR:-.95 shR:1.2 ftR:0;
    .33|hp:.1,-.14,0,0,-.06 sp:.14,.16 ch:.05,-.14 uaR:.75,0,.12 faR:-1.45 uaL:-.6,0,.1 faL:-1.7 thR:-.8 shR:.4 ftR:.15 thL:.5 shL:1.3 ftL:-.5;
    .41|hp:.1,-.1,0,0,-.1 thR:-.5 shR:.65 ftR:0;
    .495|hp:.1,0,0,0,-.04 sp:.14,0 ch:.05,0 uaR:.1,0,.12 faR:-1.6 uaL:.1,0,.1 faL:-1.6 thR:-.05 shR:.45 ftR:-.1 thL:-.45 shL:2 ftL:-.3;
    .58|hp:.1,.08,0,0,.02 thR:.35 shR:.5 ftR:-.55 thL:-.95 shL:1.2 ftL:0`) },
  // Marche accroupie : bassin bas et stable, pas courts et posés, bras en garde, regard devant
  crouch_walk: { d: 1.1, loop: 1, stride: 1.15, k: K(`0|hp:0,.1,0,0,-.36,-.1 sp:.42,-.08 ch:.14,.08 hd:-.26 uaL:-.3,0,.17 faL:-.8 uaR:-.75,0,.17 faR:-.95 thL:-1.4 shL:1.5 ftL:-.2 thR:-.5 shR:1.75 ftR:-1.05;
    .275|hp:0,0,0,0,-.33,-.1 sp:.42,0 ch:.14,0 uaL:-.52,0,.17 faL:-.75 uaR:-.56,0,.17 faR:-.85 thL:-.92 shL:1.85 ftL:-.75 thR:-1.25 shR:2.3 ftR:-.7;
    .55|hp:0,-.1,0,0,-.36,-.1 sp:.42,.08 ch:.14,-.08 hd:-.26 uaR:-.3,0,.17 faR:-.8 uaL:-.75,0,.17 faL:-.95 thR:-1.4 shR:1.5 ftR:-.2 thL:-.5 shL:1.75 ftL:-1.05;
    .825|hp:0,0,0,0,-.33,-.1 sp:.42,0 ch:.14,0 uaR:-.52,0,.17 faR:-.75 uaL:-.56,0,.17 faL:-.85 thR:-.92 shR:1.85 ftR:-.75 thL:-1.25 shL:2.3 ftL:-.7`) },
  // Reptation : bras et jambe opposés, le genou remonte sur le côté, le corps roule d'un coude sur l'autre
  crawl: { d: 1.5, loop: 1, stride: 0.95, k: K(`0|hp:1.57,.14,.06,0,-.8,0 sp:-.1,0,-.1 ch:-.14 hd:-.5 uaL:-2.95,0,.4 faL:-.8 uaR:-2.15,0,.7 faR:-2.1 thL:0,.2,.1 shL:.1 ftL:-.79 thR:0,1.3,1.05 shR:1.5 ftR:-.79;
    .375|hp:1.57,0,0,0,-.78,0 sp:-.1,0,0 uaL:-2.6,0,.5 faL:-1.5 uaR:-2.6,0,.55 faR:-1.5 thL:0,.7,.5 shL:.7 thR:0,.8,.6 shR:.9;
    .75|hp:1.57,-.14,-.06,0,-.8,0 sp:-.1,0,.1 ch:-.14 hd:-.5 uaR:-2.95,0,.4 faR:-.8 uaL:-2.15,0,.7 faL:-2.1 thR:0,.2,.1 shR:.1 ftR:-.79 thL:0,1.3,1.05 shL:1.5 ftL:-.79;
    1.125|hp:1.57,0,0,0,-.78,0 sp:-.1,0,0 uaR:-2.6,0,.5 faR:-1.5 uaL:-2.6,0,.55 faL:-1.5 thR:0,.7,.5 shR:.7 thL:0,.8,.6 shL:.9`) },
  // Se coucher à plat ventre : on plie les genoux, les mains vont au sol, les jambes partent en arrière (rejoué à l'envers pour se relever)
  go_prone: { d: 1.05, hold: 1, tr: 1, k: K(`0|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 th:0 sh:0 ft:0;
    .3|hp:.5,0,0,0,-.4,-.12 sp:.4 ch:.1 hd:-.3 ua:-1,0,.2 fa:-.5 th:-1.5 sh:2 ft:-.6;
    .62|hp:1.2,0,0,0,-.68,-.05 sp:.1 ch:0 hd:-.5 ua:-1.9,0,.45 fa:-.9 thL:-1.1 shL:1.6 thR:-.2 shR:.5 ft:-.7;
    1.05|hp:1.57,0,0,0,-.81,0 sp:-.1 ch:-.1 hd:-.35 ua:-2.62,0,.52 fa:-1.66 th:0,0,.14 sh:.1 ft:-.79`) },
  // Demi-tour sur place : petits pas qui pivotent (mélangé à l'arrêt quand le corps tourne)
  shuffle: { d: 0.7, loop: 1, k: K(`0|hp:0,0,0,0,-.02 thL:-.22 shL:.5 ftL:.1 thR:.04 shR:.05;.175|hp:0,0,0,0,0 thL:-.05 shL:.1 thR:0 shR:.05;
    .35|hp:0,0,0,0,-.02 thR:-.22 shR:.5 ftR:.1 thL:.04 shL:.05;.525|hp:0,0,0,0,0 thR:-.05 shR:.1 thL:0 shL:.05`) },
  // S'asseoir par terre : on s'accroupit, une main cherche le sol, les jambes se replient (à l'envers : se relever)
  sit_down: { d: 1.1, hold: 1, tr: 1, k: K(`0|${STAND};.35|${SQUAT} uaL:-.9,0,.15 faL:-.5 uaR:-.3,0,.3 faR:-.4;
    .72|hp:-.1,0,0,0,-.68,-.05 sp:.3 ch:.2 hd:-.1 uaR:.5,0,.35 faR:-.2 uaL:-1,0,.1 faL:-.8 th:-2,0,.24 sh:2.5 ft:-.4;1.1|${SIT}`) },
  // S'asseoir sur un siège : le bassin recule, le buste se penche pour garder l'équilibre, puis se redresse
  chair_sit: { d: 0.9, hold: 1, tr: 1, k: K(`0|${STAND};.4|hp:0,0,0,0,-.22,-.14 sp:.5 ch:.1 hd:-.2 ua:-.3,0,.15 fa:-.6 th:-1,0,.1 sh:1.3 ft:-.3;.9|${CHAIR} hd:0 ft:0`) },
  // Se coucher en chien de fusil : accroupi, assis de côté sur une main, puis le flanc
  lie_down: { d: 1.6, hold: 1, tr: 1, k: K(`0|${STAND};.4|${SQUAT} ua:-.8,0,.2 fa:-.5;
    .9|hp:-.35,.45,-.55,0,-.66,0 sp:.3 ch:.2 hd:.1 uaL:-.6,0,.5 faL:-.6 uaR:-1,0,0 faR:-1 th:-1.8,0,.1 sh:2.2 ft:-.35;1.6|${CURL}`) },
  // Passer d'assis à couché (et retour) : on bascule sur un coude
  sit_lie: { d: 1.0, hold: 1, tr: 1, k: K(`0|${SIT};.5|hp:-.5,.5,-.7,0,-.7,0 sp:.3 ch:.2 uaL:-.9,0,.3 faL:-1.3 uaR:-1,0,0 faR:-1.2 th:-1.7,0,.1 sh:2.1 ft:-.35;1|${CURL}`) },
  // Se mettre au lit : assis au bord, on bascule sur les coudes, puis le dos
  bed_in: { d: 1.7, hold: 1, tr: 1, k: K(`0|${STAND};.5|hp:-.15,0,0,0,-.45,0 sp:.12 ch:.05 hd:0 th:-1.5,0,.1 sh:1.5 ft:0 ua:.1,0,.3 fa:-.3;
    1.05|hp:-.9,0,0,0,-.7,0 sp:.3 ch:.2 hd:.3 th:-1,0,.1 sh:.9 ft:.2 ua:.6,0,.3 fa:-1.2;1.7|${BED}`) },
  // Mettre un genou à terre
  kneel_down: { d: 0.8, hold: 1, tr: 1, k: K(`0|${STAND};.35|hp:0,0,0,0,-.25,-.03 sp:.3 ch:.1 thL:-1.1,0,.1 shL:1.4 thR:-.3,0,.1 shR:1.2 ftR:.2 ua:-.3,0,.15 fa:-.5;.8|${KNEE1} sp:.2 ch:.1 ua:-.4,0,.12 fa:-.6`) },
  // Se relever quand on est à terre sur le dos : on roule sur un coude, un genou, on pousse
  get_up: { d: 1.9, k: K(`0|${BACK};.5|hp:-.9,.3,-.3,0,-.72,0 sp:.4 ch:.3 hd:.1 uaL:.4,0,.5 faL:-.4 uaR:-.8,0,.3 faR:-.8 th:-1.2,0,.1 sh:1.4 ft:0;
    1|hp:.1,0,0,0,-.45,0 sp:.5 ch:.2 hd:-.2 uaL:-.5,0,.3 faL:-.5 uaR:-.9,0,.2 faR:-.4 thL:-1.5,0,.1 shL:1.7 thR:-.2,0,.1 shR:1.8 ftR:.4;
    1.5|hp:.1,0,0,0,-.15,0 sp:.3 ch:.1 hd:-.1 th:-.5 sh:.7 ft:-.1 ua:-.2,0,.15 fa:-.4;1.9|${STAND}`) }
};
