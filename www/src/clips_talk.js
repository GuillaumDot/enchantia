// www/src/clips_talk.js — Parler et écouter avec le corps (format : anim_lib.js ; pur : 0 DOM/Three/aléa, cœur headless). À côté du
// « talk » livré avec le modèle, trois façons de parler : les mains ouvertes (le sanguin, le jovial, l'enfant), une main sur la hanche et
// l'autre qui parle (le fier, le riche, le soldat, le rustre), les bras près du corps (le vieux, le timide, le pauvre), et deux façons
// d'écouter (mains l'une dans l'autre, bras croisés souples), la tête penchée. gest_vary.js choisit selon le port de l'être. Aucune ne
// touche au bassin ni aux jambes : le poids passe d'une jambe à l'autre dessous (idle_vary.js), et elles vont aussi à celui qui est assis.
// Puis les gestes d'une phrase (body_lang.speechGesture) : ils FINISSENT tous (une boucle jouée seule resterait collée au corps).
const K = (s) => s.replace(/\n\s*/g, ''), HIP = 'uaL:.18,-.9,.62 faL:-1.45 haL:.12', R0 = 'uaR:0 faR:0 haR:0', T0 = 'hd:0 nk:0 ch:0';
export const TALK_CLIPS = {
  // Parler ouvert : la tête ponctue avant la main, asymétrie droite/gauche, poignets vivants
  talk_open: { d: 5.2, loop: 1, in: 0.4, out: 0.4, k: K(`0|uaL:-.3,-.14,.14 faL:-1.3 haL:-.12 uaR:-.28,-.1,.15 faR:-1.26 haR:-.16 ch:.02 hd:0;
    .46|hd:.05,.07 ch:.03,-.05;.62|uaR:-.6,.18,.22 faR:-1.42 haR:-.38 uaL:-.34,-.08,.15 faL:-1.32 haL:-.08;
    1.12|uaR:-.46,.02,.16 faR:-1.06 haR:-.16 hd:-.03,.02 ch:.01;1.76|hd:-.06,0,.07 ch:-.03;
    1.94|uaR:-.52,.36,.28 faR:-1.24 haR:-.4 uaL:-.48,.32,.24 faL:-1.28 haL:-.34;2.52|ua:-.44,.22,.19 fa:-1.08 ha:-.26 hd:.05,0,.04 ch:-.01;
    3.2|ua:-.32,-.16,.12 fa:-1.4 ha:-.08 ch:.02 hd:.02;3.76|hd:.05,-.07 ch:.03,.06;
    3.92|uaL:-.6,.18,.22 faL:-1.42 haL:-.38 uaR:-.32,-.08,.15 faR:-1.3 haR:-.1;4.46|uaL:-.46,.02,.16 faL:-1.06 haL:-.16 hd:-.02,-.02 ch:.01`) },
  // Parler main sur la hanche : poignet gauche qui respire sur la hanche, droite qui scande
  talk_hip: { d: 6, loop: 1, in: 0.4, out: 0.4, k: K(`0|${HIP} uaR:-.2,-.1,.12 faR:-1.3 haR:-.1 ch:-.05 hd:-.04;
    .54|hd:.04,-.06 ch:-.04,.07;.72|uaR:-.6,.12,.18 faR:-1.36 haR:-.34;1.22|uaR:-.5,.02,.16 faR:-.96 haR:-.08 hd:-.02 haL:.06;
    1.7|hd:.05,-.03,.05 ch:-.03,.04;1.86|uaR:-.58,.28,.22 faR:-1.32 haR:-.38;2.68|${HIP} uaR:-.18,-.12,.1 faR:-1.18 haR:.04 ch:-.06 hd:-.05,.06;
    3.64|hd:.04,-.05 ch:-.04,.05;3.84|uaR:-.44,-.28,.11 faR:-1.78 haR:.16 haL:.16;4.32|uaR:-.44,-.18,.12 faR:-1.32 haR:-.12 hd:-.04;
    4.86|uaR:-.42,-.28,.1 faR:-1.7 haR:.12 hd:.04,.02 ch:-.05`) },
  // Parler près du corps : petits gestes retenus, tête penchée et souffle
  talk_close: { d: 5.6, loop: 1, in: 0.4, out: 0.4, k: K(`0|uaL:-.12,-.5,.06 faL:-1.3 haL:-.06 uaR:-.14,-.55,.06 faR:-1.35 haR:-.06 ch:.05 hd:.06;
    .66|hd:.02,-.05 ch:.04,.04;.84|uaR:-.26,-.08,.11 faR:-1.52 haR:-.28;1.42|uaR:-.2,-.22,.08 faR:-1.28 haR:-.06 hd:.08 ch:.06;
    2.22|uaL:-.12,-.5,.06 faL:-1.3 haL:.06 uaR:-.14,-.55,.06 faR:-1.35 haR:.04 ch:.07 hd:.09,.05;
    3.04|hd:.02,.05 ch:.04,-.04;3.24|uaL:-.24,-.1,.11 faL:-1.52 haL:-.28;3.84|uaL:-.18,-.22,.08 faL:-1.28 haL:-.06 hd:.08;
    4.66|uaL:-.12,-.5,.06 faL:-1.3 haL:.04 uaR:-.14,-.55,.06 faR:-1.35 haR:-.04 ch:.06 hd:.06,-.05`) },
  // Parler outil en main droite : la gauche seule appuie la phrase, tête en avance
  talk_tool: { d: 5.8, loop: 1, in: 0.4, out: 0.4, k: K(`0|uaL:-.18,-.1,.12 faL:-1.25 haL:-.1 ch:0 hd:.02;
    .56|hd:.05,-.06 ch:.02,.05;.74|uaL:-.6,.14,.19 faL:-1.38 haL:-.36;1.24|uaL:-.5,.04,.16 faL:-.98 haL:-.1 hd:-.03,-.02;
    1.76|hd:.05,.03,-.05 ch:.01,.03;1.94|uaL:-.56,.28,.22 faL:-1.28 haL:-.38;2.9|uaL:-.16,-.1,.1 faL:-1.14 haL:.04 ch:-.02 hd:-.03,-.05;
    3.76|hd:.05,.04 ch:.02,-.04;3.94|uaL:-.44,-.26,.11 faL:-1.72 haL:.14;4.52|uaL:-.44,-.16,.12 faL:-1.28 haL:-.1 hd:-.02 ch:0`) },
  // Écouter outil en main : souffle et deux hochements doux, jamais figé
  listen_tool: { d: 6, loop: 1, in: 0.4, out: 0.4, k: K(`0|hd:.02,0,.12 ch:.03;.9|ch:-.01 hd:.01,.02,.12;1.95|hd:.03,.05,.13 ch:.03;
    2.32|hd:.15,.04,.1 ch:.04;2.72|hd:.02,.03,.12 ch:0;3.6|ch:-.01 hd:.03,-.02,.1;4.4|hd:.04,-.05,.09 ch:.02;
    4.76|hd:.11,-.04,.1 ch:.03;5.25|hd:.02,-.01,.11 ch:0`) },
  // Écouter mains jointes : respiration, reprises souples des poignets et hochements
  listen: { d: 6.4, loop: 1, in: 0.4, out: 0.4, k: K(`0|uaL:-.1,-.62,.06 faL:-1.02 haL:.06 uaR:-.12,-.66,.08 faR:-1.1 haR:.16 ch:.04 hd:.02,0,.13;
    1.1|ch:.01 hd:.01,.02,.13 haL:.14 haR:.08;2.18|hd:.03,.04,.14 ch:.05;2.54|hd:.15,.04,.11 haL:.04 haR:.18;
    2.94|hd:.02,.03,.13 ch:.02;3.35|uaL:-.13,-.62,.07 faL:-1.06 haL:-.06 uaR:-.15,-.66,.09 faR:-1.14 haR:.1;
    4.55|hd:.04,-.04,.1 ch:.04 haL:.12 haR:.18;5.05|hd:.11,-.03,.11 ch:.05;5.6|hd:.03,-.01,.12 ch:.02 haL:.08 haR:.12`) },
  // Écouter bras croisés : souffle, poignet qui se desserre légèrement, hochements
  listen_cross: { d: 7, loop: 1, in: 0.4, out: 0.4, k: K(`0|uaL:-.24,-1.04,.14 faL:-1.5 haL:.08 uaR:-.34,-1.14,.14 faR:-1.66 haR:-.06 ch:-.02 hd:.03,0,-.12;
    1.3|ch:.01 hd:.02,-.02,-.12 haL:.18 haR:-.16;2.56|hd:.02,-.05,-.13 ch:-.02;2.94|hd:.15,-.05,-.11 haL:.06 haR:-.04;
    3.34|hd:.02,-.03,-.12 ch:.01;3.75|uaL:-.27,-1.04,.14 faL:-1.53 haL:-.08 uaR:-.37,-1.14,.14 faR:-1.69 haR:.14;
    5.1|hd:.04,.04,-.09 ch:-.02 haL:.14 haR:-.12;5.5|hd:.11,.04,-.09 ch:0;6.15|hd:.04,.02,-.11 ch:-.01 haL:.1 haR:-.08`) },
  // Ouvrir la main : tête en avance, épaule puis avant-bras puis paume qui s'ouvre, dépôt doux
  open_hand: { d: 1.6, k: K(`.16|hd:.04,-.05,.04 uaR:-.18,.04,.06 faR:-.45 haR:.1;.34|uaR:-.68,.2,.21 faR:-1.18;
    .46|uaR:-.66,.22,.22 faR:-1.22 haR:-.44 hd:.05,-.06,.06;.88|uaR:-.62,.25,.23 faR:-1.1 haR:-.38 hd:.02,-.04,.05;
    1.22|uaR:-.32,.1,.12 faR:-.62 haR:-.12 hd:.01,-.01,.02;1.6|${R0} hd:0`) },
  // Scander de la main : deux temps nets avec claquement de poignet et tête en avance
  beat_hand: { d: 1.5, k: K(`.16|hd:-.02 uaR:-.42,-.18,.1 faR:-1.3 haR:.26;.26|uaR:-.6,-.22,.14 faR:-1.7 haR:.28;
    .38|hd:.08;.46|uaR:-.52,-.16,.13 faR:-1.15 haR:-.24;.66|uaR:-.58,-.22,.14 faR:-1.64 haR:.24 hd:0;
    .78|hd:.09;.88|uaR:-.5,-.15,.13 faR:-1.12 haR:-.22;1.18|uaR:-.24,-.08,.06 faR:-.55 haR:.08 hd:.03;1.5|${R0} hd:0`) },
  // Ouvrir les deux mains : légère asymétrie, buste qui s'ouvre, paumes qui finissent le geste
  spread_hands: { d: 1.8, k: K(`.18|hd:-.06 ch:-.04 uaR:-.22,.16,.15 faR:-.45 haR:.1;.36|uaR:-.58,.58,.38 faR:-1.06 haR:-.34 uaL:-.34,.28,.22 faL:-.75;
    .52|uaL:-.56,.56,.36 faL:-1.04 haL:-.44 haR:-.44 ch:-.08 hd:-.08;1.02|ua:-.5,.58,.38 fa:-.98 ha:-.4 ch:-.06 hd:-.05;
    1.38|uaR:-.22,.24,.16 faR:-.48 haR:-.1 uaL:-.3,.3,.2 faL:-.62 haL:-.16 ch:-.02 hd:-.02;1.8|ua:0 fa:0 ha:0 ch:0 hd:0`) },
  // Compter sur ses doigts : main gauche en présentoir, droite qui touche trois doigts avec poignets nets
  count_fingers: { d: 2.1, k: K(`.2|hd:.24,.06 ch:.04 uaL:-.3,-.42,.05 faL:-1 uaR:-.32,-.5,.05 faR:-1.2 haR:.16;
    .36|uaL:-.42,-.62,.06 faL:-1.4 haL:-.22 uaR:-.5,-.8,.06 faR:-1.8 haR:.22 hd:.29,.06 ch:.05;
    .58|faR:-1.56 haR:-.14 hd:.33,.06;.84|faR:-1.82 haR:.24 hd:.28,.05;1.1|faR:-1.56 haR:-.14 hd:.31,.04;
    1.34|faR:-1.82 haR:.22 hd:.27,.03;1.58|uaL:-.4,-.58,.06 faL:-1.34 haL:-.1 faR:-1.54 haR:-.08 hd:.18;
    1.84|ua:-.18,-.24,.03 fa:-.65 haL:0 haR:0 hd:.06 ch:.02;2.1|ua:0 fa:0 haL:0 haR:0 ${T0}`) },
  // Main sur le cœur : tête inclinée avant le bras, pression douce puis souffle
  hand_heart: { d: 1.9, k: K(`.2|hd:.16 nk:.04 ch:.04 uaR:-.18,-.6,.06 faR:-1.05 haR:-.08;.38|uaR:-.32,-1.16,.08 faR:-1.92;
    .48|uaR:-.3,-1.18,.08 faR:-1.95 haR:.26 hd:.21 nk:.05 ch:.07;1.12|uaR:-.28,-1.15,.08 faR:-1.88 haR:.2 hd:.23 nk:.06 ch:.09;
    1.46|uaR:-.18,-.7,.05 faR:-1.18 haR:.06 hd:.1 nk:.02 ch:.04;1.9|${R0} ${T0}`) },
  // Montrer un lieu au loin : regard en tête, buste qui pivote, bras en arc et poignet tendu
  point_way: { d: 2.1, k: K(`.22|hd:-.04,-.48 ch:.01,-.08 uaR:-.55,.08,.22 faR:-.45 haR:.12;
    .46|uaR:-1.34,.1,.44 faR:-.18 haR:-.22 ch:.02,-.15 hd:-.04,-.52;.96|uaR:-1.36,.12,.45 faR:-.14 haR:-.18 hd:-.03,-.46 ch:.03,-.15;
    1.34|uaR:-1.3,.1,.42 faR:-.18 haR:-.14 hd:-.02,-.38;1.62|uaR:-.92,.08,.32 faR:-.44 haR:.1 ch:.01,-.06 hd:0,-.12;2.1|${R0} hd:0 ch:0`) },
  // Salut du menton : léger contre-mouvement puis coup de menton net
  nod_up: { d: 1.2, k: '.14|hd:.05 nk:.02;.32|hd:-.28 nk:-.06;.42|ch:-.04;.62|hd:-.22 nk:-.05 ch:-.03;.9|hd:-.08 nk:-.02 ch:-.01;1.2|hd:0 nk:0 ch:0' },
  // Baisser les yeux (peine, crainte) : tête puis cou puis buste, petit souffle bas
  eyes_down: { d: 2.4, k: K(`.34|hd:.36,.14 nk:.06;.52|hd:.44,.17 nk:.12 ch:.1;1.12|hd:.42,.18 nk:.13 ch:.12;
    1.56|hd:.39,.17 nk:.12 ch:.09;1.98|hd:.16,.07 nk:.05 ch:.04;2.4|${T0}`) },
  // Détourner le regard (froideur) : coup de tête vif, cou puis épaules, retour posé
  look_off: { d: 2.2, k: K(`.28|hd:-.1,.62 nk:0,.06;.44|hd:-.11,.6 nk:0,.13 ch:0,.11;1.02|hd:-.08,.56 nk:0,.12 ch:-.02,.1;
    1.46|hd:-.09,.54 nk:0,.11 ch:0,.09;1.84|hd:-.03,.2 nk:0,.04 ch:0,.03;2.2|${T0}`) }
};
