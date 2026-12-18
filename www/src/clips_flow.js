// www/src/clips_flow.js — Passages que le jeu réclame quand « tout peut arriver » (format : anim_lib.js) : enjamber un muret, se
// recevoir d'une chute (dur, ou en roulade), battre des bras dans le vide, planter ses appuis au bout d'une course, et les variantes
// d'un coup, d'une chute ou d'une mort selon la posture du moment. Un homme assis, à genoux, attablé ou couché ne tombe pas comme un
// homme debout : il bascule de là où il est, sans repasser par la pose debout (anim_graph.resolve choisit selon la posture).
import { SIT, CHAIR, BACK, KNEE1 } from './clips_move.js';
const K = (s) => s.replace(/\n\s*/g, '');
const STAND = 'hp:0 sp:0 ch:0 nk:0 hd:0 ua:0 fa:0 ha:0 th:0 sh:0 ft:0';
const FACE = 'hp:1.45,0,0,0,-.8,0 sp:.1 ch:.05 hd:-.45,.7,.1 uaL:.25,0,.35 faL:-.25 uaR:-.4,0,.7 faR:-.9 th:.12,0,.1 sh:.3 ft:.6'; // à plat ventre, la tête de côté
export const FLOW = {
  // Enjamber un muret : une main s'appuie, le bassin monte, les jambes passent de côté, on retombe de l'autre côté
  vault: { d: 1.1, ev: '.25:grab .85:land', k: K(`.2|hp:.2,0,0,0,-.12,.05 sp:.35 ch:.15 hd:-.25 uaL:-1.2,0,.25 faL:-.2 haL:-.9 uaR:-.9,0,.3 faR:-.4 thL:-.8 shL:1.1 thR:.2 shR:.4;
    .5|hp:.3,-.5,.25,0,.35,.25 sp:.25 ch:.1 hd:-.2 uaL:-1.4,0,.15 faL:-.1 haL:-1.1 uaR:-.4,0,.9 faR:-.3 thL:-1.4,0,.3 shL:.6 thR:-1.2,0,.4 shR:.5;
    .85|hp:.1,0,0,0,-.18,.45 sp:.15 ch:.05 hd:-.1 uaL:-.4,0,.4 faL:-.4 uaR:-.3,0,.4 faR:-.4 thL:-.6 shL:.9 thR:-.4 shR:.8 ft:-.2;1.1|${STAND}`) },
  // Se recevoir lourdement : genoux pliés, une main au sol pour amortir, on se redresse en secouant l'épaule
  land_hard: { d: 1.25, ev: '.05:thud', k: K(`.1|hp:0,0,0,0,-.5,-.05 sp:.65 ch:.25 hd:-.3 th:-1.5,0,.25 sh:2.2 ft:-.7 uaL:-.9,0,.4 faL:-.2 haL:-.9 uaR:-.4,0,.6 faR:-.5;
    .45|hp:0,0,0,0,-.38,-.05 sp:.5 ch:.2 hd:-.15 th:-1.2,0,.2 sh:1.8 ft:-.55 uaL:-.6,0,.3 faL:-.3 haL:-.4;
    .85|hp:0,0,0,0,-.08 sp:.12 ch:.05,0,.1 hd:0 th:-.25 sh:.35 ft:-.1 ua:0,0,.2 fa:-.3 ha:0;1.25|${STAND}`) },
  // Roulade de réception : l'épaule touche, le dos roule, on se retrouve accroupi puis debout
  land_roll: { d: 1.35, ev: '.12:thud', k: K(`.08|hp:.3,0,0,0,-.45,.04 sp:.55 ch:.3 hd:.5 th:-1.4,0,.2 sh:2 ft:-.6 ua:-1.6,-.4,.3 fa:-.6;
    .35|hp:1.6,0,.15,0,-.62,.14 sp:.6 ch:.35 hd:.6 th:-1.7,0,.2 sh:2.3 ft:-.3 ua:-1.3,-.6,.2 fa:-1.2;
    .6|hp:3.14,0,.1,0,-.55,.2 sp:.6 ch:.35 hd:.55 th:-1.9,0,.15 sh:2.4 ua:-.9,-.6,.2 fa:-1.4;
    .85|hp:4.9,0,0,0,-.5,.2 sp:.55 ch:.3 hd:.3 th:-1.6,0,.2 sh:2.2 ft:-.6 ua:-1,-.3,.3 fa:-.7;
    1.05|hp:6.283,0,0,0,-.38,.1 sp:.45 ch:.15 hd:-.1 th:-1.3,0,.2 sh:1.9 ft:-.6 ua:-.5,0,.3 fa:-.5;1.35|hp:6.283,0,0,0,0,0 sp:0 ch:0 hd:0 th:0 sh:0 ft:0 ua:0 fa:0`) },
  // Dans le vide : les bras moulinent, les jambes pédalent (chute d'une hauteur, glace qui cède)
  fall_air: { d: 0.8, loop: 1, k: K(`0|hp:-.25,0,0 sp:-.2 ch:-.15 hd:-.3 uaL:-2.3,0,.6 faL:-.4 uaR:-1.4,0,1 faR:-.6 thL:-.9 shL:1.2 thR:-.2 shR:.4;
    .4|hp:-.2,0,0 sp:-.15 ch:-.2 hd:-.25 uaL:-1.4,0,1 faL:-.6 uaR:-2.3,0,.6 faR:-.4 thL:-.2 shL:.4 thR:-.9 shR:1.2`) },
  // Freiner au bout d'une course : la jambe d'avant se plante, le buste part en arrière, les bras rattrapent l'élan
  run_stop: { d: 0.6, k: K(`.12|hp:-.12,0,0,0,-.1,-.08 sp:-.2 ch:-.12 hd:.1 thL:-.65 shL:.25 ftL:.2 thR:.35 shR:.6 ua:-.7,0,.3 fa:-.9;
    .3|hp:-.06,0,0,0,-.06,-.04 sp:-.08 ch:-.05 thL:-.3 shL:.2 thR:.15 shR:.3 ua:-.4,0,.2 fa:-.5;.6|${STAND}`) },
  // Basculer depuis les genoux, jeté sur le dos (coup lourd à genoux)
  topple_kneel: { d: 0.95, hold: 1, tr: 1, next: 'lie_hurt', ev: '.6:thud', k: K(`0|${KNEE1} sp:.12 ch:.05;.25|hp:-.5,0,.2,0,-.5,-.08 sp:-.2 ch:-.2 hd:.25 ua:-1,0,.7 fa:-.6 thL:-1.2 shL:1.4 thR:-.2 shR:1.5;
    .6|hp:-1.3,0,.1,0,-.72,-.2 sp:-.1 hd:.2 ua:-1.8,0,.7 fa:-.6 thL:-.5 shL:.8 thR:-.3 shR:.6;.95|${BACK}`) },
  // Renversé là où l'on était assis : le dos part en arrière, les jambes se lèvent un instant
  topple_sit: { d: 0.85, hold: 1, tr: 1, next: 'lie_hurt', ev: '.55:thud', k: K(`0|${SIT};.3|hp:-.8,0,0,0,-.74,-.05 sp:-.15 ch:-.1 hd:.3 ua:-1.3,0,.7 fa:-.6 th:-1.9,0,.2 sh:1.6 ft:0;
    .85|${BACK}`) },
  // Mourir assis par terre : le buste s'affaisse, on glisse sur le dos
  die_sit: { d: 1.3, hold: 1, k: K(`0|${SIT};.45|hp:-.3,0,.1,0,-.72,-.02 sp:.3 ch:.3 hd:.6,.2,.2 ua:-.3,0,.2 fa:-.3 th:-2.1,0,.25 sh:2.4 ft:-.3;
    1.3|${BACK} hd:.2,.6,-.1`) },
  // Mourir à genoux : on tombe en avant, face contre terre
  die_kneel: { d: 1.2, hold: 1, k: K(`0|${KNEE1} sp:.12;.35|hp:.4,0,0,0,-.5,.05 sp:.45 ch:.3 hd:.5 ua:-.3,0,.2 fa:-.2 thL:-1.2 shL:1.5 thR:.2 shR:1.7;
    .75|hp:1.2,0,0,0,-.72,.2 sp:.2 ch:.1 hd:-.2,.4 uaL:-.6,0,.4 faL:-.3 uaR:-.9,0,.6 faR:-.5 th:-.2,0,.1 sh:.8;1.2|${FACE}`) },
  // Mourir attablé : la tête tombe, les bras glissent, le corps reste sur le siège
  die_chair: { d: 1.4, hold: 1, k: K(`0|${CHAIR};.4|hp:0,0,0,0,-.42,-.02 sp:.25 ch:.2 hd:.5 ua:-.4,0,.2 fa:-.6;1.4|hp:.05,0,.1,0,-.44,0 sp:.35 ch:.3,0,.1 hd:.85,.3,.3 ua:.05,0,.15 fa:-.15 ha:.3 th:-1.54,0,.18 sh:1.5`) },
  // Un coup reçu à terre, couché ou endormi : le buste se cabre, la tête se rejette (le bas du corps reste à sa tenue)
  hit_down: { d: 0.55, k: '.08|ch:-.3,0,.08 nk:-.1 hd:-.15,.3;.25|ch:-.12 nk:-.04 hd:.05,.4;.55|ch:0 nk:0 hd:.13,.43,-.06' }
};
