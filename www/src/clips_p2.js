// www/src/clips_p2.js — Gestes ajoutés par le lot P2 des PNJ (format et bibliothèque : anim_lib.js ; joués par idle_mood.js, gait_env.js,
// talk_more.js). blow_hands : on souffle dans ses mains jointes devant la bouche, puis on les frotte (froid). freeze : sidéré, raide, bras
// serrés, mains remontées devant la poitrine (tenue). sleep_turn : le dormeur se tourne à demi sur le flanc puis se recale sur le dos (lit).
// hand_shoulder : la main droite se pose sur l'épaule de l'autre, le buste penché vers lui (consoler). hands_knees : essoufflé dans une
// montée, les mains sur les genoux, le buste plié (gardé en marchant).
const K = (s) => s.replace(/\n\s*/g, '');
const CUP = 'ua:-1.3,-1,.1 fa:-1.95 ha:.1 ch:.08 hd:.12'; // mains jointes devant la bouche
const BED = 'hp:-1.57,0,0,0,-.82,0 sp:-.05 ch:0 hd:.1,.3 uaL:.05,-1.4,.15 faL:-1.4 uaR:0,-.5,.3 faR:-.12 thL:-.15,0,.1 shL:.3 thR:0,0,.12 shR:.05';
const SIDE = 'hp:-1.57,.55,0,0,-.78,0 sp:-.1 ch:.08 hd:.18,.1 uaL:-.3,-1.1,.3 faL:-1.2 uaR:-.4,-.6,.2 faR:-.5 thL:-.55,0,.05 shL:.8 thR:-.35,0,.12 shR:.6';
const FRZ = 'ua:-.18,0,-.22 fa:-.95 ha:.15 ch:-.05 nk:-.04 hd:-.06';
const KNEE = 'ua:-.62,0,.12 fa:-.18 ha:.1 ch:.62 nk:-.18 hd:-.22';
export const P2_CLIPS = {
  // Souffler dans ses mains (1,6 s, boucle) : inspiration, souffle long puis frottement asymétrique
  blow_hands: { d: 1.6, loop: 1, in: 0.4, out: 0.4, k: K(`0|${CUP};.26|ch:.02 hd:.07 ua:-1.26,-.96,.12 fa:-1.9 ha:.04;
    .54|ch:.09 hd:.18 ua:-1.32,-1.04,.1 fa:-2 ha:.14;.78|ch:.11 hd:.22 ha:.18;
    1.02|uaL:-1.38,-1.28,.22 uaR:-1.3,-1.34,.18 faL:-1.55 faR:-1.72 haL:.3 haR:-.16 ch:.1 hd:.11;
    1.28|uaL:-1.28,-1.34,.16 uaR:-1.38,-1.24,.22 faL:-1.78 faR:-1.56 haL:-.18 haR:.28 ch:.08 hd:.1;
    1.46|ua:-1.32,-1.08,.12 fa:-1.88 ha:.14 ch:.07 hd:.11`) },
  // Sidéré (1,25 s, boucle) : raide, souffle court et tremblement contenu des épaules et poignets
  freeze: { d: 1.25, loop: 1, in: 0.12, out: 0.4, k: K(`0|${FRZ};.22|ch:-.07 uaL:-.2,0,-.24 uaR:-.17,0,-.21 faL:-.99 faR:-.94 haL:.2 haR:.12;
    .44|nk:-.06 hd:-.08,.03 haL:.12 haR:.22;.62|ch:-.09 uaL:-.17,0,-.2 uaR:-.2,0,-.24 faL:-.93 faR:-.99 haL:.22 haR:.1;
    .88|ch:-.06 nk:-.03 hd:-.04,-.03 haL:.08 haR:.18;1.08|ch:-.04 ua:-.19,0,-.22 fa:-.96 haL:.16 haR:.14`) },
  // Le dormeur se tourne à demi (1,4 s) : tête puis buste puis bassin, et retour en chaîne sur le dos
  sleep_turn: { d: 1.4, in: 0.4, out: 0.4, k: K(`0|${BED} haL:0 haR:0;.22|hd:.16,.14 ch:.04 uaL:-.18,-1.25,.24 faL:-1.3 haL:.18;
    .38|${SIDE} haL:.24 haR:-.18;.72|${SIDE} hd:.21,.04 ch:.09 haL:.12 haR:-.22;
    1.02|hp:-1.57,.2,0,0,-.8,0 sp:-.08 thL:-.3,0,.08 shL:.5 thR:-.15,0,.12 shR:.28;
    1.16|ch:.03 uaL:-.08,-1.32,.2 faL:-1.36 haL:-.1 uaR:-.16,-.55,.26 faR:-.28 haR:.14;1.28|hd:.12,.25;1.4|${BED} haL:0 haR:0`) },
  // Main sur l'épaule (3,6 s) : tête qui s'incline, buste puis bras qui se pose avec douceur, respiration, retrait
  hand_shoulder: { d: 3.6, in: 0.25, out: 0.35, k: K(`0|uaR:0,0,.05 faR:-.12 haR:0 ch:0 hd:0;.26|hd:.09,-.08,.06 ch:.06 uaR:-.55,.1,.08 faR:-.28 haR:-.1;
    .54|ch:.12 uaR:-1.32,.22,.06 faR:-.32 haR:.06;.68|uaR:-1.3,.2,.05 faR:-.36 haR:.22 hd:.13,-.12,.09;
    1.35|ch:.15 hd:.14,-.1,.1 uaR:-1.28,.19,.05 faR:-.39 haR:.14;2.15|ch:.12 hd:.12,-.11,.08 uaR:-1.3,.21,.05 faR:-.35 haR:.24;
    2.85|ch:.14 hd:.14,-.1,.1 uaR:-1.26,.2,.05 faR:-.37 haR:.16;3.15|uaR:-1.05,.18,.08 faR:-.45 haR:-.12 ch:.08;
    3.38|uaR:-.4,.06,.06 faR:-.25 haR:.06 hd:.04,-.04,.03 ch:.02;3.6|uaR:0,0,.05 faR:-.12 haR:0 ch:0 hd:0`) },
  // Mains sur les genoux (2,4 s, boucle) : deux grandes respirations essoufflées, coudes et poignets souples
  hands_knees: { d: 2.4, loop: 1, in: 0.35, out: 0.4, k: K(`0|${KNEE} haL:.12 haR:.08;.32|ch:.55 uaL:-.59,0,.13 uaR:-.61,0,.11 faL:-.24 faR:-.2 haL:.24 haR:.18;
    .62|ch:.54 nk:-.14 hd:-.16,.02 haL:.2 haR:.22;.92|ch:.63 ua:-.63,0,.12 fa:-.16 haL:.06 haR:.1;
    1.22|ch:.64 nk:-.19 hd:-.24,-.02 haL:.08 haR:.04;1.54|ch:.56 uaL:-.61,0,.11 uaR:-.59,0,.13 faL:-.2 faR:-.25 haL:.18 haR:.24;
    1.86|ch:.55 nk:-.14 hd:-.15,-.02 haL:.22 haR:.18;2.16|ch:.63 ua:-.62,0,.12 fa:-.18 haL:.08 haR:.1`) }
};
