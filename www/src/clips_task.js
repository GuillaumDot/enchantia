// www/src/clips_task.js — Gestes des métiers et des systèmes du monde (format : anim_lib.js) : crocheter une serrure, écouter à une
// porte, pousser, tirer, soulever et porter une charge lourde, forcer en vain, mener un attelage assis sur le banc, claquer les rênes,
// tourner le treuil d'une herse, sonner la cloche, souffler dans la corne, allumer et brandir une torche, écrire debout ou assis,
// cacheter, clouer une affiche. Les charges (pousser, tirer, porter) ne prennent que le buste et les bras : les jambes marchent
// dessous (anim_graph.KEEP_WALK) ; les tâches assises ou accroupies ont leur posture (anim_graph.poseOf).
import { CHAIR } from './clips_move.js';
const K = (s) => s.replace(/\n\s*/g, '');
const CROUCH = 'hp:0,0,0,0,-.36,-.1 sp:.38 th:-1.3,0,.2 sh:1.9 ft:-.62';
export const TASK = {
  // Crocheter : accroupi devant la serrure, la main gauche tient la clé de tension, la droite gratte les goupilles du poignet
  pick_lock: { d: 1.2, loop: 1, ev: '.3:pick .9:pick', k: K(`0|${CROUCH} ch:.12 hd:.08,.12 uaL:-1.15,-.35,.12 faL:-.85 haL:.1 uaR:-1.2,-.2,.15 faR:-.95 haR:.25,0,.15;
    .3|haR:-.15,0,-.1 faR:-1 hd:.1,.15;.6|haR:.2,0,.12 faR:-.92 hd:.06,.1;.9|haR:-.1,0,-.15 faR:-.98`) },
  // Écouter à une porte : le buste penché de côté, l'oreille contre le bois, une main à plat
  listen_door: { d: 3, k: K(`.5|sp:.12,0,.22 ch:.06,0,.18 hd:.05,-.35,.4 uaL:-1.25,0,.35 faL:-.35 haL:-.9 thL:-.15 shL:.2;
    2.4|sp:.12,0,.24 ch:.07,0,.2 hd:.05,-.38,.42 uaL:-1.25,0,.35 faL:-.35 haL:-.9;3|sp:0 ch:0 hd:0 uaL:0 faL:0 haL:0 thL:0 shL:0`) },
  // Pousser une charge lourde (charrette, tonneau, rocher) : buste couché vers l'avant, bras tendus, les jambes marchent dessous
  push_heavy: { d: 1.2, loop: 1, k: '0|ch:.38 nk:.1 hd:-.35 ua:-1.45,0,.12 fa:-.45 ha:-.6;.6|ch:.42 hd:-.38 uaL:-1.4,0,.12 uaR:-1.5,0,.12' },
  // Tirer, traîner à reculons : les mains basses agrippent, le buste se renverse
  pull_drag: { d: 1.3, loop: 1, k: '0|ch:-.22 nk:-.05 hd:.25 ua:-.85,-.2,.12 fa:-.3 ha:.6;.65|ch:-.28 hd:.28 uaL:-.8,-.2,.12 uaR:-.9,-.2,.12' },
  // Soulever lourd avec les jambes : on s'accroupit dos droit, les mains saisissent, on se redresse la charge contre soi
  lift_heavy: { d: 1.6, next: 'carry_heavy', ev: '.6:grab', k: K(`.45|hp:0,0,0,0,-.42,-.08 sp:.35 ch:.15 hd:-.2 th:-1.35,0,.25 sh:1.95 ft:-.6 ua:-1.1,-.2,.15 fa:-.3 ha:.3;
    .7|hp:0,0,0,0,-.42,-.08 sp:.38 ch:.18 hd:-.15 th:-1.35,0,.25 sh:1.95 ft:-.6 ua:-1,-.25,.12 fa:-.5 ha:.6;
    1.2|hp:0,0,0,0,-.08,-.02 sp:.05 ch:-.08 hd:0 th:-.25,0,.08 sh:.35 ft:-.1 ua:-.65,-.35,.1 fa:-1.25 ha:.4;
    1.6|hp:0 sp:0 ch:-.12 hd:-.02 th:0 sh:0 ft:0 ua:-.55,-.35,.1 fa:-1.35 ha:.4`) },
  // Porter lourd à deux mains devant soi, le buste en arrière pour faire contrepoids ; gardé en marchant
  carry_heavy: { d: 1.8, loop: 1, k: '0|ch:-.12 hd:-.02 ua:-.55,-.35,.1 fa:-1.35 ha:.4;.9|ch:-.15 hd:0 ua:-.53,-.35,.1 fa:-1.38' },
  // Forcer en vain : arc-bouté, le corps tremble, puis on lâche (objet trop lourd, charrette embourbée)
  strain: { d: 1.9, k: K(`.35|hp:0,0,0,0,-.15,.06 sp:.5 ch:.25 hd:-.3 ua:-1.35,0,.12 fa:-.6 ha:-.5 thL:-.75 shL:.85 thR:.45 shR:.45 ftR:.3;
    .55|sp:.53 ch:.27 ua:-1.38,0,.12;.75|sp:.5 ch:.25 ua:-1.35,0,.12;.95|sp:.54 ch:.28 ua:-1.39,0,.12;1.15|sp:.5 ch:.25 ua:-1.35,0,.12;
    1.9|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 ha:0 thL:0 shL:0 thR:0 shR:0 ftR:0`) },
  // Mener l'attelage, assis sur le banc : les mains aux rênes, le buste suit les cahots
  drive_reins: { d: 2.4, loop: 1, k: `0|${CHAIR} ch:.06 hd:-.05 ua:-.7,-.25,.12 fa:-1.15 ha:.2;.6|hp:0,0,0,0,-.4,-.02 ch:.09;1.2|hp:0,0,0,0,-.42,-.02 ch:.05 hd:-.08;1.8|hp:0,0,0,0,-.4,-.02 ch:.08` },
  // Claquer les rênes : les deux mains montent et retombent d'un coup sec (assis ou debout)
  whip_reins: { d: 0.8, ev: '.35:crack', k: '.2|ua:-.95,-.25,.12 fa:-1.5 ch:-.05;.35|ua:-.45,-.25,.12 fa:-.9 ch:.08;.8|ua:0 fa:0 ch:0' },
  // Tourner le treuil (herse, puits, pont-levis) : les mains décrivent un cercle, le buste pèse à chaque tour
  crank: { d: 1.6, loop: 1, k: K(`0|ch:.2 hd:-.1 ua:-1.3,-.15,.1 fa:-.55;.4|ch:.28 ua:-.95,-.15,.1 fa:-.4;.8|ch:.22 ua:-.7,-.15,.1 fa:-1.2;
    1.2|ch:.12 ua:-1.1,-.15,.1 fa:-1.45`) },
  // Sonner la cloche : les bras saisissent la corde au-dessus de la tête et tirent, les genoux plient à chaque coup
  ring_bell: { d: 1.4, loop: 1, ev: '.7:bell', k: K(`0|hp:0,0,0,0,0 sp:-.05 ch:-.1 hd:-.3 ua:-2.75,-.3,.15 fa:-.35 ha:.5 th:0 sh:0;
    .7|hp:0,0,0,0,-.18,-.02 sp:.12 ch:.08 hd:-.05 ua:-1.8,-.3,.15 fa:-1.1 ha:.5 th:-.45,0,.08 sh:.7 ft:-.15`) },
  // Souffler dans la corne : elle monte à la bouche, la tête se renverse, le son dure
  blow_horn: { d: 2.4, ev: '.6:horn', k: '.45|uaR:-1.5,-.55,.15 faR:-2.1 haR:.2 uaL:-.8,-.6,.1 faL:-1.8 hd:-.35 ch:-.15;1.8|uaR:-1.6,-.55,.15 faR:-2 hd:-.42 ch:-.2;2.4|uaR:0 faR:0 haR:0 uaL:0 faL:0 hd:0 ch:0' },
  // Allumer une torche : tenue haute à droite, la gauche approche la braise ; on souffle dessus
  light_torch: { d: 1.9, ev: '.95:light', k: '.4|uaR:-1.1,-.2,.15 faR:-1.3 haR:.2 hd:.15,.1;.8|uaL:-1.1,-.5,.1 faL:-1.4 hd:.2,.05 ch:.08;1.2|uaL:-1.15,-.5,.1 faL:-1.35 hd:.15;1.9|uaR:0 faR:0 haR:0 uaL:0 faL:0 hd:0 ch:0' },
  // Brandir la torche bien haut (alerte de nuit, éclairer au loin)
  torch_raise: { d: 2.2, k: '.45|uaR:-2.7,0,.25 faR:-.3 haR:.2 hd:-.25 ch:-.08;1.6|uaR:-2.65,0,.28 faR:-.35 hd:-.2,.2 ch:-.06;2.2|uaR:0 faR:0 haR:0 hd:0 ch:0' },
  // Écrire debout au pupitre : la gauche tient la feuille, la plume court, la tête suit la ligne
  write_desk: { d: 2.2, loop: 1, ev: '.4:quill 1.5:quill', k: K(`0|ch:.25 hd:.45,.08 uaL:-.75,-.4,.1 faL:-1.25 haL:-.2 uaR:-.8,-.45,.1 faR:-1.35 haR:.3;
    .55|hd:.47,-.04 uaR:-.75,-.52,.1 faR:-1.4 haR:.1;1.1|hd:.46,.06 uaR:-.82,-.45,.1 faR:-1.32 haR:.35;1.65|hd:.48,-.05 uaR:-.76,-.55,.1 faR:-1.42 haR:.1`) },
  // Écrire assis à une table : la même main qui court, les jambes sous la table
  write_sit: { d: 2.2, loop: 1, ev: '.4:quill 1.5:quill', k: K(`0|${CHAIR} sp:.2 ch:.2 hd:.42,.08 uaL:-.7,-.4,.1 faL:-1.3 haL:-.2 uaR:-.75,-.45,.1 faR:-1.4 haR:.3;
    .55|hd:.45,-.04 uaR:-.7,-.52,.1 faR:-1.45 haR:.1;1.1|hd:.44,.06 uaR:-.77,-.45,.1 faR:-1.37 haR:.35;1.65|hd:.46,-.05 uaR:-.71,-.55,.1 faR:-1.47 haR:.1`) },
  // Cacheter une lettre : le poing presse le sceau dans la cire chaude
  seal_letter: { d: 1.3, ev: '.6:seal', k: '.3|ch:.2 hd:.4 uaR:-.9,-.4,.1 faR:-1.6 haR:.3 uaL:-.6,-.4,.1 faL:-1.3;.6|uaR:-.75,-.4,.1 faR:-1.25 ch:.24;.9|uaR:-.85,-.4,.1 faR:-1.55;1.3|ch:0 hd:0 uaR:0 faR:0 haR:0 uaL:0 faL:0' },
  // Clouer une affiche : la gauche la tient haut contre le mur, la droite frappe trois fois
  post_notice: { d: 2.2, ev: '.8:knock 1.15:knock 1.5:knock', k: K(`.4|uaL:-2.2,-.3,.15 faL:-.5 haL:-.8 uaR:-1.9,-.2,.2 faR:-1.7 hd:-.2 ch:-.05;
    .8|uaR:-1.85,-.2,.15 faR:-.9;.97|faR:-1.7;1.15|faR:-.9;1.32|faR:-1.7;1.5|faR:-.9;2.2|uaL:0 faL:0 haL:0 uaR:0 faR:0 hd:0 ch:0`) }
};
