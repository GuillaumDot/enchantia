// www/src/clips_fight2.js — Gestes du combat P2 (format et bibliothèque : anim_lib.js ; joués par fight_more.js, fight_ring.js et
// fight_fx.js). dodge_roll : roulade sur l'épaule vers la droite (« @l » : vers la gauche), appel 0,1 | roulé 0,4 | relevé 0,2, les bras
// protègent la tête ; le corps se déplace vraiment (u.lng, fight_more.js), le clip ne fait que rouler. ground_guard : à terre sur le dos, genoux montés, avant-bras croisés devant le visage, la tête relevée vers
// l'attaquant (tenue). kick_up : de là, un coup de pied vers celui qui s'approche. crawl_back : ramper en arrière sur les coudes.
// Achever un homme à terre, un geste par famille d'arme (FINISH) : armé haut, pause, coup, maintien, retrait ; marque « hit » au contact.
import { BACK, KNEE1 } from './clips_move.js';
const K = (s) => s.replace(/\n\s*/g, '');
const Z = 'hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 thL:0 shL:0 thR:0 shR:0 ftL:0 ftR:0';
const GG = `${BACK} hd:.45,0,0 ch:.12 uaL:-1.55,-.95,.2 faL:-2.05 uaR:-1.55,-.95,.2 faR:-2.05 th:-1.05,0,.1 sh:1.7 ft:.3`, G = (add) => `${GG} ${add}`, B = (add) => `${BACK} ${add}`; // à terre, en garde (un os renommé remplace celui de la pose de base : anim_lib.parse)
const TUCK = 'ua:-1.85,-.8,.1 fa:-2.1 hd:.6 nk:.2'; // bras autour de la tête
export const FINISH = Object.freeze({ blade: 'finish_blade_down', dagger: 'finish_dagger', heavy: 'finish_heavy', pole: 'finish_pole', staff: 'finish_heavy', fists: 'finish_down' });
export const FIGHT2_CLIPS = {
  dodge_roll: { d: 0.7, k: K(`0|${Z};.1|hp:.25,0,0,0,-.3,0 sp:.45 ch:.2 ${TUCK} th:-.9 sh:1.3 ft:.2;
    .25|hp:.9,-.3,-.4,-.1,-.62,.1 sp:.9 ch:.3 ${TUCK} thL:-1.4 shL:1.9 thR:-1.1 shR:1.6;
    .4|hp:1.2,-.5,-.9,-.15,-.68,.15 sp:.9 ch:.3 ${TUCK} thL:-1.5 shL:2 thR:-1.3 shR:1.8;
    .5|hp:.5,-.2,-.3,-.1,-.45,.1 sp:.55 ch:.2 ua:-.8,0,.4 fa:-1 hd:.2 thL:-1.2 shL:1.6 thR:-.5 shR:1.4;
    .7|hp:0 sp:.1 ch:0 hd:0 ua:0 fa:0 thL:0 shL:0 thR:0 shR:0`) },
  ground_guard: { d: 2.4, loop: 1, k: `0|${GG};1.2|${G('hd:.4,.15,0 ch:.15')}` },
  kick_up: { d: 0.55, k: K(`0|${GG};.12|${G('thR:-1.45,0,.1 shR:1.9 ftR:.5')};.24|${G('hp:-1.57,0,0,0,-.8,-.05 thR:-1.6,0,.05 shR:.1 ftR:-.3 hd:.5')};
    .38|${G('thR:-1.3 shR:1.4')};.55|${GG}`) },
  crawl_back: { d: 1.2, k: K(`0|${GG};.2|${B('hd:.4 ch:.1 ua:.55,0,.35 fa:-1.35 thL:-1.2,0,.1 shL:1.9 ftL:.2 thR:-.4 shR:.6')};
    .5|${B('hp:-1.5,0,0,0,-.74,-.12 hd:.4 ch:.12 ua:.35,0,.3 fa:-1.1 thL:-.5 shL:.7 thR:-1.2,0,.1 shR:1.9 ftR:.2')};
    .8|${B('hp:-1.5,0,0,0,-.74,-.22 hd:.4 ch:.1 ua:.55,0,.35 fa:-1.35 thL:-1.2,0,.1 shL:1.9 thR:-.4 shR:.6')};1.2|${GG}`) },
  finish_blade_down: { d: 1.4, ev: '.66:hit', k: K(`0|${Z};.45|sp:-.15 ch:-.12 hd:.25 ua:-2.7,-.5,.1 fa:-1.2 haR:.3 th:-.15 sh:.25;
    .6|sp:-.17 ch:-.14 hd:.28 ua:-2.75,-.5,.1 fa:-1.15 th:-.15 sh:.25;.68|hp:0,0,0,0,-.22,.08 sp:.65 ch:.35 hd:.2 ua:-.7,-.55,.05 fa:-.3 thL:-.9 shL:1.1 thR:-.2 shR:1;
    1.05|hp:0,0,0,0,-.2,.06 sp:.6 ch:.3 hd:.25 ua:-.75,-.55,.05 fa:-.35 thL:-.9 shL:1.1 thR:-.2 shR:1;1.4|${Z}`) },
  finish_dagger: { d: 1.5, ev: '.7:hit', k: K(`0|${Z};.4|${KNEE1} sp:.35 ch:.15 hd:.35 uaR:-2.4,-.3,.2 faR:-1.5 uaL:-.6,-.4,.2 faL:-.5;
    .58|${KNEE1} sp:.35 ch:.12 hd:.38 uaR:-2.5,-.3,.2 faR:-1.4 uaL:-.6,-.4,.2 faL:-.5;.72|${KNEE1} sp:.75 ch:.35 hd:.3 uaR:-.9,-.3,.1 faR:-.25 uaL:-.9,-.2,.2 faL:-.3;
    1.1|${KNEE1} sp:.7 ch:.3 hd:.3 uaR:-.9,-.3,.1 faR:-.3 uaL:-.9,-.2,.2 faL:-.3;1.5|${Z}`) },
  finish_heavy: { d: 1.5, ev: '.72:hit', k: K(`0|${Z};.5|hp:0,0,0,0,-.05,-.05 sp:-.3 ch:-.25 hd:.2 ua:-2.9,-.3,.15 fa:-.6 thL:-.3 shL:.3;
    .66|sp:-.32 ch:-.27 hd:.22 ua:-2.95,-.3,.15 fa:-.55 thL:-.3 shL:.3;.74|hp:0,0,0,0,-.25,.1 sp:.8 ch:.4 hd:.2 ua:-.6,-.3,.1 fa:-.2 thL:-1 shL:1.1 thR:-.1 shR:.9;
    1.12|hp:0,0,0,0,-.22,.08 sp:.75 ch:.35 hd:.25 ua:-.65,-.3,.1 fa:-.25 thL:-1 shL:1.1 thR:-.1 shR:.9;1.5|${Z}`) },
  finish_pole: { d: 1.4, ev: '.66:hit', k: K(`0|${Z};.45|sp:-.1 ch:-.1 hd:.3 uaR:-2.3,-.4,.2 faR:-1.4 uaL:-1.7,-.6,.2 faL:-1.1;
    .6|sp:-.12 ch:-.12 hd:.32 uaR:-2.35,-.4,.2 faR:-1.35 uaL:-1.75,-.6,.2 faL:-1.05;.68|hp:0,0,0,0,-.15,.05 sp:.5 ch:.25 hd:.3 uaR:-1.1,-.4,.1 faR:-.5 uaL:-.8,-.6,.1 faL:-.4 thL:-.6 shL:.8;
    1.05|hp:0,0,0,0,-.14,.04 sp:.48 ch:.25 hd:.32 uaR:-1.1,-.4,.1 faR:-.55 uaL:-.8,-.6,.1 faL:-.45 thL:-.6 shL:.8;1.4|${Z}`) }
};
