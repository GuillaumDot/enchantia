// www/src/clips_breath.js — Souffler en travaillant (pur ; format et bibliothèque : anim_lib.js ; joués par work_live.js). On se redresse,
// l'outil descend debout le long de soi (gfx_grip.work le garde dans la main droite), la main gauche fait le geste : le front, la paume
// sur la cuisse, le creux des reins, ou rien et l'on regarde autour. breath_watch : chargé ou en faction, la tête et les épaules seules.
// breath_talk, breath_listen : parler, écouter l'outil de l'ouvrage en main (hands_free.talkHold), la main gauche seule appuie la phrase.
const K = (s) => s.replace(/\n\s*/g, '');
const UPR = 'hp:0 sp:0 th:0 sh:0 ft:0', TOOL = 'uaR:-.25,-.1,.14 faR:-.5 haR:0', DOWN = 'uaL:-.08,-.1,.1 faL:-.3 haL:0'; // debout ; l'outil au bout du bras droit ; l'autre bras le long du corps
const POSE = `${UPR} ${TOOL}`, REINS = 'uaL:.57,-1.6,.68 faL:-1.44 haL:-.55', SIDE = 'uaL:.5,-.55,.6 faL:-.95 haL:-.1';
const TEMPLE = 'uaL:-1.63,-1.1,.76 faL:-2.25 haL:-.18', ACROSS = 'uaL:-1.77,-1.27,.37 faL:-2 haL:-.3', THIGH = 'uaL:.15,-.66,.22 faL:-1.05 haL:.6', LOW = 'uaL:.08,-1.1,.24 faL:-.5 haL:.12'; // poignet et doigts placés au centimètre sur le squelette du jeu
export const BREATH_CLIPS = {
  // S'éponger le front du revers de la main, d'une tempe à l'autre
  breath_brow: { d: 2.5, in: 0.4, out: 0.45, k: K(`0|${POSE} ${DOWN};.65|${POSE} ${TEMPLE} hd:.1,-.12 ch:.03;1.1|${ACROSS} hd:.08,.1;1.5|${TEMPLE} hd:.05,-.08;
    2|${DOWN} hd:-.06 ch:-.08;2.5|${POSE} ${DOWN} hd:0 ch:0`) },
  // S'essuyer la paume sur la cuisse, la regarder
  breath_hands: { d: 2.4, in: 0.4, out: 0.45, k: K(`0|${POSE} ${DOWN};.45|${POSE} ${THIGH} hd:.2,.12;.7|${LOW};.95|${THIGH};1.2|${LOW} hd:.2,.12;
    1.65|uaL:-.45,-.45,.1 faL:-1.5 haL:.3 hd:.3,.1;1.95|haL:-.1 hd:.3,.1;2.4|${POSE} ${DOWN} hd:0`) },
  // La main au creux des reins, le dos qui se cambre
  breath_back: { d: 2.8, in: 0.4, out: 0.5, k: K(`0|${POSE} ${DOWN};.35|${POSE} ${SIDE};.75|${REINS} ch:-.05 hd:-.05;1.25|sp:-.16 ch:-.12 hd:-.16;1.75|sp:-.17 ch:-.13 hd:-.18 ${REINS};2.25|sp:0 ${SIDE};
    2.8|${POSE} ${DOWN} ch:0 hd:0`) },
  // Poser le pas et regarder autour de soi, d'un côté puis de l'autre
  breath_look: { d: 2.9, in: 0.4, out: 0.45, k: K(`0|${POSE} ${DOWN};.6|${POSE} ${DOWN} hd:0,.6 ch:-.04,.16;1.15|hd:.02,.62 ch:-.06,.16;1.75|hd:-.03,-.55 ch:-.04,-.14;2.3|hd:0,-.55 ch:-.06,-.14;2.9|${POSE} ${DOWN} hd:0 ch:0`) },
  breath_watch: { d: 2.8, in: 0.35, out: 0.4, k: '0|hd:0 ch:0;.55|hd:0,.55 ch:0,.12;1.1|hd:.03,.57 ch:-.03,.12;1.7|hd:0,-.5 ch:0,-.1;2.2|hd:.03,-.5 ch:-.03,-.1;2.8|hd:0 ch:0' },
  breath_talk: { d: 3.4, loop: 1, in: 0.35, out: 0.35, k: K(`0|${POSE} uaL:-.35,-.2,.1 faL:-1.1 haL:0 hd:.03;.5|uaL:-.6,-.05,.2 faL:-1.25 haL:-.2 hd:-.04,.04;1|uaL:-.4,-.25,.1 faL:-1.05 hd:.05;1.6|uaL:-.15,-.1,.1 faL:-.5 hd:0,-.05;
    2.2|uaL:-.55,.1,.25 faL:-1.1 haL:-.25 hd:-.03,.03 ch:0,.04;2.8|uaL:-.3,-.2,.1 faL:-.95 hd:.04 ch:0`) },
  breath_listen: { d: 6, loop: 1, in: 0.4, out: 0.4, k: K(`0|${POSE} ${DOWN} hd:.02,0,.12 ch:.03;2|hd:.03,.04,.13;2.35|hd:.14,.04,.11;2.7|hd:.02,.03,.12;4.4|hd:.04,-.04,.09 ch:.02`) }
};
