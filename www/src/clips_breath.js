// www/src/clips_breath.js — Souffler en travaillant (pur ; format et bibliothèque : anim_lib.js ; joués par work_live.js). On se redresse,
// l'outil descend debout le long de soi (gfx_grip.work le garde dans la main droite), la main gauche fait le geste : le front, la paume
// sur la cuisse, le creux des reins, ou rien et l'on regarde autour. breath_watch : chargé ou en faction, la tête et les épaules seules.
// breath_talk, breath_listen : parler, écouter l'outil de l'ouvrage en main (hands_free.talkHold), la main gauche seule appuie la phrase.
const K = (s) => s.replace(/\n\s*/g, '');
const UPR = 'hp:0 sp:0 th:0 sh:0 ft:0', TOOL = 'uaR:-.25,-.1,.14 faR:-.5 haR:0', DOWN = 'uaL:-.08,-.1,.1 faL:-.3 haL:0'; // debout ; outil main droite ; bras gauche relâché
const POSE = `${UPR} ${TOOL}`, REINS = 'uaL:.57,-1.6,.68 faL:-1.44 haL:-.55', SIDE = 'uaL:.5,-.55,.6 faL:-.95 haL:-.1';
const TEMPLE = 'uaL:-1.63,-1.1,.76 faL:-2.25 haL:-.18', ACROSS = 'uaL:-1.77,-1.27,.37 faL:-2 haL:-.3', THIGH = 'uaL:.15,-.66,.22 faL:-1.05 haL:.6', LOW = 'uaL:.08,-1.1,.24 faL:-.5 haL:.12';
export const BREATH_CLIPS = {
  // S'éponger le front du revers de la main, tête qui précède et souffle au retour
  breath_brow: { d: 2.5, in: 0.4, out: 0.45, k: K(`0|${POSE} ${DOWN};.22|hd:.07,-.09,.03 ch:.02,-.03 uaL:-.55,-.38,.36 faL:-1.05 haL:-.06;
    .54|ch:.04,-.05 uaR:-.22,-.08,.15 faR:-.44 haR:.14;.66|${TEMPLE} hd:.11,-.14,.04;1.06|${ACROSS} haL:-.38 hd:.09,.11,-.03;
    1.18|ch:.02,.06 uaR:-.28,-.12,.14 faR:-.54 haR:-.06;1.5|${TEMPLE} haL:-.22 hd:.04,-.08;1.86|uaL:-.44,-.26,.25 faL:-.88 haL:.24 ch:-.07;
    2.14|uaL:-.14,-.12,.12 faL:-.38 haL:.12 hd:-.04 uaR:-.24,-.1,.14 faR:-.48 haR:.06;2.5|${POSE} ${DOWN} hd:0 ch:0`) },
  // S'essuyer la paume sur la cuisse deux fois, puis la regarder avant de relâcher
  breath_hands: { d: 2.4, in: 0.4, out: 0.45, k: K(`0|${POSE} ${DOWN};.22|hd:.16,.1 ch:.04,.04 uaL:.04,-.35,.16 faL:-.68 haL:.22;
    .44|${THIGH} hd:.21,.13 uaR:-.22,-.08,.15 faR:-.46 haR:.12;.68|${LOW} ch:.05,.02;.94|${THIGH} haL:.64 hd:.23,.11;
    1.18|${LOW} haL:.14 ch:.02;1.58|uaL:-.45,-.45,.1 faL:-1.46 haL:.34 hd:.28,.12 uaR:-.27,-.12,.14 faR:-.52 haR:-.06;
    1.76|ch:-.02 hd:.31,.09;1.96|faL:-1.52 haL:-.18 hd:.26,.08;2.18|uaL:-.2,-.2,.12 faL:-.65 haL:.12 ch:-.01 hd:.08;2.4|${POSE} ${DOWN} hd:0 ch:0`) },
  // La main au creux des reins, le dos qui se cambre en chaîne puis relâche
  breath_back: { d: 2.8, in: 0.4, out: 0.5, k: K(`0|${POSE} ${DOWN};.34|${SIDE} hd:.04,-.06 ch:.02,-.04 uaR:-.23,-.08,.15 faR:-.46 haR:.1;
    .72|${REINS} ch:-.05 hd:-.04;.88|sp:-.08;1.2|sp:-.16 ch:-.12 uaR:-.28,-.12,.15 faR:-.54 haR:-.08;1.36|hd:-.18,.04;
    1.72|sp:-.18 ch:-.14 hd:-.19,-.03 ${REINS} haL:-.48;2.12|sp:-.04 ch:-.04;2.28|${SIDE} hd:-.03 uaR:-.24,-.09,.14 faR:-.48 haR:.08;
    2.54|uaL:.1,-.22,.2 faL:-.52 haL:.14 ch:.01 hd:.03;2.8|${POSE} ${DOWN} ch:0 hd:0`) },
  // Poser le pas et regarder autour de soi, tête en tête, souffle et poignet vivants
  breath_look: { d: 2.9, in: 0.4, out: 0.45, k: K(`0|${POSE} ${DOWN};.44|hd:.02,.52 ch:-.01,.08 uaL:-.06,-.12,.12 faL:-.36 haL:.14;
    .66|hd:.03,.62 ch:-.04,.17 uaR:-.23,-.08,.15 faR:-.46 haR:.15;1.14|hd:.04,.64 ch:-.06,.16 haL:.06;
    1.5|hd:-.01,.04 ch:-.03,0 uaL:-.1,-.14,.1 faL:-.28 haL:-.12 haR:-.08;1.82|hd:-.04,-.56 ch:-.03,-.09;
    2.02|hd:-.02,-.58 ch:-.05,-.15 uaR:-.27,-.12,.14 faR:-.53 haR:.12;2.36|hd:.02,-.52 ch:-.07,-.14 uaL:-.07,-.11,.11 faL:-.34 haL:.1;
    2.66|hd:.01,-.14 ch:-.02,-.04 haL:.04 haR:.04;2.9|${POSE} ${DOWN} hd:0 ch:0`) },
  // En faction ou chargé : tête qui mène, épaules qui suivent et souffle
  breath_watch: { d: 2.8, in: 0.35, out: 0.4, k: K(`0|hd:0 ch:0;.46|hd:.02,.52 ch:.01,.06;.68|hd:.04,.58 ch:-.02,.13;
    1.12|hd:.03,.55 ch:-.04,.12;1.46|hd:-.01,.02 ch:-.01,0;1.76|hd:-.02,-.52 ch:0,-.06;1.98|hd:.02,-.54 ch:-.03,-.12;
    2.32|hd:.03,-.48 ch:-.04,-.1;2.6|hd:.01,-.12 ch:-.01,-.03;2.8|hd:0 ch:0`) },
  // Parler outil en main droite : la main gauche ponctue deux phrases, tête en avance
  breath_talk: { d: 3.4, loop: 1, in: 0.35, out: 0.35, k: K(`0|${POSE} uaL:-.35,-.2,.1 faL:-1.1 haL:.04 hd:.03 ch:.01;
    .38|hd:-.04,.06 ch:-.01,.03 uaR:-.23,-.09,.15 faR:-.47 haR:.12;.54|uaL:-.62,-.04,.22 faL:-1.28 haL:-.24;
    .96|uaL:-.42,-.24,.12 faL:-1.04 haL:.1 hd:.05,-.02 ch:.02;1.56|uaL:-.16,-.12,.1 faL:-.54 haL:.16 hd:0,-.06 ch:-.01 uaR:-.27,-.11,.14 faR:-.52 haR:-.06;
    2.08|hd:-.03,.05 ch:0,.05;2.16|haL:.06;2.24|uaL:-.58,.12,.26 faL:-1.12 haL:-.28;2.64|uaL:-.44,-.1,.18 faL:-.98 haL:.08 hd:.04,.02 ch:.02,.02;
    3.04|uaL:-.3,-.22,.1 faL:-.96 haL:.14 hd:.03,-.02 ch:0 uaR:-.24,-.1,.14 faR:-.49 haR:.06`) },
  // Écouter outil en main : souffle régulier, deux petits hochements et micro-reprises de main
  breath_listen: { d: 6, loop: 1, in: 0.4, out: 0.4, k: K(`0|${POSE} ${DOWN} hd:.02,0,.11 ch:.02;
    .85|ch:-.02 hd:0,.03,.12 uaL:-.1,-.14,.11 faL:-.36 haL:.14;1.3|haR:.04;1.75|ch:.02 hd:.03,.05,.13 uaR:-.23,-.09,.15 faR:-.46 haR:.14;
    2.18|hd:.15,.04,.1 ch:.03 uaL:-.08,-.12,.1 faL:-.32 haL:-.06;2.62|hd:.02,.03,.12 ch:-.01 haL:.08;
    3.5|ch:-.02 hd:.04,-.03,.09 uaL:-.12,-.16,.12 faL:-.4 haL:.18 uaR:-.26,-.11,.14 faR:-.52 haR:-.08;
    4.35|ch:.02 hd:.05,-.05,.09 haL:.04;4.72|hd:.12,-.03,.1 ch:.03;5.2|ch:-.01 hd:.02,-.01,.11 uaL:-.09,-.11,.1 faL:-.31 haL:-.04 haR:.08`) }
};
