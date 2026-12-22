// www/src/clips_talk.js — Parler et écouter avec le corps (format : anim_lib.js ; pur : 0 DOM/Three/aléa, cœur headless). À côté du
// « talk » livré avec le modèle, trois façons de parler : les mains ouvertes (le sanguin, le jovial, l'enfant), une main sur la hanche et
// l'autre qui parle (le fier, le riche, le soldat, le rustre), les bras près du corps (le vieux, le timide, le pauvre), et deux façons
// d'écouter (mains l'une dans l'autre, bras croisés souples), la tête penchée. gest_vary.js choisit selon le port de l'être. Aucune ne
// touche au bassin ni aux jambes : le poids passe d'une jambe à l'autre dessous (idle_vary.js), et elles vont aussi à celui qui est assis.
// Puis les gestes d'une phrase (body_lang.speechGesture) : ils FINISSENT tous (une boucle jouée seule resterait collée au corps).
const K = (s) => s.replace(/\n\s*/g, ''), HIP = 'uaL:.18,-.9,.62 faL:-1.45', R0 = 'uaR:0 faR:0 haR:0', T0 = 'hd:0 nk:0 ch:0';
export const TALK_CLIPS = {
  // Parler : chaque boucle appuie à droite, à gauche, des deux, sans jamais retomber le long du corps
  talk_open: { d: 5.2, loop: 1, in: 0.4, out: 0.4, k: K(`0|ua:-.3,-.12,.14 fa:-1.3 ha:-.15 ch:.02 hd:0;.6|uaR:-.58,.16,.2 faR:-1.4 haR:-.35 uaL:-.32,-.08,.15 faL:-1.3 ch:.03,-.07 hd:.05,.06;
    1.1|uaR:-.48,.02,.16 faR:-1.08 haR:-.2 hd:-.03,.02;1.9|ua:-.5,.34,.26 fa:-1.25 ha:-.38 ch:-.03 hd:-.06,0,.07;2.5|ua:-.44,.24,.2 fa:-1.1 ha:-.3 hd:.05,0,.04;
    3.2|ua:-.32,-.16,.12 fa:-1.4 ha:-.1 ch:.02 hd:.02;3.9|uaL:-.58,.16,.2 faL:-1.4 haL:-.35 uaR:-.32,-.08,.15 faR:-1.3 ch:.03,.07 hd:.05,-.06;4.4|uaL:-.48,.02,.16 faL:-1.08 haL:-.2 hd:-.02,-.02`) },
  talk_hip: { d: 6, loop: 1, in: 0.4, out: 0.4, k: K(`0|${HIP} uaR:-.2,-.1,.12 faR:-1.3 haR:-.1 ch:-.05 hd:-.04;.7|uaR:-.58,.1,.17 faR:-1.35 haR:-.3 ch:-.04,.08 hd:.04,-.05;1.2|uaR:-.52,.02,.16 faR:-.98 haR:-.1 hd:-.02;
    1.8|uaR:-.56,.26,.2 faR:-1.3 haR:-.35 hd:.05,-.03,.05;2.7|${HIP} uaR:-.18,-.12,.1 faR:-1.2 haR:0 ch:-.06 hd:-.05,.06;3.8|uaR:-.42,-.28,.1 faR:-1.75 haR:.1 ch:-.04,.05 hd:.03,-.04;
    4.3|uaR:-.44,-.18,.12 faR:-1.35 hd:-.04;4.8|uaR:-.42,-.28,.1 faR:-1.7 hd:.04,.02`) },
  talk_close: { d: 5.6, loop: 1, in: 0.4, out: 0.4, k: K(`0|uaL:-.12,-.5,.06 faL:-1.3 uaR:-.14,-.55,.06 faR:-1.35 ch:.05 hd:.06;.8|uaR:-.24,-.1,.1 faR:-1.5 haR:-.25 ch:.04,.04 hd:.02,-.04;1.4|uaR:-.2,-.2,.08 faR:-1.3 haR:-.1 hd:.08;
    2.2|uaL:-.12,-.5,.06 faL:-1.3 uaR:-.14,-.55,.06 faR:-1.35 ch:.06 hd:.09,.05;3.2|uaL:-.22,-.12,.1 faL:-1.5 haL:-.25 ch:.04,-.04 hd:.02,.05;3.8|uaL:-.18,-.22,.08 faL:-1.3 haL:-.1 hd:.08;
    4.6|uaL:-.12,-.5,.06 faL:-1.3 haL:0 uaR:-.14,-.55,.06 faR:-1.35 haR:0 ch:.06 hd:.06,-.05`) },
  // Houe, bâton, marteau ou lame dans la main droite : elle ne lâche rien, la gauche parle ; à l'écoute, la tête seule
  talk_tool: { d: 5.8, loop: 1, in: 0.4, out: 0.4, k: K(`0|uaL:-.18,-.1,.12 faL:-1.25 haL:-.1 ch:0 hd:.02;.7|uaL:-.58,.12,.18 faL:-1.35 haL:-.32 ch:.02,.06 hd:.05,-.05;1.2|uaL:-.52,.04,.16 faL:-1 haL:-.12 hd:-.03,-.02;
    1.9|uaL:-.54,.26,.2 faL:-1.28 haL:-.35 hd:.05,.03,-.05;2.9|uaL:-.16,-.1,.1 faL:-1.15 haL:0 ch:-.02 hd:-.03,-.05;3.9|uaL:-.42,-.26,.1 faL:-1.7 haL:.1 ch:.02,-.04 hd:.05,.04;4.5|uaL:-.44,-.16,.12 faL:-1.3 hd:-.02`) },
  listen_tool: { d: 6, loop: 1, in: 0.4, out: 0.4, k: '0|hd:.02,0,.12 ch:.03;2|hd:.03,.04,.13;2.35|hd:.14,.04,.11;2.7|hd:.02,.03,.12;4.4|hd:.04,-.04,.09 ch:.02' },
  // Écouter : la tête penchée vers celui qui parle, un petit oui de loin en loin
  listen: { d: 6.4, loop: 1, in: 0.4, out: 0.4, k: K(`0|uaL:-.1,-.62,.06 faL:-1.02 uaR:-.12,-.66,.08 faR:-1.1 haR:.15 ch:.04 hd:.02,0,.13;2.2|hd:.03,.04,.14 ch:.05;2.55|hd:.14,.04,.12;2.9|hd:.02,.03,.13;3.2|uaL:-.12,-.62,.06 faL:-1.05 uaR:-.14,-.66,.08 faR:-1.13;
    4.6|hd:.04,-.04,.1 ch:.03`) },
  listen_cross: { d: 7, loop: 1, in: 0.4, out: 0.4, k: K(`0|uaL:-.24,-1.04,.14 faL:-1.5 uaR:-.34,-1.14,.14 faR:-1.66 ch:-.02 hd:.03,0,-.12;2.6|hd:.02,-.05,-.13 ch:-.01;2.95|hd:.14,-.05,-.11;3.3|hd:.02,-.03,-.12;3.6|uaL:-.27,-1.04,.14 faL:-1.52 uaR:-.37,-1.14,.14 faR:-1.68;5.4|hd:.05,.05,-.08`) },
  // Une phrase, un geste : la main qui s'ouvre, qui scande, les deux mains, compter dans sa paume, la main sur le cœur
  open_hand: { d: 1.6, k: K(`.35|uaR:-.66,.2,.2 faR:-1.2 haR:-.4 hd:.04,-.05,.05;.9|uaR:-.62,.24,.22 faR:-1.12 haR:-.42 hd:.02,-.04,.05;1.6|${R0} hd:0`) },
  beat_hand: { d: 1.5, k: K(`.25|uaR:-.58,-.22,.13 faR:-1.65 haR:.1;.45|uaR:-.52,-.16,.13 faR:-1.2 haR:-.1 hd:.09;.65|uaR:-.58,-.22,.13 faR:-1.6 haR:.1 hd:.01;.85|uaR:-.52,-.16,.13 faR:-1.2 haR:-.1 hd:.09;1.5|${R0} hd:0`) },
  spread_hands: { d: 1.8, k: '.4|ua:-.55,.55,.36 fa:-1.05 ha:-.4 ch:-.07 hd:-.07;1.05|ua:-.5,.58,.38 fa:-1 ha:-.42 ch:-.06 hd:-.05;1.8|ua:0 fa:0 ha:0 ch:0 hd:0' },
  count_fingers: { d: 2.1, k: K(`.35|uaL:-.42,-.62,.06 faL:-1.4 haL:-.2 uaR:-.5,-.8,.06 faR:-1.78 hd:.28,.06 ch:.05;.6|faR:-1.58 hd:.32,.06;.85|faR:-1.8;1.1|faR:-1.58 hd:.3,.04;1.35|faR:-1.8;
    1.55|uaL:-.42,-.62,.06 faL:-1.4 faR:-1.6 hd:.2;2.1|ua:0 fa:0 haL:0 ${T0}`) },
  hand_heart: { d: 1.9, k: K(`.4|uaR:-.3,-1.16,.08 faR:-1.92 haR:.2 hd:.2 nk:.05 ch:.07;1.2|uaR:-.28,-1.16,.08 faR:-1.9 haR:.2 hd:.22 nk:.05 ch:.08;1.9|${R0} ${T0}`) },
  point_way: { d: 2.1, k: K(`.45|uaR:-1.3,.1,.42 faR:-.2 haR:-.05 ch:.02,-.14 hd:-.04,-.5;1.3|uaR:-1.33,.1,.44 faR:-.16 haR:-.05 ch:.02,-.14 hd:-.03,-.42;1.6|uaR:-1,.1,.36 faR:-.4 hd:0,-.1;2.1|${R0} hd:0 ch:0`) }, // un lieu se montre de côté, les yeux y vont : « point » vise celui à qui l'on parle
  // De la tête seule (mains prises, assis, à l'ouvrage) : le salut du menton, les yeux qui tombent (peine, crainte), le regard qui se détourne (froideur)
  nod_up: { d: 1.2, k: '.3|hd:-.27 nk:-.06 ch:-.03;.6|hd:-.23 nk:-.05;1.2|hd:0 nk:0 ch:0' },
  eyes_down: { d: 2.4, k: K(`.5|hd:.42,.16 nk:.12 ch:.1;1.5|hd:.4,.18 nk:.12 ch:.1;2.4|${T0}`) },
  look_off: { d: 2.2, k: K(`.4|hd:-.1,.6 nk:0,.12 ch:0,.1;1.4|hd:-.08,.55 nk:0,.12 ch:0,.1;2.2|${T0}`) }
};
