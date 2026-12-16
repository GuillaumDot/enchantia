// www/src/clips_def.js — Styles de combat, coups selon la zone visée, esquives et parades qui répondent au coup (format : anim_lib.js).
// Chaque arme a sa garde : le poing monte au menton (boxe), la lame se présente de profil (escrime), la masse et la hache reposent
// sur l'épaule (garde lourde, appuis larges), la lance et le bâton se tiennent à deux mains, pointe basse. Chaque zone a son coup :
// au visage de haut, au corps à l'horizontale, aux jambes en fauchant bas. Chaque coup a sa défense : on bloque un poing de
// l'avant-bras, on rentre la tête sous un crochet, on se baisse sous une lame qui fauche, on saute par-dessus un balayage, on lève
// le fer contre une taille de haut en bas (fight_style.js choisit). « ev » = l'instant où le coup porte.
const K = (s) => s.replace(/\n\s*/g, '');
const Z = 'hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0';
export const DEF = {
  // Gardes (boucles) : on les voit tant que dure le combat, le rebond varie de l'une à l'autre
  guard_box: { d: 0.9, loop: 1, k: K(`0|hp:0,-.4,0,0,-.1,0 sp:.18,.15 ch:.1,.15 hd:.12,.1 thL:-.45,0,.05 shL:.55 ftL:-.05 thR:.3,0,.12 shR:.5 ftR:.1 uaL:-.75,-.55,.05 faL:-2.15 uaR:-.55,-.5,.15 faR:-2.2;
    .45|hp:0,-.4,0,0,-.14,0 sp:.2,.15 thL:-.52,0,.05 shL:.65 thR:.34,0,.12 shR:.6 uaL:-.78,-.55,.05 faL:-2.1 uaR:-.58,-.5,.15 faR:-2.15`) },
  guard_blade: { d: 1.3, loop: 1, k: K(`0|hp:0,-.6,0,0,-.07,0 sp:.06,.2 ch:.04,.25 hd:0,.45 thL:-.4,0,.1 shL:.45 thR:.25,0,.15 shR:.4 ftR:.15 uaR:-1.05,-.15,.15 faR:-.45 uaL:-.3,0,.6 faL:-1.1;
    .65|hp:0,-.6,0,0,-.1,0 sp:.08,.2 thL:-.45,0,.1 shL:.52 thR:.28,0,.15 shR:.46 uaR:-1.1,-.12,.15 faR:-.4 uaL:-.32,0,.62 faL:-1.05`) },
  guard_heavy: { d: 1.6, loop: 1, k: K(`0|hp:0,-.3,0,0,-.13,0 sp:.1,.1 ch:.06,.1 hd:0,.15 thL:-.4,0,.22 shL:.55 thR:.3,0,.25 shR:.5 uaR:-2.1,.2,.55 faR:-1.5 uaL:-.7,-.2,.1 faL:-1.2;
    .8|hp:0,-.32,0,0,-.15,0 sp:.12,.12 thL:-.44,0,.22 shL:.6 thR:.33,0,.25 shR:.55 uaR:-2.15,.2,.55 faR:-1.45 uaL:-.72,-.2,.1 faL:-1.15`) },
  guard_pole: { d: 1.4, loop: 1, k: K(`0|hp:0,-.7,0,0,-.1,0 sp:.1,.15 ch:.05,.2 hd:0,.55 thL:-.5,0,.12 shL:.55 thR:.3,0,.18 shR:.5 uaR:-.45,-.35,.2 faR:-1.25 uaL:-1.15,-.3,.05 faL:-.55;
    .7|hp:0,-.7,0,0,-.13,0 sp:.12,.15 thL:-.55,0,.12 shL:.62 thR:.33,0,.18 shR:.56 uaR:-.48,-.35,.2 faR:-1.2 uaL:-1.18,-.3,.05 faL:-.5`) },
  // Coups aux jambes : on plie les genoux, la lame ou la pointe part bas
  slash_low: { d: 0.86, ev: '.4:hit', k: K(`.22|hp:0,.35,0,0,-.18,0 sp:.25,.3 ch:.1,.3 hd:.2,-.3 uaR:-.9,-1.1,.1 faR:-1.1 uaL:-.4,0,.35 faL:-.9 thL:-.7 shL:.9 thR:.35 shR:.7;
    .42|hp:0,-.35,0,0,-.28,.1 sp:.45,-.35 ch:.2,-.4 hd:.3,.3 uaR:-.55,.6,.8 faR:-.1 uaL:-.2,0,.45 faL:-.7 thL:-1 shL:1.3 thR:.45 shR:.9;.58|uaR:-.4,.75,1 faR:-.1;.86|${Z}`) },
  thrust_low: { d: 0.84, ev: '.38:hit', k: K(`.22|hp:0,-.3,0,0,-.12,-.08 sp:.15,-.25 ch:.05,-.3 hd:.15,.4 uaR:.4,-.3,.2 faR:-1.6 uaL:-1,-.3,.05 faL:-.5 thL:-.45 shL:.7 thR:.2 shR:.5;
    .4|hp:0,.25,0,0,-.3,.25 sp:.45,.25 ch:.2,.3 hd:.3,-.3 uaR:-.75,-.15,.05 faR:-.05 uaL:.3,0,.3 faL:-.6 thL:-1.2 shL:1.5 ftL:.1 thR:.6 shR:.5 ftR:.4;
    .52|hp:0,.25,0,0,-.3,.22 uaR:-.75,-.15,.05 faR:-.08 thL:-1.2 shL:1.5 thR:.6 shR:.5;.84|${Z}`) },
  // Bâton à deux mains : de haut en bas sur le crâne, ou balayage des chevilles
  staff_swing: { d: 0.9, ev: '.42:hit', k: K(`.26|hp:0,-.1,0,0,0,-.04 sp:-.15 ch:-.15 hd:-.1 uaR:-2.8,0,.25 faR:-1 uaL:-2.6,0,-.1 faL:-1.3 thL:-.3 shL:.3 thR:.2 shR:.3;
    .44|hp:0,.05,0,0,-.12,.1 sp:.45 ch:.3 hd:-.2 uaR:-1.2,-.2,.05 faR:-.25 uaL:-1.1,-.3,.05 faL:-.6 thL:-.65 shL:.8 thR:.3 shR:.35;.58|uaR:-.9,-.2,.05 faR:-.2 uaL:-.85,-.3,.05 sp:.5;.9|${Z}`) },
  staff_sweep: { d: 0.95, ev: '.45:hit', k: K(`.25|hp:0,.5,0,0,-.2,0 sp:.2,.35 ch:.1,.3 hd:.15,-.4 uaR:-.6,-1,.2 faR:-.9 uaL:-.9,-1.1,.05 faL:-.8 thL:-.8 shL:1.2 thR:.4 shR:.9;
    .47|hp:0,-.55,0,0,-.32,.05 sp:.45,-.4 ch:.2,-.45 hd:.35,.4 uaR:-.3,.6,.9 faR:-.2 uaL:-.4,.7,.6 faL:-.3 thL:-1.2 shL:1.6 thR:.5 shR:1.1;.62|uaR:-.25,.8,1 uaL:-.3,.85,.8;.95|${Z}`) },
  // Poings : crochet au visage, coup au corps
  hook_r: { d: 0.6, ev: '.28:hit', k: K(`.15|sp:0,-.3 ch:0,-.4 hd:0,.2 uaR:-.6,-.8,.6 faR:-1.7 uaL:-.8,-.4,.05 faL:-2;
    .3|hp:0,.3,0,0,-.04,.04 sp:.05,.35 ch:.05,.5 hd:0,-.3 uaR:-1.45,.4,1.1 faR:-1.5 thL:-.3 shL:.35 thR:.25 shR:.3;.4|uaR:-1.3,.5,1 faR:-1.4;.6|${Z}`) },
  hook_l: { mir: 'hook_r' },
  body_blow: { d: 0.58, ev: '.27:hit', k: K(`.15|hp:0,-.2,0,0,-.1,0 sp:.15,-.2 ch:.05,-.3 uaR:.3,0,.3 faR:-2 uaL:-.8,-.4,.05 faL:-2 thL:-.4 shL:.55 thR:.25 shR:.45;
    .29|hp:0,.25,0,0,-.14,.06 sp:.3,.25 ch:.15,.35 hd:.2,-.2 uaR:-1.05,-.2,.1 faR:-.2 thL:-.55 shL:.75 thR:.3 shR:.5;.38|uaR:-.95,-.2,.1 faR:-.35;.58|${Z}`) },
  // Défenses : la bonne réponse au bon coup
  duck: { d: 0.62, k: K(`.14|hp:0,0,0,0,-.32,-.04 sp:.45 ch:.25 hd:.35 thL:-.95 shL:1.35 thR:-.75 shR:1.3 ftL:.2 ftR:.2 uaL:-1,-.5,.05 faL:-2 uaR:-.8,-.5,.15 faR:-2.1;
    .36|hp:0,0,0,0,-.3,-.04 sp:.42 ch:.22 hd:.3 thL:-.9 shL:1.3 thR:-.7 shR:1.25;.62|${Z}`) },
  slip_l: { d: 0.5, k: K(`.12|hp:0,.1,.12,0,-.08,0 sp:.15,0,.3 ch:.05,0,.2 hd:.1,0,.3 thL:-.3 shL:.45 thR:.1 shR:.3 uaL:-.75,-.55,.05 faL:-2.15 uaR:-.55,-.5,.15 faR:-2.2;.3|hp:0,.1,.1,0,-.07 sp:.12,0,.25 hd:.08,0,.25;.5|${Z}`) },
  slip_r: { mir: 'slip_l' },
  block_high: { d: 0.6, k: K(`.1|sp:.1 ch:.1 hd:.3 uaL:-1.3,-.7,.05 faL:-2.3 uaR:-1.2,-.7,.15 faR:-2.35 thL:-.3 shL:.4 thR:.2 shR:.35;
    .3|sp:.15 ch:.12 hd:.32 uaL:-1.32,-.7,.05 faL:-2.3 uaR:-1.22,-.7,.15 faR:-2.35 hp:0,0,0,0,-.04,-.05;.6|${Z}`) },
  block_low: { d: 0.6, k: K(`.12|hp:0,-.2,0,0,-.06,0 sp:.2 ch:.12 uaL:-.4,-.6,.1 faL:-1.4 uaR:-.3,-.4,.2 faR:-1.5 thL:-.9 shL:.9 thR:.2 shR:.3;.32|thL:-.85 shL:.85 sp:.22;.6|${Z}`) },
  parry_high: { d: 0.62, k: K(`.14|sp:-.05 ch:-.05 hd:.15 uaR:-2.6,-.6,.3 faR:-.5 uaL:-2.2,-.3,-.2 faL:-1.4 thL:-.35 shL:.4 thR:.2 shR:.35;
    .3|hp:0,0,0,0,-.06,-.04 sp:0 uaR:-2.55,-.6,.3 faR:-.45 thL:-.45 shL:.55;.62|${Z}`) },
  parry_low: { d: 0.6, k: K(`.14|hp:0,-.25,0,0,-.08,0 sp:.25,.1 ch:.15 hd:.25 uaR:-.4,.5,.5 faR:-.3 uaL:-.5,0,.4 faL:-1 thL:-.6 shL:.7 thR:.25 shR:.4;.32|sp:.27,.1 uaR:-.38,.55,.5;.6|${Z}`) },
  // Porter et dégainer selon l'emplacement (fil Équipement : l'arme change de main à l'événement « draw » / « sheathe ») :
  // grande arme en travers du dos (main droite par-dessus l'épaule), arme à la hanche droite, arc dans le dos (main gauche).
  draw_back: { d: 0.9, ev: '.4:draw', k: K(`.2|uaR:-2.7,.3,.35 faR:-2 ch:0,.25 hd:0,.2 sp:-.05;.4|uaR:-2.75,.3,.35 faR:-2.05 ch:0,.28;.62|uaR:-2.2,-.3,.4 faR:-.9 ch:0,-.15 sp:.08;.9|${Z}`) },
  sheathe_back: { d: 1, ev: '.6:sheathe', k: K(`.3|uaR:-2.4,-.2,.4 faR:-1 ch:0,-.1;.6|uaR:-2.75,.3,.35 faR:-2.05 ch:0,.28 hd:0,.2 sp:-.05;.75|uaR:-2.6,.3,.35 faR:-1.9;1|${Z}`) },
  draw_belt: { d: 0.95, ev: '.32:draw', k: K(`.2|uaR:.15,.1,.25 faR:-.9 ch:0,-.1 hd:.25;.32|uaR:.18,.1,.25 faR:-.95 hd:.25;.6|uaR:-1.6,-.2,.3 faR:-.9 ch:0,.08 hd:0;.72|uaR:-1.55,-.2,.3 faR:-.85 ch:0,.06;.95|${Z}`) },
  sheathe_belt: { d: 0.85, ev: '.55:sheathe', k: K(`.3|uaR:-.8,-.1,.2 faR:-.6;.55|uaR:.15,.1,.25 faR:-.9 hd:.25 ch:0,-.1;.85|${Z}`) },
  draw_bow: { d: 0.95, ev: '.4:draw', k: K(`.2|uaL:-2.7,.3,.35 faL:-2 ch:0,-.25 hd:0,-.2;.4|uaL:-2.75,.3,.35 faL:-2.05 ch:0,-.28;.65|uaL:-1.3,-.1,.2 faL:-.3 ch:0,.05;.95|${Z}`) },
  sheathe_bow: { d: 1, ev: '.6:sheathe', k: K(`.3|uaL:-1.3,-.1,.2 faL:-.3;.6|uaL:-2.75,.3,.35 faL:-2.05 ch:0,-.28 hd:0,-.2;.75|uaL:-2.6,.3,.35 faL:-1.9;1|${Z}`) },
  adjust_belt: { d: 1.1, k: K(`.25|uaL:.1,0,.25 faL:-1.3 uaR:.1,0,.25 faR:-1.3 hd:.35 sp:.1;.55|hp:0,0,0,0,-.02,0 uaL:.12,0,.28 faL:-1.4 uaR:.12,0,.28 faR:-1.4 hd:.35 sp:.1;.8|uaL:.1,0,.25 faL:-1.3 uaR:.1,0,.25 faR:-1.3 hd:.3 sp:.06;1.1|${Z}`) },
  hop_back: { d: 0.66, k: K(`.1|hp:-.1,0,0,0,-.1,0 sp:.15 thL:-.5 shL:.7 thR:-.4 shR:.7 ua:-.5,0,.4 fa:-1.2;
    .26|hp:-.2,0,0,0,.18,-.25 sp:-.1 thL:-.6 shL:1 ftL:.3 thR:-.5 shR:1 ftR:.3 ua:-.8,0,.6 fa:-.9;.42|hp:-.05,0,0,0,-.12,-.4 thL:-.6 shL:.9 thR:-.5 shR:.9;.66|${Z}`) }
};
