// www/src/clips_fall.js — Tomber et se relever (format : anim_lib.js). Assommé (knock_out) : aucun réflexe de bras, la tête tombe
// en avant puis roule sur le côté, le corps s'écrase ; à terre inconscient (lie_ko), seul le souffle bouge. Se relever en trois
// vitesses (hit_read.upOf choisit, anim_graph répond) : get_up (lent), get_up_fast (urgent : le même plus vif, la tête devant,
// hit_body.js), get_up_hurt (blessé : roulé sur le côté, appui sur un coude, un genou à terre, une main au sol puis sur le genou,
// l'autre serrée sur la plaie). Hors d'haleine (hands_knees) : plié, les mains sur les genoux (fight_tire.js, fatigue > 0,85). Se recevoir
// d'une chute : land_soft, land_crouch (climb_land.js ; land_roll, land_hard dans clips_flow).
import { MOVE, BACK, KNEE1 } from './clips_move.js';
const K = (s) => s.replace(/\n\s*/g, '');
const STAND = 'hp:0 sp:0 ch:0 nk:0 hd:0 ua:0 fa:0 ha:0 th:0 sh:0 ft:0', WOUND = 'uaR:-.3,-.95,.05 faR:-1.45';
const LIE_KO = 'hp:-1.57,0,0,0,-.8,0 sp:-.05 ch:0 hd:.1,.7,-.1 uaL:-.15,0,.35 faL:-.15 uaR:-1.92,0,.96 faR:-.3 thL:-.1,0,.12 shL:.15 ftL:.5 thR:.05,0,.18 shR:.1 ftR:.55';
export const FALL_CLIPS = {
  // Assommé : les genoux cèdent, la tête tombe, le corps part en arrière bras ballants et frappe le sol
  knock_out: { d: 1, hold: 1, tr: 1, next: 'lie_ko', ev: '.72:thud', k: K(`0|${STAND};.15|hp:-.15,0,0,0,-.08,-.05 sp:.1 ch:.1 hd:.45 ua:.1,0,.15 fa:-.2 th:-.1 sh:.5;
    .45|hp:-.6,0,0,0,-.5,-.2 sp:-.05 ch:0 hd:.5 ua:.3,0,.25 fa:-.15 th:-.6,0,.1 sh:1.1;.75|hp:-1.4,0,0,0,-.78,-.25 sp:0 hd:-.2,.3 ua:-.9,0,.6 fa:-.2 th:-.4,0,.12 sh:.5 ft:.4;1|${LIE_KO}`) },
  // À terre sans connaissance : le souffle seul
  lie_ko: { d: 4, loop: 1, k: `0|${LIE_KO};2|${LIE_KO} ch:-.03 hd:.1,.72,-.1` },
  // Se relever vite : le même geste que get_up, plus vif
  get_up_fast: Object.assign({}, MOVE.get_up, { rate: 1.4 }),
  // Se relever blessé : sur le côté, sur un coude, un genou à terre, une main au sol, l'autre sur la plaie, debout plié
  get_up_hurt: { d: 2.6, k: K(`0|${BACK};.45|hp:-1.2,.5,-.2,0,-.75,0 sp:.15 ch:.2,.2 hd:.2,.2 uaL:-.3,0,.9 faL:-.3 ${WOUND} th:-.8,0,.1 sh:1.1;
    .9|hp:-.75,.35,-.25,0,-.7,0 sp:.45 ch:.3 hd:.15 uaL:.5,0,.55 faL:-.2 ${WOUND} thL:-1.3,0,.1 shL:1.6 thR:-.6,0,.1 shR:1.2;
    1.4|${KNEE1} sp:.55 ch:.3 hd:.3 uaL:-.9,0,.1 faL:-.15 ${WOUND};
    1.85|hp:0,0,0,0,-.3,.02 thL:-1.1,0,.1 shL:1.2 ftL:0 thR:-.1,0,.1 shR:1.1 ftR:.3 sp:.45 ch:.25 hd:.15 uaL:-.5,0,.2 faL:-.8 ${WOUND};
    2.25|hp:0,0,0,0,-.1,0 th:-.3 sh:.5 ft:-.05 sp:.25 ch:.2 hd:.1 uaL:-.2,0,.15 faL:-.4 ${WOUND};2.6|${STAND}`) },
  // Se recevoir (climb_land.js) : jusqu'à 1,2 m les genoux plient (0,6 rad), le bassin descend de 15 cm ; jusqu'à 2,5 m, une main au sol
  land_soft: { d: 0.35, ev: '.02:thud', k: K(`0|hp:0,0,0,0,-.12,0 sp:.15 ch:.05 hd:-.1 th:-.55 sh:.9 ft:-.35 ua:-.25,0,.25 fa:-.3;.1|hp:0,0,0,0,-.15,0 sp:.2 th:-.6 sh:1 ft:-.4;.35|${STAND}`) },
  land_crouch: { d: 0.9, ev: '.02:thud', k: K(`0|hp:.2,0,0,0,-.4,.05 sp:.45 ch:.2 hd:-.3 th:-1.3,0,.2 sh:1.9 ft:-.6 uaR:-.9,0,.2 faR:-.2 haR:-.8 uaL:-.4,0,.5 faL:-.5;
    .3|hp:.22,0,0,0,-.45,.05 sp:.5 ch:.22 hd:-.2 th:-1.35,0,.2 sh:2 ft:-.62;.6|hp:.1,0,0,0,-.2,0 sp:.25 ch:.1 hd:-.1 th:-.7 sh:1.1 ft:-.4 ua:-.3,0,.2 fa:-.3 ha:0;.9|${STAND}`) },
  // Hors d'haleine : plié, les mains sur les genoux, le dos qui se soulève
  hands_knees: { d: 2.4, k: K(`.4|hp:0,0,0,0,-.12,-.04 sp:.45 ch:.25 hd:-.25 ua:-.55,0,.12 fa:-.35 th:-.35 sh:.55 ft:-.1;1.2|sp:.5 ch:.3 hd:-.2;
    1.9|sp:.45 ch:.24 hd:-.24;2.4|${STAND}`) }
};
