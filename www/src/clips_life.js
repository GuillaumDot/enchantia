// www/src/clips_life.js — Gestes de la vie de tous les jours (format : anim_lib.js) : saluer, manger, boire, dormir au lit, prier,
// pleurer un mort, se réchauffer, s'étirer, réfléchir… Un geste qui ne cite ni bassin ni jambes ne prend que le haut du corps : il se
// joue debout, assis ou en marchant. Les tenues assises ou à genoux reprennent la pose exacte des clips du modèle (clips_move.js).
import { SIT, CHAIR, KNEE1, KNEE2, BED } from './clips_move.js';
const K = (s) => s.replace(/\n\s*/g, '');
const MOUTH = 'uaR:-1.21,-.23,-.71 faR:-2.82 haR:.4', BOWL = 'uaL:-.25,-.5,.05 faL:-1.5 haL:-.2', LAP = 'uaR:-.3,-.45,.05 faR:-1.45 haR:0';
const SITL = SIT.replace(/ ua:\S+ fa:\S+/, ''), CHL = CHAIR.replace(/ uaL:\S+ faL:\S+ uaR:\S+ faR:\S+/, ''); // jambes et bassin seuls
export const LIFE = {
  // Saluer de la main : le bras monte, l'avant-bras balance trois fois, la tête s'incline
  wave: { d: 1.9, k: K(`.35|uaR:-.35,1.25,1.35 faR:-1.25 haR:0,0,.2 hd:.04,0,.07 ch:0,0,-.04;.58|faR:-1.85 haR:0,0,-.25;.81|faR:-1.15 haR:0,0,.25;
    1.04|faR:-1.85 haR:0,0,-.25;1.3|uaR:-.35,1.25,1.35 faR:-1.2 haR:0,0,.2 hd:.04,0,.07 ch:0,0,-.04;1.9|uaR:0 faR:0 haR:0 hd:0 ch:0`) },
  nod: { d: 0.9, k: '.2|hd:.3 nk:.06;.42|hd:-.04;.62|hd:.2;.9|hd:0 nk:0' },
  shake_head: { d: 1.2, k: '.2|hd:.04,.42;.48|hd:.04,-.42;.76|hd:.03,.3;1|hd:0,-.12;1.2|hd:0' },
  // S'incliner, la main sur le cœur
  bow: { d: 1.7, k: K(`.55|hp:0,0,0,0,-.03,-.07 sp:.5 ch:.3 hd:.22 uaR:-.55,-.95,.05 faR:-2.05 uaL:.1,0,.08 faL:-.2 th:-.22 sh:.06;
    1|hp:0,0,0,0,-.03,-.07 sp:.5 ch:.3 hd:.22 uaR:-.55,-.95,.05 faR:-2.05 th:-.22 sh:.06;1.7|hp:0 sp:0 ch:0 hd:0 uaR:0 faR:0 uaL:0 faL:0 th:0 sh:0`) },
  // Le poing sur la poitrine (gardes, soldats)
  salute: { d: 1.3, k: '.3|uaR:-.55,-.95,.05 faR:-2.05 haR:.2 hd:.14 ch:.05;.85|uaR:-.55,-.95,.05 faR:-2.05 haR:.2 hd:.14 ch:.05;1.3|uaR:0 faR:0 haR:0 hd:0 ch:0' },
  shrug: { d: 1.2, k: '.35|ua:-.2,.9,.32 fa:-1.15 ha:-.35 hd:.05,0,.13 ch:-.05;.75|ua:-.2,.9,.32 fa:-1.15 ha:-.35 hd:.05,0,.13 ch:-.05;1.2|ua:0 fa:0 ha:0 hd:0 ch:0' },
  point: { d: 1.6, k: '.35|uaR:-1.45,0,.08 faR:-.12 ch:.06,.22 hd:0,-.1;1.1|uaR:-1.42,0,.08 faR:-.1 ch:.06,.22 hd:0,-.1;1.6|uaR:0 faR:0 ch:0 hd:0' },
  // « Viens par ici » : paume vers le haut, l'avant-bras se replie deux fois
  beckon: { d: 1.5, k: '.3|uaR:-.95,.9,.12 faR:-.6 haR:-.3;.55|faR:-1.75 haR:.4;.8|faR:-.65 haR:-.3;1.05|faR:-1.75 haR:.4;1.5|uaR:0 faR:0 haR:0' },
  clap: { d: 0.5, loop: 1, k: '0|ua:-.7,-.58,.05 fa:-1.5 ch:-.03 hd:-.05;.25|ua:-.7,-.15,.1 fa:-1.45 ch:0' },
  // Bras au ciel, deux fois
  cheer: { d: 1.7, k: K(`.3|ua:-2.75,0,.4 fa:-.3 ch:-.12 hd:-.2 hp:0,0,0,0,.03 th:0 sh:0;.6|ua:-2.2,0,.5 fa:-1.1 hp:0,0,0,0,-.05 th:-.2 sh:.4;
    .9|ua:-2.8,0,.35 fa:-.25 ch:-.12 hd:-.2 hp:0,0,0,0,.03 th:0 sh:0;1.7|ua:0 fa:0 ch:0 hd:0 hp:0`) },
  laugh: { d: 1.6, k: K(`.25|ch:-.16 hd:-.28 uaR:-.3,-.8,.05 faR:-1.5 uaL:-.1,0,.12 faL:-.4;.45|ch:-.08 hd:-.18;.65|ch:-.17 hd:-.3;.85|ch:-.07 hd:-.16;
    1.05|ch:-.14 hd:-.24 uaR:-.3,-.8,.05 faR:-1.5;1.6|ch:0 hd:0 uaR:0 faR:0 uaL:0 faL:0`) },
  // Bâiller : une main devant la bouche, l'autre bras s'étire
  yawn: { d: 2.7, k: K(`.7|${MOUTH.replace('-2.82', '-2.6')} uaL:-.4,0,1.2 faL:-.5 ch:-.14 hd:-.3;1.6|${MOUTH.replace('-2.82', '-2.6')} uaL:-.6,0,1.45 faL:-.15 ch:-.2 hd:-.4;
    2.7|uaR:0 faR:0 haR:0 uaL:0 faL:0 ch:0 hd:0`) },
  stretch: { d: 3, k: K(`.9|ua:-2.9,0,.3 fa:-.9 ch:-.1 hd:-.15 sp:-.05;1.8|ua:-3,0,.5 fa:-.15 ch:-.22 hd:-.3 sp:-.12;2.3|ua:-1.5,0,1.2 fa:-.3 ch:-.1 hd:-.1 sp:-.04;
    3|ua:0 fa:0 ch:0 hd:0 sp:0`) },
  scratch_head: { d: 2.1, k: '.5|uaR:-2.45,0,.55 faR:-2.25 hd:.16,0,-.1;.75|faR:-2.05;1|faR:-2.3;1.25|faR:-2.05;1.5|uaR:-2.45,0,.55 faR:-2.25 hd:.16,0,-.1;2.1|uaR:0 faR:0 hd:0' },
  // Réfléchir : une main au menton, l'autre bras soutient le coude
  think: { d: 4, loop: 1, k: '0|uaR:-.75,-.5,-.15 faR:-2.5 haR:.3 uaL:-.25,-1.1,.1 faL:-1.5 hd:.12,.1 ch:.04;2|uaR:-.77,-.5,-.15 faR:-2.45 hd:.1,-.14,.05 ch:.06' },
  arms_crossed: { d: 3.6, loop: 1, k: '0|uaL:-.3,-1.1,.12 faL:-1.55 uaR:-.4,-1.2,.12 faR:-1.72 ch:-.04 hd:0;1.8|uaL:-.32,-1.1,.12 faL:-1.57 uaR:-.42,-1.2,.12 faR:-1.74 ch:-.02 hd:.02' },
  hands_hips: { d: 3.8, loop: 1, k: '0|ua:.18,-.9,.62 fa:-1.45 ch:-.05 hd:0;1.9|ua:.2,-.9,.64 fa:-1.47 ch:-.03 hd:0,.08' },
  // Grelotter : bras serrés contre soi, épaules rentrées, petit tremblement (gardé en marchant)
  shiver: { d: 0.42, loop: 1, k: '0|ua:-.4,-1.05,.05 fa:-1.95 ch:.2,.03 hd:.16;.21|ua:-.42,-1.05,.05 fa:-1.9 ch:.22,-.03 hd:.14' },
  // Les mains au feu : paumes tendues, puis frottées
  warm_hands: { d: 3.2, loop: 1, k: K(`0|ua:-1.08,0,-.05 fa:-.7 ha:-.55 ch:.14 hd:.1;1.4|ua:-1.05,0,-.03 fa:-.72 ha:-.5 ch:.16;1.8|ua:-.8,-.5,0 fa:-1.3 ha:0 ch:.12;
    2|uaL:-.88,-.5,0 uaR:-.72,-.5,0;2.2|uaL:-.72,-.5,0 uaR:-.88,-.5,0;2.4|uaL:-.88,-.5,0 uaR:-.72,-.5,0;2.7|ua:-.8,-.5,0 fa:-1.3 ha:0`) },
  wipe_brow: { d: 1.6, k: '.45|uaR:-1.55,-.3,-.95 faR:-2.3 hd:.18,.12;1|uaR:-1.55,-.3,-.35 faR:-2.3 hd:.18,-.12;1.6|uaR:0 faR:0 hd:0' },
  cough: { d: 1.3, k: K(`.25|${MOUTH.replace('-2.82', '-2.55')} ch:.12 hd:.1;.42|ch:.3 hd:.22;.58|ch:.14 hd:.1;.74|ch:.3 hd:.22;.92|${MOUTH.replace('-2.82', '-2.55')} ch:.12 hd:.1;1.3|uaR:0 faR:0 haR:0 ch:0 hd:0`) },
  look_around: { d: 3.2, k: '.6|hd:0,.7 ch:0,.2;1.3|hd:.03,.72 ch:0,.2;2|hd:0,-.7 ch:0,-.2;2.6|hd:.03,-.68 ch:0,-.2;3.2|hd:0 ch:0' },
  // Manger debout : une main tient le pain ou l'écuelle, l'autre porte à la bouche, on mâche
  eat: { d: 2.6, loop: 1, ev: '.75:bite', k: K(`0|${BOWL} ${LAP} hd:.2 ch:.06;.5|${LAP};.8|${MOUTH} hd:.05;1.15|${MOUTH} hd:.05;1.6|${LAP} hd:.14;1.85|hd:.1;2.1|hd:.16;2.35|hd:.1`) },
  sit_eat: { d: 2.8, loop: 1, ev: '.8:bite', k: K(`0|${SITL} ${BOWL} ${LAP} hd:.22;.55|${LAP};.85|${MOUTH} hd:.06;1.2|${MOUTH} hd:.06;1.65|${LAP} hd:.16;1.95|hd:.1;2.25|hd:.17;2.5|hd:.1`) },
  sit_drink: { d: 3.6, loop: 1, ev: '1:sip', k: K(`0|${SITL} uaL:-.9,0,-.1 faL:-.9 ${LAP} hd:.05;.6|${LAP} hd:.05;1|${MOUTH} hd:-.3;1.6|${MOUTH} hd:-.4;2.2|${LAP} hd:.05`) },
  // À table : penché sur l'écuelle, un avant-bras posé, la cuillère monte et redescend
  chair_eat: { d: 2.8, loop: 1, ev: '.8:bite', k: K(`0|${CHL} sp:.24 ch:.12 uaL:-.85,0,-.1 faL:-1.05 uaR:-.9,0,-.15 faR:-1 hd:.2;.5|uaR:-.9,0,-.15 faR:-1 hd:.2;.85|${MOUTH} hd:.1;
    1.2|${MOUTH} hd:.1;1.65|uaR:-.9,0,-.15 faR:-1 haR:0 hd:.2;2.2|hd:.14`) },
  chair_drink: { d: 3.8, loop: 1, ev: '1.1:sip', k: K(`0|${CHL} sp:.1 ch:.05 uaL:-.85,0,-.1 faL:-1.05 uaR:-.9,0,-.05 faR:-1 hd:0;.7|uaR:-.9,0,-.05 faR:-1 haR:0 hd:0;
    1.1|${MOUTH} hd:-.3 sp:.02;1.7|${MOUTH} hd:-.42 sp:0;2.3|uaR:-.9,0,-.05 faR:-1 haR:0 hd:0 sp:.1`) },
  // Dormir au lit, sur le dos : la poitrine se soulève, la tête roule un peu
  sleep_bed: { d: 4.4, loop: 1, k: `0|${BED};2.2|ch:-.05 hd:.1,.26 uaL:.05,-1.4,.19` },
  // Assis près du feu, les mains tendues
  sit_warm: { d: 3.4, loop: 1, k: `0|${SITL} sp:.3 ua:-1.3,0,0 fa:-.45 ha:-.55 hd:-.1;1.7|sp:.33 ua:-1.27,0,-.04 fa:-.5 hd:-.06` },
  // Mendier : assis, une main tendue paume en l'air
  beg: { d: 3, loop: 1, k: `0|${SITL} sp:.28 uaL:-.9,0,.05 faL:-.9 uaR:-1.15,.9,.1 faR:-.55 haR:-.3 hd:-.12;1.5|uaR:-1.22,.9,.1 faR:-.45 hd:-.2` },
  kneel: { d: 3.4, loop: 1, k: `0|${KNEE1} sp:.12 ch:.05 uaL:-.75,0,-.05 faL:-.75 uaR:-.1,0,.1 faR:-.3 hd:.05;1.7|sp:.14 ch:.07 hd:.08` },
  // Prier à deux genoux, mains jointes, tête basse
  pray: { d: 4, loop: 1, k: `0|${KNEE2} sp:.12 ch:.08 ua:-.5,-.65,.05 fa:-2.05 ha:-.3 hd:.32;2|sp:.16 ch:.1 hd:.4 ua:-.52,-.65,.05` },
  // Pleurer un mort : assis sur les talons, le visage dans les mains, les épaules secouées
  mourn: { d: 1.6, loop: 1, k: K(`0|hp:0,0,0,0,-.6,-.06 th:.1,0,.1 sh:2.3 ft:.6 sp:.5 ch:.32 hd:.4 ua:-.9,-.5,.05 fa:-2.6;.4|ch:.4 hd:.46;.6|ch:.33;.8|ch:.41 hd:.44;1.1|ch:.3 hd:.4`) },
  // Lire : le livre tenu à deux mains, une page tournée de temps à autre
  read: { d: 5, loop: 1, k: '0|uaL:-.45,-.45,.05 faL:-1.75 uaR:-.45,-.45,.05 faR:-1.75 hd:.36,.06 ch:.06;2.2|hd:.4,-.08;3.6|uaR:-.45,-.45,.05 faR:-1.75;4|uaR:-.5,-.8,.05 faR:-1.9;4.4|uaR:-.45,-.45,.05 faR:-1.75 hd:.36,.06' },
  // Lire un rouleau (feuille, rôle, supplique) : tenu des deux mains par ses bouts, les yeux descendent la page ; une carte : dépliée bas
  // et large, le buste penché, le regard va d'un bord à l'autre (fil des écrits, ui_read.js)
  read_scroll: { d: 5, loop: 1, k: '0|uaL:-.5,-.2,.15 faL:-1.45 uaR:-.5,-.2,.15 faR:-1.45 hd:.3,0 ch:.05;1.6|hd:.38,.04;3.2|hd:.46,-.03 uaL:-.48,-.2,.16 uaR:-.48,-.2,.16;4.4|uaL:-.5,-.2,.15 faL:-1.45 uaR:-.5,-.2,.15 faR:-1.45 hd:.3,0' },
  read_map: { d: 6, loop: 1, k: '0|uaL:-.62,-.08,.22 faL:-.95 uaR:-.62,-.08,.22 faR:-.95 hd:.52,0 ch:.14;1.5|hd:.55,.2;3|hd:.6,0 ch:.16;4.5|hd:.55,-.2;5.4|uaL:-.62,-.08,.22 faL:-.95 uaR:-.62,-.08,.22 faR:-.95 hd:.52,0 ch:.14' },
  // Lire un panneau d'affichage (boards.js) : debout devant les planches, l'index suit les lignes d'une feuille, la tête va d'un avis à l'autre
  read_board: { d: 6.4, loop: 1, k: '0|uaR:-.1,0,.08 faR:-.2 haR:0 uaL:-.05,0,.06 faL:-.15 hd:.02,.22 ch:0,.06;1.1|uaR:-1.3,-.05,.1 faR:-.45 haR:-.25 hd:0,.16 ch:0,.1;2.3|uaR:-1.24,.14,.1 faR:-.5 haR:-.2 hd:.04,-.1 ch:0,.02;3.3|uaR:-.1,0,.08 faR:-.2 haR:0 hd:.02,-.24 ch:0,-.06;4.4|hd:-.04,-.04 ch:0,0;5.4|uaR:-.1,0,.08 faR:-.2 haR:0 hd:.02,.18 ch:0,.05' },
  // Danser à la fête : le bassin balance, les bras montent tour à tour, petits pas
  dance: { d: 1.6, loop: 1, k: K(`0|hp:0,.12,.06,.04,-.04 sp:0,-.1,-.06 ch:0,-.1 uaL:-1.9,0,.5 faL:-1 uaR:-.3,0,.4 faR:-1.2 thL:-.35 shL:.6 thR:0 shR:.12;.4|hp:0,0,0,0,0 thL:0 shL:.1 thR:0 shR:.1;
    .8|hp:0,-.12,-.06,-.04,-.04 sp:0,.1,.06 ch:0,.1 uaR:-1.9,0,.5 faR:-1 uaL:-.3,0,.4 faL:-1.2 thR:-.35 shR:.6 thL:0 shL:.12;1.2|hp:0,0,0,0,0 thR:0 shR:.1 thL:0 shL:.1`) }
};
