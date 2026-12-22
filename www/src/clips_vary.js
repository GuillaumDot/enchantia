// www/src/clips_vary.js — Variantes des gestes de tous les jours (format : anim_lib.js) : deux habitants ne saluent pas, ne s'inclinent
// pas, n'attendent pas de la même façon. gest_vary.js choisit selon l'âge, le métier, la richesse, la réputation, le tempérament
// (bearing.js). Le vieux salue la main à hauteur de poitrine et se tient les reins ; le riche lève la main sans l'agiter, couvre son
// bâillement, tâte sa bourse, rajuste son col ; le lettré se caresse le menton, mains dans le dos ; le soldat pose la main sur la
// garde ; l'artisan s'essuie les mains et s'étire le dos ; le rustre fait craquer ses doigts ; l'enfant trépigne et sautille.
// Comme dans clips_life.js : un geste qui ne cite ni bassin ni jambes se joue debout, assis ou en marchant.
const K = (s) => s.replace(/\n\s*/g, '');
const MOUTH = 'uaR:-1.21,-.23,-.71 faR:-2.82 haR:.4', BACK = 'ua:.45,.85,.1 fa:-1.35', R0 = 'uaR:0 faR:0 haR:0 hd:0 ch:0', A0 = 'ua:0 fa:0 ha:0 hd:0 ch:0 sp:0';
export const VARY_CLIPS = {
  // Saluer : bas et bref, grand et des deux bras, main levée sans l'agiter
  wave_low: { d: 1.3, k: K(`.3|uaR:-.6,.3,.25 faR:-1.95 haR:0,0,.25 hd:.08;.5|haR:0,0,-.25;.7|haR:0,0,.25;.9|haR:0,0,-.2;1.3|${R0}`) },
  wave_big: { d: 1.8, k: K(`.3|uaR:-2.6,.3,.35 faR:-.4 hd:-.1 ch:-.06;.55|uaR:-2.6,.3,.75;.8|uaR:-2.6,.3,.3;1.05|uaR:-2.6,.3,.75;1.3|uaR:-2.5,.3,.4;1.8|${R0}`) },
  raise_hand: { d: 1.5, k: K(`.35|uaR:-.4,1.1,1.2 faR:-1.6 haR:0,0,.1 hd:-.06 ch:-.04;1|uaR:-.4,1.1,1.2 faR:-1.6 hd:-.06;1.5|${R0}`) },
  // Hocher la tête : sec et menton levé, ou lent et profond
  nod_curt: { d: 0.6, k: '.15|hd:-.16;.32|hd:.1;.6|hd:0' },
  nod_slow: { d: 1.6, k: '.5|hd:.42 nk:.1 sp:.06;1|hd:.38 nk:.08;1.6|hd:0 nk:0 sp:0' },
  // S'incliner : du buste à peine (le riche, le fier), jusqu'à la taille (le pauvre, le dévot)
  bow_curt: { d: 1.3, k: '.35|sp:.17 ch:.12 hd:.24;.8|sp:.16 ch:.12 hd:.22;1.3|sp:0 ch:0 hd:0' },
  bow_deep: { d: 2.3, k: K(`.7|hp:0,0,0,0,-.04,-.1 sp:.85 ch:.45 hd:.3 uaR:-.55,-.95,.05 faR:-2.05 uaL:.55,0,.12 faL:-.2 th:-.3 sh:.08;
    1.5|hp:0,0,0,0,-.04,-.1 sp:.85 ch:.45 hd:.3 uaR:-.55,-.95,.05 faR:-2.05 uaL:.55,0,.12 faL:-.2 th:-.3 sh:.08;2.3|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 th:0 sh:0`) },
  yawn_cover: { d: 2.2, k: K(`.5|${MOUTH} hd:-.3 ch:-.12;1.5|${MOUTH} hd:-.36 ch:-.16;2.2|${R0}`) },
  shrug_small: { d: 0.9, k: '.3|ua:-.1,.5,.15 fa:-.9 hd:.05,0,.1;.55|ua:-.1,.5,.15 fa:-.9;.9|ua:0 fa:0 hd:0' },
  // Attendre debout, à sa façon
  hands_behind: { d: 4, loop: 1, k: `0|${BACK} ch:-.06 hd:-.04;2|ua:.47,.85,.1 fa:-1.37 ch:-.07 hd:-.02` },
  hand_on_hilt: { d: 3.2, loop: 1, k: '0|uaR:-.2,-1,.05 faR:-1.6 uaL:.1,0,.15 faL:-.9 ch:-.04;1.6|uaR:-.22,-1,.05 faR:-1.62 uaL:.12,0,.15 faL:-.92 ch:-.05' },
  rub_back: { d: 2.6, k: K(`.5|uaR:.5,.8,.15 faR:-1.6 sp:-.14 hd:-.1;1|uaR:.5,.8,.2 faR:-1.7;1.5|uaR:.5,.8,.15 faR:-1.6;2|uaR:.5,.8,.2 faR:-1.7 sp:-.12;2.6|uaR:0 faR:0 sp:0 hd:0`) },
  stretch_back: { d: 2.4, k: K(`.6|${BACK.replace('fa:-1.35', 'fa:-1.6')} sp:-.3 ch:-.16 hd:-.28;1.5|ua:.45,.85,.1 fa:-1.6 sp:-.34 ch:-.18 hd:-.3;2.4|${A0}`) },
  scratch_neck: { d: 1.8, k: '.4|uaR:-1.6,-.2,.6 faR:-2.5 hd:.22;.65|faR:-2.35;.9|faR:-2.55;1.15|faR:-2.35;1.8|uaR:0 faR:0 hd:0' },
  check_purse: { d: 1.8, k: K(`.35|uaR:.1,0,.22 faR:-.9 hd:.35,-.2 ch:.05,-.1;.6|faR:-1.1;.85|faR:-.9;1.1|faR:-1.1 hd:.33,-.2;1.8|${R0}`) },
  adjust_collar: { d: 1.6, k: '.35|ua:-.9,-.6,.1 fa:-2.4 hd:-.12;.7|ua:-.95,-.6,.14 fa:-2.45 hd:-.16;1|ua:-.9,-.6,.1;1.6|ua:0 fa:0 hd:0' },
  rub_hands: { d: 1.8, k: K(`.3|ua:-.5,-.7,.05 fa:-1.9 hd:.15;.55|uaL:-.5,-.6,.05 uaR:-.5,-.8,.05;.8|uaL:-.5,-.8,.05 uaR:-.5,-.6,.05;1.05|uaL:-.5,-.6,.05 uaR:-.5,-.8,.05;1.8|ua:0 fa:0 hd:0`) },
  chin_stroke: { d: 3, k: K(`.5|uaR:-1.1,-.4,-.4 faR:-2.6 haR:.3 uaL:-.3,-1.1,.12 faL:-1.55 hd:.06,.1;1.2|haR:.1 hd:.1,.05;1.9|haR:.3 hd:.04,-.08;2.4|uaR:-1.1,-.4,-.4 faR:-2.6;3|uaR:0 faR:0 haR:0 uaL:0 faL:0 hd:0`) },
  crack_neck: { d: 1.4, k: '.3|hd:0,0,.38 ch:0,0,-.06;.7|hd:0,0,-.38 ch:0,0,.06;1|hd:0,0,-.36;1.4|hd:0 ch:0' },
  wipe_hands: { d: 1.8, k: K(`.3|ua:-.45,-.5,.05 fa:-1.5 hd:.3;.6|ua:-.15,-.4,.05 fa:-1.1;.9|ua:-.45,-.5,.05 fa:-1.5;1.2|ua:-.15,-.4,.05 fa:-1.1 hd:.25;1.8|ua:0 fa:0 hd:0`) },
  crack_knuckles: { d: 1.5, k: '.35|ua:-1.15,-.6,.05 fa:-1.05 ch:.06 hd:.12;.7|ua:-1.3,-.6,.05 fa:-.85 ch:.08;1|ua:-1.15,-.6,.05 fa:-1.05;1.5|ua:0 fa:0 ch:0 hd:0' },
  tap_foot: { d: 1.6, k: K(`.2|thR:-.1 shR:.1 ftR:-.38;.4|ftR:0;.6|ftR:-.38;.8|ftR:0;1|ftR:-.38;1.2|ftR:0;1.6|thR:0 shR:0 ftR:0`) },
  hop_skip: { d: 1.2, k: K(`.2|hp:0,0,0,0,-.05,0 th:-.25 sh:.45;.35|hp:0,0,0,0,.09,0 th:-.1 sh:.15 ftL:.3 ftR:.3;.5|hp:0,0,0,0,-.04,0 th:-.25 sh:.45;
    .65|hp:0,0,0,0,.08,0 th:-.1 sh:.15;.82|hp:0,0,0,0,-.03,0 th:-.2 sh:.35;1.2|hp:0 th:0 sh:0 ft:0`) },
  look_back: { d: 1.8, k: '.45|sp:0,.3 ch:0,.4 hd:0,.85;1.2|sp:0,.3 ch:0,.4 hd:.05,.8;1.8|sp:0 ch:0 hd:0' },
  gaze_up: { d: 2.4, k: '.6|hd:-.45 nk:-.1 ch:-.06;1.7|hd:-.48,.15 nk:-.12 ch:-.06;2.4|hd:0 nk:0 ch:0' }
};
