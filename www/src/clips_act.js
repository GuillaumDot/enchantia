// www/src/clips_act.js — Gestes envers un objet, une bête ou quelqu'un (format : anim_lib.js) : ramasser à terre, prendre sur une
// table, donner, frapper à une porte, caresser, nourrir à la main, approcher une bête pour la dompter, dépecer, boire au ruisseau,
// lancer, pousser une épave, allumer un feu, dégainer. « ev » marque l'instant où la main touche : c'est là que l'objet change de
// main, et c'est sur lui que anim_touch.js amène la main (le geste est écrit pour une cible moyenne, la main fait le reste).
import { KNEE1 } from './clips_move.js';
const K = (s) => s.replace(/\n\s*/g, '');
const MOUTH = 'uaR:-1.21,-.23,-.71 faR:-2.82 haR:.4';
export const ACTS = {
  // Ramasser à terre : un pas, on fléchit, la main descend devant le pied, se referme, on se redresse l'objet contre soi
  pickup: { d: 1.3, ev: '.6:grab', k: K(`.3|hp:0,0,0,0,-.22,-.05 sp:.5 ch:.2 hd:-.15 thL:-1,0,.1 shL:1.2 ftL:-.25 thR:-.3,0,.1 shR:1.1 ftR:.35 uaR:-.9,-.2,.05 faR:-.3 haR:0 uaL:.2,0,.15 faL:-.4;
    .58|hp:0,.12,0,0,-.5,-.02 sp:.8,.12 ch:.3 hd:-.3 thL:-1.6,0,.15 shL:1.9 ftL:-.4 thR:-.2,0,.1 shR:1.9 ftR:.55 uaR:-1.5,-.2,.05 faR:-.15 haR:.3 uaL:-.3,0,.2 faL:-.6;
    .76|hp:0,.12,0,0,-.5,-.02 sp:.78,.12 thL:-1.6,0,.15 shL:1.9 thR:-.2,0,.1 shR:1.9 uaR:-1.4,-.2,.05 faR:-.4 haR:.8;
    1.02|hp:0,0,0,0,-.15,-.03 sp:.3 ch:.1 hd:-.05 thL:-.6 shL:.8 ftL:-.1 thR:-.15 shR:.6 ftR:.2 uaR:-.4,-.5,.05 faR:-1.4 haR:.6 uaL:0,0,.1 faL:-.3;
    1.3|hp:0 sp:0 ch:0 hd:0 thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0 uaR:0 faR:0 haR:0 uaL:0 faL:0`) },
  // Le même geste quand on est déjà bas (accroupi, à genoux, assis) ou que l'objet est à hauteur de main : le bras seul
  pickup_low: { d: 1, ev: '.42:grab', k: '.35|uaR:-1.35,-.2,.05 faR:-.2 haR:0 ch:.3 hd:-.1;.5|haR:.7 faR:-.35;.7|uaR:-.5,-.5,.05 faR:-1.3 haR:.6 ch:.1;1|uaR:0 faR:0 haR:0 ch:0 hd:0' },
  pickup_high: { d: 0.95, ev: '.4:grab', k: '.3|uaR:-1.3,-.15,.05 faR:-.4 haR:0 ch:.08,.12;.48|haR:.6 faR:-.5;.7|uaR:-.5,-.5,.05 faR:-1.4 haR:.5 ch:0;.95|uaR:0 faR:0 haR:0 ch:0' },
  // Tendre quelque chose à quelqu'un, paume ouverte, et attendre qu'il le prenne
  give: { d: 1.4, ev: '.6:give', k: '.35|uaR:-1,.6,.05 faR:-.7 haR:-.3 ch:.08 hd:.05;.9|uaR:-1.05,.6,.05 faR:-.6 haR:-.3 ch:.1 hd:.05;1.4|uaR:0 faR:0 haR:0 ch:0 hd:0' },
  take: { d: 1.2, ev: '.45:grab', k: '.3|uaR:-1.1,-.1,.05 faR:-.5 haR:0 ch:.08;.5|haR:.6;.8|uaR:-.4,-.6,.05 faR:-1.6 haR:.3 ch:0;1.2|uaR:0 faR:0 haR:0' },
  knock: { d: 1.3, ev: '.42:knock .66:knock .9:knock', k: '.3|uaR:-1.3,.2,.1 faR:-1.7 hd:.05;.42|faR:-1.3;.54|faR:-1.7;.66|faR:-1.3;.78|faR:-1.7;.9|faR:-1.3 uaR:-1.3,.2,.1;1.3|uaR:0 faR:0 hd:0' },
  // Caresser une bête basse (chien, loup, chèvre) : on se penche, la main passe et repasse
  pet: { d: 2.4, ev: '.5:touch', k: K(`.5|hp:0,0,0,0,-.12,-.04 sp:.55 ch:.2 hd:-.25 th:-.55 sh:.7 ft:-.15 uaR:-1.2,-.1,.05 faR:-.3 haR:.3 uaL:-.1,0,.1 faL:-.7;.9|uaR:-1,-.1,.05 faR:-.6;
    1.3|uaR:-1.2,-.1,.05 faR:-.3;1.7|hp:0,0,0,0,-.12,-.04 sp:.55 ch:.2 hd:-.25 th:-.55 sh:.7 ft:-.15 uaR:-1,-.1,.05 faR:-.6 haR:.3;2.4|hp:0 sp:0 ch:0 hd:0 th:0 sh:0 ft:0 uaR:0 faR:0 haR:0 uaL:0 faL:0`) },
  // Flatter l'encolure d'une bête haute (cheval, bœuf) : debout, le bras levé
  pet_high: { d: 2.2, ev: '.45:touch', k: '.45|uaR:-1.6,0,.15 faR:-.4 haR:.3 ch:.05,.1 hd:-.08;.85|uaR:-1.35,0,.15 faR:-.7;1.25|uaR:-1.6,0,.15 faR:-.4;1.65|uaR:-1.35,0,.15 faR:-.7 haR:.3 ch:.05,.1 hd:-.08;2.2|uaR:0 faR:0 haR:0 ch:0 hd:0' },
  // Nourrir à la main : la main va à la besace, puis s'offre paume en l'air, et attend
  feed_hand: { d: 2.6, ev: '1:feed', k: K(`.4|uaR:.05,-.4,.1 faR:-1.35 hd:.2;.95|hp:0,0,0,0,-.05,-.03 sp:.35 ch:.12 hd:-.15 uaR:-1.15,.7,.05 faR:-.45 haR:-.3 th:-.3 sh:.4 ft:-.1;
    1.9|hp:0,0,0,0,-.05,-.03 sp:.37 ch:.12 hd:-.15 uaR:-1.18,.7,.05 faR:-.4 haR:-.3 th:-.3 sh:.4 ft:-.1;2.6|hp:0 sp:0 ch:0 hd:0 uaR:0 faR:0 haR:0 th:0 sh:0 ft:0`) },
  // Approcher une bête : bas sur les jambes, la main avance lentement, paume vers le sol, sans la regarder en face
  tame: { d: 2.8, ev: '1.4:touch', k: K(`.8|hp:0,0,0,0,-.2,-.05 sp:.4 ch:.15 hd:-.1,.25 th:-.8,0,.1 sh:1.1 ft:-.3 uaR:-1.1,-.1,.05 faR:-.35 haR:.25 uaL:.15,0,.2 faL:-.3;
    2.1|hp:0,0,0,0,-.2,-.05 sp:.42 ch:.15 hd:-.1,.25 th:-.8,0,.1 sh:1.1 ft:-.3 uaR:-1.2,-.1,.05 faR:-.25 haR:.25;2.8|hp:0 sp:0 ch:0 hd:0 th:0 sh:0 ft:0 uaR:0 faR:0 haR:0 uaL:0 faL:0`) },
  // Dépecer : un genou à terre, une main tient, le couteau va et vient
  butcher: { d: 1.2, loop: 1, ev: '.3:cut', k: `0|${KNEE1} sp:.55 ch:.2 hd:-.15 uaL:-1,-.25,.05 faL:-.5 uaR:-.9,-.3,.05 faR:-.8;.6|uaR:-1.15,-.3,.05 faR:-.4` },
  // Fouiller un sac, un tas ou une dépouille (ground.js) : un genou à terre, le buste penché dessus, les mains cherchent tour à tour
  rummage: { d: 1.6, loop: 1, ev: '.4:rustle 1.2:rustle', k: K(`0|${KNEE1} sp:.6 ch:.25 hd:-.15 uaR:-1.2,-.25,.05 faR:-.35 haR:.3 uaL:-.95,-.25,.05 faL:-.8 haL:.3;.4|uaR:-1.05,-.3,.05 faR:-.75 haR:.7 hd:-.2,.12;
    .8|uaR:-.95,-.25,.05 faR:-.8 haR:.3 uaL:-1.2,-.25,.05 faL:-.35 haL:.3 hd:-.15;1.2|uaL:-1.05,-.3,.05 faL:-.75 haL:.7 hd:-.2,-.12`) },
  // Boire au ruisseau : accroupi, les deux mains en coupe plongent, montent à la bouche
  scoop: { d: 2.5, ev: '.85:splash 1.45:sip', k: K(`.5|hp:0,0,0,0,-.42,-.1 sp:.6 ch:.25 hd:-.2 th:-1.45,0,.2 sh:2.1 ft:-.7 ua:-1.2,-.4,.05 fa:-.35 ha:0;.85|ua:-1.25,-.45,.05 fa:-.3 ha:.4;
    1.3|hp:0,0,0,0,-.42,-.1 sp:.35 ch:.1 hd:.1 th:-1.45,0,.2 sh:2.1 ft:-.7 ua:-.9,-.55,.05 fa:-2.3 ha:.4;1.8|hp:0,0,0,0,-.42,-.1 sp:.33 hd:-.15 th:-1.45,0,.2 sh:2.1 ft:-.7 ua:-.9,-.55,.05 fa:-2.35;
    2.5|hp:0 sp:0 ch:0 hd:0 th:0 sh:0 ft:0 ua:0 fa:0 ha:0`) },
  // Lancer : le bras arme derrière l'épaule, le corps se déroule, la main lâche devant
  throw: { d: 1, ev: '.45:release', k: K(`.28|hp:0,-.3,0,0,-.03,-.05 sp:-.05,-.3 ch:-.1,-.35 uaR:-2.3,.9,1 faR:-1.6 uaL:-1.2,0,.2 faL:-.3 thL:-.35 shL:.3 thR:.25 shR:.3;
    .45|hp:0,.25,0,0,-.06,.08 sp:.2,.3 ch:.15,.35 uaR:-1.9,0,.2 faR:-.3 uaL:-.2,0,.3 faL:-.8 thL:-.5 shL:.55 thR:.35 shR:.25;.62|uaR:-.9,-.4,.05 faR:-.2 sp:.3,.35;
    1|hp:0 sp:0 ch:0 uaR:0 faR:0 uaL:0 faL:0 thL:0 shL:0 thR:0 shR:0`) },
  // Pousser de tout son poids (épave, charrette embourbée)
  push: { d: 1.6, ev: '.6:shove', k: K(`.4|hp:0,0,0,0,-.12,.05 sp:.5 ch:.2 hd:-.3 ua:-1.35,0,.1 fa:-.9 thL:-.7 shL:.8 thR:.4 shR:.5 ftR:.3;
    .9|hp:0,0,0,0,-.14,.2 sp:.55 ch:.2 hd:-.3 ua:-1.45,0,.1 fa:-.25 thL:-.9 shL:.7 thR:.6 shR:.3 ftR:.4;1.2|hp:0,0,0,0,-.13,.18 ua:-1.45,0,.1 fa:-.3 thL:-.85 shL:.7 thR:.55 shR:.3;
    1.6|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 thL:0 shL:0 thR:0 shR:0 ftR:0`) },
  // Manier quelque chose à hauteur de ceinture (verrou, harnais, sac, établi)
  use: { d: 1.1, ev: '.5:use', k: '.3|ua:-.6,-.4,.05 fa:-1.1 ch:.12 hd:.2;.5|uaR:-.75,-.4,.05 faR:-.9;.7|uaR:-.6,-.4,.05 faR:-1.1 uaL:-.75,-.4,.05 faL:-.9;1.1|ua:0 fa:0 ch:0 hd:0' },
  // Allumer un feu : un genou à terre, le briquet frappe trois fois
  kindle: { d: 2.3, ev: '.95:spark 1.25:spark 1.55:spark', k: K(`.5|${KNEE1} sp:.5 ch:.2 hd:-.1 ua:-1,-.45,.05 fa:-.6;.8|uaR:-.85,-.45,.05 faR:-.9;.95|uaR:-1.05,-.45,.05 faR:-.55;1.1|uaR:-.85,-.45,.05 faR:-.9;
    1.25|uaR:-1.05,-.45,.05 faR:-.55;1.4|uaR:-.85,-.45,.05 faR:-.9;1.55|${KNEE1} sp:.5 ch:.2 hd:-.1 uaR:-1.05,-.45,.05 faR:-.55 uaL:-1,-.45,.05 faL:-.6;
    2.3|hp:0 thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0 sp:0 ch:0 hd:0 ua:0 fa:0`) },
  // Une bouchée prise debout
  bite: { d: 1.5, ev: '.4:bite', k: `.35|${MOUTH} hd:.05;.7|${MOUTH} hd:.05;.95|uaR:-.3,-.45,.05 faR:-1.45 haR:0 hd:.1;1.15|hd:.04;1.5|uaR:0 faR:0 hd:0` },
  // À cheval : à califourchon, cuisses ouvertes autour du flanc, genoux pliés, les mains basses aux rênes ; le bassin suit le trot
  ride: { d: 0.6, loop: 1, k: '0|hp:0,0,0,0,-.42 sp:.12 ch:.05 hd:-.05 th:-1.2,0,.55 sh:1.3 ft:.3 ua:-.5,0,.12 fa:-1.15;.3|hp:0,0,0,0,-.37 sp:.17 ch:.08 hd:-.08 th:-1.2,0,.55 sh:1.3 ft:.3 ua:-.46,0,.12 fa:-1.22;.6|hp:0,0,0,0,-.42 sp:.12 ch:.05 hd:-.05 th:-1.2,0,.55 sh:1.3 ft:.3 ua:-.5,0,.12 fa:-1.15' },
  // Dégainer : les yeux et la main vont à la hanche opposée, la lame sort haut (qu'on la voie de loin), puis redescend en garde basse
  draw: { d: 1, ev: '.32:draw', k: '.22|uaR:-.35,-1.1,.05 faR:-1.5 ch:.05,.25 hd:.18,.15;.32|uaR:-.4,-1.05,.05 faR:-1.45 ch:.05,.27 hd:.2,.15;.58|uaR:-2.3,-.25,.45 faR:-.35 ch:0,-.15 hd:-.05 sp:-.05;.75|uaR:-2.2,-.25,.45 faR:-.45 ch:0,-.12 hd:0 sp:-.03;1|uaR:0 faR:0 ch:0 hd:0 sp:0' }
};
