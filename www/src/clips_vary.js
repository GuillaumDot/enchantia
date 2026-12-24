// www/src/clips_vary.js — Variantes des gestes de tous les jours (format : anim_lib.js) : deux habitants ne saluent pas, ne s'inclinent
// pas, n'attendent pas de la même façon. gest_vary.js choisit selon l'âge, le métier, la richesse, la réputation, le tempérament
// (bearing.js). Le vieux salue la main à hauteur de poitrine et se tient les reins ; le riche lève la main sans l'agiter, couvre son
// bâillement, tâte sa bourse, rajuste son col ; le lettré se caresse le menton, mains dans le dos ; le soldat pose la main sur la
// garde ; l'artisan s'essuie les mains et s'étire le dos ; le rustre fait craquer ses doigts ; l'enfant trépigne et sautille.
// Comme dans clips_life.js : un geste qui ne cite ni bassin ni jambes se joue debout, assis ou en marchant.
const K = (s) => s.replace(/\n\s*/g, '');
const MOUTH = 'uaR:-1.21,-.23,-.71 faR:-2.82 haR:.4', BACK = 'ua:.45,.85,.1 fa:-1.35', R0 = 'uaR:0 faR:0 haR:0 hd:0 ch:0', A0 = 'ua:0 fa:0 ha:0 hd:0 ch:0 sp:0';
export const VARY_CLIPS = {
  // Saluer bas et bref : tête en avance, coude souple et poignet qui ondule
  wave_low: { d: 1.3, k: K(`.16|hd:.07 ch:.02 uaR:-.34,.18,.15 faR:-1.2 haR:0,0,-.1;.3|uaR:-.62,.3,.25 faR:-1.95 haR:0,0,.28 hd:.09;
    .5|faR:-1.85 haR:0,0,-.28;.7|faR:-1.98 haR:0,0,.28 hd:.06;.92|uaR:-.54,.26,.22 faR:-1.8 haR:0,0,-.22;
    1.12|uaR:-.22,.1,.1 faR:-.75 haR:0,0,.06 hd:.02 ch:0;1.3|${R0}`) },
  // Grand salut du bras levé : buste ouvert, deux amples battements avec poignet souple
  wave_big: { d: 1.8, k: K(`.18|hd:-.08 ch:-.05 uaR:-1.4,.18,.22 faR:-.8 haR:0,0,-.15;.34|uaR:-2.6,.3,.35 faR:-.4 haR:0,0,.26 hd:-.11 ch:-.07;
    .58|uaR:-2.6,.3,.76 faR:-.35 haR:0,0,-.3;.82|uaR:-2.58,.3,.28 faR:-.44 haR:0,0,.28 hd:-.08;
    1.08|uaR:-2.6,.3,.76 faR:-.34 haR:0,0,-.28;1.34|uaR:-2.35,.28,.4 faR:-.52 haR:0,0,.18 ch:-.03;
    1.58|uaR:-1.1,.12,.18 faR:-.48 haR:0,0,-.06 hd:-.03 ch:0;1.8|${R0}`) },
  // Main levée sans l'agiter : salut digne, tête qui se redresse, paume qui s'ouvre
  raise_hand: { d: 1.5, k: K(`.18|hd:-.05 ch:-.03 uaR:-.22,.6,.65 faR:-.95 haR:0,0,-.08;.36|uaR:-.4,1.1,1.22 faR:-1.58 haR:0,0,.18 hd:-.07 ch:-.05;
    .68|uaR:-.42,1.12,1.24 faR:-1.52 haR:.1,0,.22 hd:-.06;1.02|uaR:-.38,1.08,1.18 faR:-1.6 haR:0,0,.14 ch:-.03;
    1.28|uaR:-.18,.5,.55 faR:-.75 haR:0,0,-.06 hd:-.02;1.5|${R0}`) },
  // Hocher sec : petit coup de menton haut puis bas
  nod_curt: { d: 0.6, k: '.08|hd:-.06;.16|hd:-.18;.24|hd:-.08;.34|hd:.12;.46|hd:.04;.6|hd:0' },
  // Hocher lent et profond : tête puis cou puis dos, retour en ordre inverse
  nod_slow: { d: 1.6, k: '.28|hd:.28 nk:.04;.5|hd:.44 nk:.1 sp:.06;.82|hd:.41 nk:.09 sp:.07;1.06|hd:.36 nk:.07 sp:.04;1.32|hd:.14 nk:.03 sp:.01;1.6|hd:0 nk:0 sp:0' },
  // Salut bref du buste : tête qui descend avant le dos et remonte après lui
  bow_curt: { d: 1.3, k: '.22|hd:.2 ch:.06;.38|sp:.18 ch:.13 hd:.26;.64|sp:.17 ch:.12 hd:.24;.84|sp:.14 ch:.11 hd:.22;1.08|sp:.04 ch:.04 hd:.1;1.3|sp:0 ch:0 hd:0' },
  // Salut profond : bassin reculé, pieds calculés par --pieds, tête qui mène et bras qui accompagnent
  bow_deep: { d: 2.3, k: K(`.24|hd:.22 ch:.12 uaR:-.28,-.5,.06 faR:-1.1 haR:.08 uaL:.18,0,.08 faL:-.12 haL:-.06 th:-.1 sh:.18 ft:-.08;
    .52|hp:0,0,0,0,-.018,-.048 sp:.58 ch:.34 uaR:-.54,-.92,.05 faR:-1.98 haR:.16 uaL:.46,0,.11 faL:-.18 haL:-.14 th:-.22 sh:.36 ft:-.14;
    .76|hp:0,0,0,0,-.024,-.058 sp:.86 ch:.46 hd:.32 uaR:-.56,-.96,.05 faR:-2.08 haR:.2 uaL:.56,0,.12 faL:-.22 haL:-.16 th:-.25 sh:.41 ft:-.16;
    1.18|hp:0,0,0,0,-.024,-.058 sp:.84 ch:.44 hd:.34 haR:.14 haL:-.1 th:-.25 sh:.41 ft:-.16;
    1.54|hp:0,0,0,0,-.02,-.052 sp:.82 ch:.42 hd:.3 uaR:-.54,-.94,.05 faR:-2.02 haR:.18 uaL:.52,0,.12 faL:-.2 haL:-.14 th:-.23 sh:.38 ft:-.15;
    1.92|hp:0,0,0,0,-.006,-.016 sp:.28 ch:.16 hd:.22 uaR:-.24,-.42,.04 faR:-.92 haR:.08 uaL:.2,0,.06 faL:-.1 haL:-.06 th:-.08 sh:.14 ft:-.06;
    2.3|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 ha:0 th:0 sh:0 ft:0`) },
  // Bâiller main devant la bouche : inspiration longue, poitrine qui gonfle, relâchement lent
  yawn_cover: { d: 2.2, k: K(`.28|hd:-.14 ch:-.05 uaR:-.68,-.14,-.38 faR:-1.65 haR:.15;.54|${MOUTH} hd:-.3 ch:-.12;
    1.04|uaR:-1.24,-.22,-.72 faR:-2.78 haR:.44 hd:-.37 ch:-.17;1.52|${MOUTH} hd:-.34 ch:-.15;
    1.86|uaR:-.52,-.12,-.28 faR:-1.2 haR:.12 hd:-.1 ch:-.04;2.2|${R0}`) },
  // Petit haussement d'épaules : asymétrique, poignets ouverts
  shrug_small: { d: 0.9, k: '.16|hd:.05,0,.08 uaR:-.06,.3,.1 faR:-.5 haR:-.12;.32|uaL:-.1,.48,.14 uaR:-.12,.54,.17 faL:-.88 faR:-.94 haL:-.18 haR:-.24 hd:.06,0,.11;.54|ua:-.09,.46,.14 fa:-.86 ha:-.18 hd:.04,0,.09;.72|ua:-.04,.2,.07 fa:-.4 ha:-.06 hd:.02,0,.04;.9|ua:0 fa:0 ha:0 hd:0' },
  // Mains dans le dos (boucle 4 s) : respiration, poignet qui se croise et léger balancement de tête
  hands_behind: { d: 4, loop: 1, k: K(`0|${BACK} haL:.12 haR:-.08 ch:-.06 hd:-.04;
    .8|uaL:.46,.86,.1 uaR:.44,.84,.1 fa:-1.34 haL:.2 haR:-.16 ch:-.04 hd:-.02,.04;
    1.65|ua:.48,.86,.11 fa:-1.39 haL:.06 haR:.12 ch:-.08 hd:-.01,.02;
    2.5|uaL:.44,.84,.1 uaR:.47,.86,.11 fa:-1.35 haL:.18 haR:-.14 ch:-.05 hd:-.03,-.05;
    3.3|ua:.46,.85,.1 fa:-1.36 haL:.1 haR:-.06 ch:-.07 hd:-.04,-.02`) },
  // Main sur la garde (boucle 3,2 s) : souffle calme, doigts qui resserrent la garde, gauche souple
  hand_on_hilt: { d: 3.2, loop: 1, k: K(`0|uaR:-.2,-1,.05 faR:-1.6 haR:.12 uaL:.1,0,.15 faL:-.9 haL:-.06 ch:-.04;
    .65|uaR:-.21,-1.02,.05 faR:-1.62 haR:.22 uaL:.11,0,.16 faL:-.88 haL:.08 ch:-.02;
    1.35|uaR:-.23,-1,.05 faR:-1.64 haR:.08 uaL:.13,0,.15 faL:-.94 haL:-.12 ch:-.06;
    2.05|uaR:-.21,-.98,.05 faR:-1.59 haR:.2 uaL:.11,0,.14 faL:-.91 haL:.06 ch:-.03;
    2.65|uaR:-.2,-1.01,.05 faR:-1.61 haR:.14 uaL:.1,0,.15 faL:-.89 haL:-.04 ch:-.05`) },
  // Se frotter les reins : dos qui se cambre après la main, deux massages avec poignet souple
  rub_back: { d: 2.6, k: K(`.28|uaR:.32,.48,.12 faR:-.95 haR:-.12 hd:-.04;.52|uaR:.5,.82,.15 faR:-1.62 haR:-.28 sp:-.13 hd:-.1;
    1|uaR:.52,.8,.22 faR:-1.74 haR:.12 sp:-.16 hd:-.12;1.5|uaR:.48,.82,.14 faR:-1.58 haR:-.26 sp:-.13 hd:-.09;
    2|uaR:.52,.8,.21 faR:-1.72 haR:.1 sp:-.11 hd:-.08;2.3|uaR:.24,.36,.08 faR:-.75 haR:-.06 sp:-.03 hd:-.02;2.6|uaR:0 faR:0 haR:0 sp:0 hd:0`) },
  // S'étirer le dos : mains aux reins puis cambrure progressive du bas vers la tête
  stretch_back: { d: 2.4, k: K(`.3|ua:.28,.5,.08 fa:-.95 ha:-.14 sp:-.1 hd:-.08;.62|${BACK.replace('fa:-1.35', 'fa:-1.6')} ha:-.28 sp:-.3 ch:-.16 hd:-.26;
    1.12|ua:.46,.86,.11 fa:-1.64 ha:-.32 sp:-.35 ch:-.19 hd:-.32;1.54|ua:.45,.85,.1 fa:-1.58 ha:-.22 sp:-.33 ch:-.17 hd:-.28;
    1.98|ua:.2,.38,.05 fa:-.75 ha:-.06 sp:-.1 ch:-.05 hd:-.1;2.4|${A0}`) },
  // Se gratter la nuque : tête qui penche d'abord, 3 petits va-et-vient vifs du poignet
  scratch_neck: { d: 1.8, k: K(`.2|hd:.16 uaR:-.88,-.1,.35 faR:-1.4 haR:.12;.42|uaR:-1.62,-.2,.6 faR:-2.52 haR:.28 hd:.23;
    .66|faR:-2.34 haR:-.12 hd:.21;.92|faR:-2.56 haR:.28 hd:.24;1.18|faR:-2.34 haR:-.1 hd:.2;
    1.46|uaR:-.75,-.1,.28 faR:-1.15 haR:.08 hd:.08;1.8|uaR:0 faR:0 haR:0 hd:0`) },
  // Tâter sa bourse à la ceinture : regard qui plonge d'abord, deux tapotements du poignet
  check_purse: { d: 1.8, k: K(`.2|hd:.3,-.18 ch:.04,-.07 uaR:.06,0,.15 faR:-.55 haR:.08;.38|uaR:.1,0,.22 faR:-.92 haR:.24 hd:.36,-.22 ch:.06,-.11;
    .62|faR:-1.14 haR:-.16;.86|faR:-.88 haR:.24;1.14|faR:-1.12 haR:-.12 hd:.32,-.19 ch:.05,-.09;
    1.46|uaR:.04,0,.1 faR:-.45 haR:.06 hd:.12,-.07 ch:.02,-.03;1.8|${R0}`) },
  // Rajuster son col : mains asymétriques, petit coup de menton puis tirage net
  adjust_collar: { d: 1.6, k: K(`.2|hd:-.08 uaR:-.52,-.36,.08 faR:-1.4 haR:.12 uaL:-.44,-.3,.07 faL:-1.2 haL:.08;
    .38|ua:-.9,-.6,.1 fa:-2.42 ha:.24 hd:-.13;.72|uaL:-.96,-.6,.15 uaR:-.94,-.58,.13 fa:-2.46 ha:-.14 hd:-.17;
    1.04|ua:-.88,-.58,.1 fa:-2.34 ha:.18 hd:-.1;1.32|ua:-.38,-.25,.05 fa:-1.05 ha:.06 hd:-.04;1.6|ua:0 fa:0 ha:0 hd:0`) },
  // Se frotter les mains : regard qui descend, trois frottements alternés avec poignets souples
  rub_hands: { d: 1.8, k: K(`.18|hd:.12 ua:-.3,-.42,.04 fa:-1.15 ha:.1;.34|ua:-.5,-.7,.05 fa:-1.92 ha:.2 hd:.16;
    .58|uaL:-.5,-.58,.05 uaR:-.5,-.82,.05 faL:-1.84 faR:-1.98 haL:.24 haR:-.16;
    .82|uaL:-.5,-.82,.05 uaR:-.5,-.58,.05 faL:-1.98 faR:-1.84 haL:-.16 haR:.24;
    1.08|uaL:-.5,-.58,.05 uaR:-.5,-.82,.05 faL:-1.86 faR:-1.96 haL:.22 haR:-.14 hd:.14;
    1.44|ua:-.24,-.34,.03 fa:-.92 ha:.06 hd:.05;1.8|ua:0 fa:0 ha:0 hd:0`) },
  // Se caresser le menton : coude soutenu par la gauche, regard pensif qui dérive
  chin_stroke: { d: 3, k: K(`.24|hd:.05,.08 uaL:-.18,-.65,.08 faL:-.95 haL:.08 uaR:-.6,-.24,-.22 faR:-1.55 haR:.12;
    .52|uaR:-1.1,-.4,-.4 faR:-2.6 haR:.32 uaL:-.3,-1.1,.12 faL:-1.55 haL:.14 hd:.06,.11;
    1.18|faR:-2.52 haR:.08 hd:.11,.05;1.88|faR:-2.62 haR:.34 hd:.04,-.09 haL:.06;
    2.42|uaR:-1.08,-.38,-.38 faR:-2.56 haR:.18 uaL:-.28,-1.06,.12 faL:-1.5 hd:.04,-.03;
    2.72|uaR:-.45,-.16,-.15 faR:-1.05 haR:.06 uaL:-.12,-.45,.05 faL:-.6 haL:0 hd:.01;3|uaR:0 faR:0 haR:0 uaL:0 faL:0 haL:0 hd:0`) },
  // Faire craquer le cou : à gauche puis à droite avec contre-inclinaison d'épaules
  crack_neck: { d: 1.4, k: '.16|hd:0,0,.18 ch:0,0,-.02;.32|hd:0,0,.4 ch:0,0,-.07;.5|hd:.03,0,.04 ch:0,0,.01;.72|hd:0,0,-.4 ch:0,0,.07;1.02|hd:.02,0,-.34 ch:0,0,.05;1.22|hd:0,0,-.12 ch:0,0,.02;1.4|hd:0 ch:0' },
  // S'essuyer les mains sur le tablier : deux passages nets de haut en bas avec poignets souples
  wipe_hands: { d: 1.8, k: K(`.16|hd:.22 ua:-.28,-.32,.04 fa:-.95 ha:.14;.32|ua:-.46,-.5,.05 fa:-1.52 ha:.28 hd:.31;
    .6|ua:-.14,-.4,.05 fa:-1.08 ha:-.2 hd:.28;.9|ua:-.46,-.5,.05 fa:-1.52 ha:.26 hd:.3;
    1.2|ua:-.14,-.4,.05 fa:-1.08 ha:-.18 hd:.24;1.5|ua:-.08,-.18,.02 fa:-.48 ha:.04 hd:.09;1.8|ua:0 fa:0 ha:0 hd:0`) },
  // Faire craquer ses doigts : poussée vers l'avant, poignets en extension puis relâchement
  crack_knuckles: { d: 1.5, k: K(`.18|hd:.08 ch:.03 ua:-.68,-.38,.04 fa:-.75 ha:.12;.36|ua:-1.16,-.6,.05 fa:-1.06 ha:.26 ch:.06 hd:.12;
    .68|ua:-1.32,-.6,.05 fa:-.82 ha:-.32 ch:.09 hd:.15;1|ua:-1.14,-.58,.05 fa:-1.06 ha:.18 ch:.05 hd:.1;
    1.26|ua:-.52,-.26,.02 fa:-.52 ha:.04 ch:.02 hd:.04;1.5|ua:0 fa:0 ha:0 ch:0 hd:0`) },
  // Taper du pied : talon posé fixe (0 cm glisse), pointe qui bat 3 temps francs
  tap_foot: { d: 1.6, k: '.18|thR:0 shR:.01 ftR:-.35;.38|ftR:.01;.58|thR:0 shR:.01 ftR:-.36;.8|ftR:.01;1|thR:0 shR:.01 ftR:-.32;1.22|ftR:0;1.6|thR:0 shR:0 ftR:0' },
  // Sautiller sur place : flexion amortie sans enfoncer le pied, deux petits bonds vifs
  hop_skip: { d: 1.2, k: K(`.18|hp:0,0,0,0,-.045,0 th:-.32 sh:.62 ft:-.28;.34|hp:0,0,0,0,.095,0 th:-.08 sh:.14 ftL:.28 ftR:.22;
    .5|hp:0,0,0,0,-.04,0 th:-.3 sh:.58 ft:-.26;.66|hp:0,0,0,0,.085,0 th:-.08 sh:.14 ftL:.22 ftR:.26;
    .84|hp:0,0,0,0,-.032,0 th:-.26 sh:.5 ft:-.22;1.02|hp:0,0,0,0,-.01,0 th:-.1 sh:.2 ft:-.09;1.2|hp:0 th:0 sh:0 ft:0`) },
  // Regarder par-dessus son épaule : tête en avance, épaules puis bas du dos
  look_back: { d: 1.8, k: '.24|hd:.02,.52 ch:0,.14;.48|sp:0,.3 ch:0,.42 hd:.02,.88;.88|sp:0,.31 ch:0,.41 hd:.05,.84;1.22|sp:0,.28 ch:0,.38 hd:.04,.76;1.52|sp:0,.1 ch:0,.14 hd:.01,.26;1.8|sp:0 ch:0 hd:0' },
  // Lever les yeux au ciel : tête puis cou puis poitrine qui s'ouvre, léger balayage du regard
  gaze_up: { d: 2.4, k: '.34|hd:-.32 nk:-.05 ch:-.02;.62|hd:-.46 nk:-.11 ch:-.06;1.18|hd:-.48,.09 nk:-.12 ch:-.07;1.68|hd:-.45,.16 nk:-.11 ch:-.05;2.06|hd:-.18,.06 nk:-.04 ch:-.02;2.4|hd:0 nk:0 ch:0' }
};
