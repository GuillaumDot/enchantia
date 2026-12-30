// www/src/clips_crowd.js — Le corps parmi les autres et contre les choses (format : anim_lib.js). Se faufiler de profil entre deux épaules,
// écarter quelqu'un du plat des mains, retirer la main de ce qui brûle, tendre la main à qui est tombé, s'épousseter une fois debout.
// Un geste qui ne cite ni bassin ni jambes se joue aussi en marchant : la foule ne fige personne.
const K = (s) => s.replace(/\n\s*/g, '');
const Z = 'ua:0 fa:0 ha:0 hd:0 ch:0 sp:0';
export const CROWD_CLIPS = {
  // De profil : le buste tourne, les bras remontent contre la poitrine, la tête reste vers la route ; puis il se remet de face
  edge_by: { d: 1.05, k: K(`.1|hd:0,.12 sp:.02,.06;.2|sp:.04,.24 ch:.03,.16 hd:0,-.18 ua:-.2,0,.05 fa:-.5;.32|sp:.05,.34 ch:.05,.4 hd:-.02,-.5 uaL:-.46,-.12,.08 uaR:-.36,-.1,.05 fa:-1.35 ha:.1;
    .46|sp:.045,.31 ch:.06,.5 hd:-.02,-.62 uaL:-.62,-.2,.1 uaR:-.5,-.15,.06 fa:-1.9 ha:.18;.62|sp:.03,.18 ch:.05,.4 hd:-.02,-.42 uaL:-.58,-.18,.1 uaR:-.46,-.12,.08 fa:-1.95 ha:.24;
    .82|sp:.01,.04 ch:.02,.14 hd:0,-.12 ua:-.3,-.06,.06 fa:-1.1 ha:.1;1.05|${Z}`) },
  // Écarter doucement : les deux mains en avant, paumes de côté, qui s'ouvrent comme un rideau
  part_way: { d: 1.2, k: K(`.16|sp:.04 ch:.06 hd:-.05 ua:-.6,-.15,.05 fa:-1.1 ha:-.1;.34|sp:.08 ch:.1 hd:-.08 ua:-1.15,-.28,.02 fa:-.6 ha:-.28;
    .62|sp:.06 ch:.08 hd:-.06 ua:-1.08,.28,.42 fa:-.4 ha:-.2;.86|sp:.03 ch:.04 hd:-.03 ua:-.6,.18,.34 fa:-.45 ha:-.05;1.2|${Z}`) },
  // Main brûlée : elle touche, repart d'un coup contre le ventre, secouée deux fois
  hot_hand: { d: 1.35, k: K(`.14|sp:.05 ch:.05 hd:.12 uaR:-.85,0,.05 faR:-.55 haR:-.2;.24|sp:-.06 ch:-.09 hd:.16 uaR:.12,.1,.14 faR:-1.7 haR:.3;
    .42|faR:-1.35 haR:-.35 hd:.2;.56|faR:-1.62 haR:.35;.7|faR:-1.35 haR:-.32 ch:.04;.86|uaR:-.05,.05,.1 faR:-1.6 haR:.22 hd:.24;1.1|uaR:-.02,.02,.05 faR:-.8 haR:.06 hd:.1 sp:0 ch:.02;1.35|${Z}`) },
  // Aider à se relever : il se penche, tend le bras, tient, puis tire en se redressant
  help_up: { d: 1.9, k: K(`0|hp:0 thL:-.08 shL:.17 ftL:-.09 thR:-.08 shR:.17 ftR:-.09;.07|thL:-.1 shL:.17 ftL:-.09 thR:-.1 shR:.17 ftR:-.09;.1|shL:.26 shR:.26;
    .13|thL:-.21 shL:.35 ftL:-.18 thR:-.21 shR:.35 ftR:-.18;.17|shL:.43 shR:.43;.23|shL:.56 ftL:-.3 shR:.56 ftR:-.3;.3|thL:-.45 thR:-.45;
    .35|hp:.16,0,0,0,-.06,.02 sp:.2 ch:.14 hd:-.2 uaR:-.75,0,.06 faR:-.35 haR:-.1 uaL:.08,0,.12 faL:-.4;.37|shL:.75 shR:.75;
    .62|hp:.22,0,0,0,-.1,.03 sp:.3 ch:.2 hd:-.3 uaR:-1.02,0,.04 faR:-.18 haR:-.2 uaL:.14,0,.14 faL:-.5;.63|shL:.96 ftL:-.53 shR:.96 ftR:-.53;.67|thL:-.65 thR:-.65;
    .95|hp:.2,0,0,0,-.09,.02 sp:.28 ch:.18 hd:-.28 uaR:-1,0,.04 faR:-.25 haR:.1;1.07|thL:-.55 shL:.81 ftL:-.42 thR:-.55 shR:.81 ftR:-.42;1.23|ftL:-.28 ftR:-.28;
    1.33|thL:-.26 shL:.43 thR:-.26 shR:.43;1.35|hp:.02,0,0,0,-.02,-.02 sp:.02 ch:.02 hd:-.05 uaR:-.55,0,.08 faR:-1.1 haR:.1 uaL:0,0,.1 faL:-.3;
    1.47|thL:-.17 shL:.28 thR:-.17 shR:.28;1.53|ftL:-.09 ftR:-.09;1.57|shL:.19 shR:.19;1.6|thL:-.1 ftL:-.07 thR:-.1 ftR:-.07;
    1.9|hp:0 ua:0 fa:0 ha:0 hd:0 ch:0 sp:0 thL:-.08 shL:.17 ftL:-.09 thR:-.08 shR:.17 ftR:-.09`) },
  // S'épousseter après une chute : la manche, puis la cuisse, un coup d'œil à qui a vu
  brush_off: { d: 2, k: K(`.2|hd:.16,.12 ch:.05 uaL:-.4,-.1,.1 faL:-1.2 uaR:-.5,-.45,.05 faR:-1.45 haR:.1;.42|haR:-.22 faR:-1.2;.6|haR:.16 faR:-1.5;.78|haR:-.2 faR:-1.2 hd:.14,.1;
    1.05|sp:.12 ch:.1 hd:.2,-.05 uaL:-.1,0,.06 faL:-.35 uaR:-.3,.05,.08 faR:-.45 haR:0;1.22|faR:-.28 haR:.2;1.38|faR:-.5 haR:-.1;1.56|sp:.04 ch:.02 hd:0,.3 uaR:-.12,0,.04 faR:-.25;2|${Z}`) }
};
