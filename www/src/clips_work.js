// www/src/clips_work.js — Gestes de métier (format : anim_lib.js) : bûcher, miner, biner, semer, moissonner, cueillir, pêcher,
// touiller la marmite, laver au ruisseau, pétrir, balayer, scier, bêcher, traire, clouer, entretenir le feu, lancer le seau. Les outils à
// deux mains gardent les mains près de l'axe du corps (vrille interne) ; « ev » marque l'instant où l'outil touche (son, éclats).
import { KNEE1, KNEE2 } from './clips_move.js';
const K = (s) => s.replace(/\n\s*/g, '');
const LEGS = 'thL:-.3 shL:.35 thR:.2 shR:.28'; // appuis décalés, pied gauche devant
export const WORK = {
  // Bûcher : la cognée monte au-dessus de l'épaule, s'abat en travers, reste plantée un instant
  chop: { d: 1.3, loop: 1, ev: '.56:impact', k: K(`0|hp:0,-.1,0,0,0,0 sp:-.08,-.15 ch:-.15,-.25 hd:-.1 ua:-2.5,-.3,.25 fa:-1.6 thL:-.25 shL:.2 thR:.2 shR:.25;.36|ua:-2.68,-.3,.25 fa:-1.75 ch:-.2,-.3;
    .56|hp:0,.1,0,0,-.08,.04 sp:.3,.12 ch:.35,.2 hd:.05 ua:-.95,-.45,.05 fa:-.45 thL:-.4 shL:.55 thR:.25 shR:.4;.8|hp:0,.1,0,0,-.07,.04 sp:.28,.12 ch:.32,.2 ua:-1,-.45,.05 fa:-.5`) },
  // Miner : le pic part de l'épaule et frappe la roche à hauteur de ceinture
  mine: { d: 1.25, loop: 1, ev: '.52:impact', k: K(`0|hp:0,-.12 sp:-.05,-.2 ch:-.1,-.3 hd:0,.15 ua:-2.2,-.2,.35 fa:-1.7 ${LEGS};.33|ua:-2.35,-.2,.35 fa:-1.8;
    .52|hp:0,.12,0,0,-.06,.05 sp:.2,.15 ch:.25,.2 hd:0 ua:-1.25,-.4,.05 fa:-.35;.74|hp:0,.1,0,0,-.05,.04 ua:-1.2,-.4,.05 fa:-.45 sp:.18,.15 ch:.22,.2`) },
  // Biner : la houe se lève à mi-hauteur, mord la terre devant les pieds, puis on tire à soi
  hoe: { d: 1.5, loop: 1, ev: '.5:impact', k: K(`0|hp:0,0,0,0,-.03 sp:.2 ch:.05 hd:.1 ua:-1.7,-.4,.1 fa:-1.2 ${LEGS};.5|hp:0,0,0,0,-.1,.03 sp:.58 ch:.3 hd:-.15 ua:-.8,-.45,.05 fa:-.3;
    .95|hp:0,0,0,0,-.08,-.03 sp:.45 ch:.25 hd:-.1 ua:-.45,-.5,.05 fa:-1`) },
  // Semer à la volée : le sac contre le ventre, le bras droit lance en arc (se fait en marchant)
  sow: { d: 1.8, loop: 1, ev: '.6:cast', k: K(`0|uaL:-.25,-.5,.05 faL:-1.5 uaR:-.3,-.7,.05 faR:-1.5 ch:0,-.15 hd:.1;.35|uaR:-.4,-.8,.05 faR:-1.6;
    .65|uaR:-.9,.3,.9 faR:-.35 haR:-.3 ch:0,.3 hd:0,.2;1|uaR:-.5,.2,.5 faR:-.3 ch:0,.15;1.4|uaR:-.3,-.6,.05 faR:-1.4 ch:0,-.1 hd:.1`) },
  // Balayer : le manche tenu en travers, le buste suit le va-et-vient
  sweep: { d: 1.4, loop: 1, ev: '.35:brush 1.05:brush', k: K(`0|hp:0,.08 sp:.28,.2 ch:.12,.15 hd:.12 uaL:-.75,-.5,.05 faL:-.9 uaR:-.2,-.6,.05 faR:-1.3 ${LEGS};
    .7|hp:0,-.08 sp:.28,-.2 ch:.12,-.15 hd:.12 uaL:-.5,-.8,.05 faL:-1.2 uaR:-.35,-.3,.1 faR:-1`) },
  // Moissonner : cassé en deux, une main serre les tiges, la faucille les tranche, on se redresse à demi
  harvest: { d: 1.6, loop: 1, ev: '.6:cut', k: K(`0|hp:0,0,0,0,-.12,-.06 sp:.75 ch:.3 hd:-.4 th:-.55 sh:.6 ft:-.05 uaL:-1.1,-.3,.1 faL:-.5 uaR:-.9,.2,.5 faR:-.6;
    .6|uaR:-1.1,-.6,0 faR:-.5 sp:.78;1|hp:0,0,0,0,-.08,-.04 sp:.55 ch:.22 hd:-.25 uaL:-.7,-.3,.1 faL:-1 uaR:-.6,-.2,.2 faR:-.8;1.3|sp:.68 uaL:-1,-.3,.1 faL:-.6`) },
  // Cueillir : une main va au buisson, détache, rapporte au panier, puis l'autre
  gather: { d: 1.8, loop: 1, ev: '.32:pluck 1.22:pluck', k: K(`0|uaR:-1.15,-.2,.05 faR:-.55 haR:0 uaL:-.3,-.5,.05 faL:-1.4 ch:.12,.08 hd:.14;.3|haR:.5 faR:-.65;.55|uaR:-.4,-.6,.05 faR:-1.4 ch:.08,-.05;
    .9|uaL:-1.15,-.2,.05 faL:-.55 haL:0 uaR:-.3,-.5,.05 faR:-1.4 ch:.12,-.08;1.2|haL:.5 faL:-.65;1.45|uaL:-.4,-.6,.05 faL:-1.4 ch:.08,.05`) },
  // Lancer la ligne, puis attendre la touche
  fish_cast: { d: 1.3, hold: 1, tr: 1, next: 'fish_wait', ev: '.62:cast', k: K(`.4|uaR:-2.6,0,.4 faR:-1.3 ch:-.15,-.2 hd:-.1 uaL:-.3,-.5,.05 faL:-1.2;.62|uaR:-1.3,0,.1 faR:-.3 ch:.2,.15 hd:0;
    1.3|uaR:-.85,-.2,.05 faR:-.85 uaL:-.4,-.6,.05 faL:-1.3 ch:.05 hd:.05`) },
  fish_wait: { d: 3.2, loop: 1, k: '0|uaR:-.85,-.2,.05 faR:-.85 uaL:-.4,-.6,.05 faL:-1.3 ch:.05 hd:.05;1.6|uaR:-.9,-.2,.05 faR:-.8 hd:.08,.1;2.5|uaR:-.85,-.2,.05 faR:-.85;2.7|uaR:-.78,-.2,.05 faR:-1' },
  // Touiller : la cuillère tourne dans la marmite, l'autre main sur la hanche
  stir: { d: 1.3, loop: 1, k: K(`0|sp:.2 ch:.12 hd:.2 uaL:.18,-.9,.62 faL:-1.45 uaR:-.75,-.3,.05 faR:-.75;.325|uaR:-.85,-.15,.18 faR:-.6;.65|uaR:-.95,-.3,.05 faR:-.5;.975|uaR:-.85,-.5,-.05 faR:-.65`) },
  // Laver à genoux : les bras frottent d'avant en arrière
  wash: { d: 1.1, loop: 1, ev: '.3:scrub', k: `0|${KNEE2} sp:.65 ch:.25 hd:-.3 ua:-1.25,-.3,.05 fa:-.4;.55|sp:.55 ch:.2 ua:-1,-.35,.05 fa:-.9` },
  // Porter une charge devant soi (gardé en marchant)
  carry: { d: 2.4, loop: 1, k: '0|ua:-.3,-.35,.08 fa:-1.5 ch:-.1 hd:-.03;1.2|ua:-.32,-.35,.08 fa:-1.53 ch:-.08' },
  knead: { d: 1, loop: 1, k: '0|sp:.22 ch:.1 hd:.2 ua:-.6,-.35,.05 fa:-1;.5|sp:.34 ch:.16 hd:.22 ua:-.95,-.3,.05 fa:-.4' },
  // Affûter : la pierre court le long de la lame
  sharpen: { d: 0.9, loop: 1, ev: '.2:scrape', k: '0|uaL:-.5,-.5,.05 faL:-1.3 uaR:-.4,-.6,.05 faR:-1.5 hd:.25 ch:.08;.45|uaR:-.75,-.45,.05 faR:-1' },
  // Traire : accroupi, les mains tirent tour à tour
  milk: { d: 0.8, loop: 1, k: K(`0|hp:0,0,0,0,-.35,-.11 sp:.42 ch:.14 hd:-.1 th:-1.15,0,.17 sh:1.9 ft:-.76 uaL:-.9,-.2,.05 faL:-.5 uaR:-.75,-.2,.05 faR:-.85;
    .4|uaL:-.75,-.2,.05 faL:-.85 uaR:-.9,-.2,.05 faR:-.5`) },
  // Entretenir le feu : un genou à terre, on tisonne
  tend_fire: { d: 2.6, loop: 1, k: K(`0|${KNEE1} sp:.3 ch:.15 hd:.1 uaL:-.75,0,-.05 faL:-.75 uaR:-1.15,-.2,.05 faR:-.4;.9|uaR:-1.3,-.2,.05 faR:-.2;1.2|uaR:-1.15,-.3,.05 faR:-.45;
    1.5|uaR:-1.3,-.1,.05 faR:-.2;2|uaR:-1.1,-.2,.05 faR:-.5`) },
  // Jeter un seau d'eau : élan en arrière, volée vers l'avant
  bucket_throw: { d: 1.15, ev: '.62:splash', k: K(`.35|hp:0,-.25 sp:.15,-.3 ch:.1,-.2 ua:.35,-.3,.1 fa:-.5 thL:-.3 shL:.35 thR:.15 shR:.3;
    .62|hp:0,.2,0,0,-.03,.06 sp:.1,.25 ch:0,.2 ua:-1.5,-.3,.05 fa:-.35 thL:-.45 shL:.5 thR:.3 shR:.2;.8|ua:-1.7,-.3,.05 fa:-.2;1.15|hp:0 sp:0 ch:0 ua:0 fa:0 thL:0 shL:0 thR:0 shR:0`) },
  // Clouer : une main tient, l'autre frappe à petits coups
  build: { d: 0.7, loop: 1, ev: '.32:knock', k: '0|uaL:-1,-.35,.05 faL:-.7 uaR:-1.2,-.1,.1 faR:-1.6 hd:.05 ch:.08;.32|uaR:-1.1,-.2,.05 faR:-.75;.45|uaR:-1.12,-.2,.05 faR:-.9' },
  saw: { d: 0.9, loop: 1, ev: '.4:scrape', k: K(`0|hp:0,0,0,0,-.04 sp:.35,.1 ch:.15 hd:.15 uaL:-.9,-.35,.05 faL:-.5 uaR:-.15,-.3,.05 faR:-1.5 ${LEGS};.45|sp:.42,-.08 uaR:-.85,-.3,.05 faR:-.55`) },
  // Bêcher : on enfonce du pied, on fait levier, on rejette la terre sur le côté
  dig: { d: 1.9, loop: 1, ev: '.45:impact', k: K(`0|hp:0,0,0,0,-.06 sp:.4,.1 ch:.2 hd:-.1 uaL:-.9,-.4,.05 faL:-.4 uaR:-.35,-.5,.05 faR:-1 thL:-.3 shL:.4 thR:.15 shR:.3;
    .45|hp:0,0,0,0,-.12 sp:.55,.1 ch:.25 uaL:-.8,-.4,.05 faL:-.3 uaR:-.5,-.5,.05 faR:-.8 thL:-.5 shL:.7 thR:-.45 shR:1.1;
    .85|hp:0,0,0,0,-.1 sp:.5 thR:.15 shR:.35 uaL:-.6,-.4,.05 faL:-.8 uaR:-.2,-.5,.05 faR:-1.3;
    1.25|hp:0,-.2,0,0,-.03 sp:.2,-.3 ch:.1,-.3 hd:0,-.2 uaL:-1.1,.1,.3 faL:-.6 uaR:-.6,-.3,.2 faR:-1.3;1.5|hp:0,-.25 sp:.15,-.4 ch:.1,-.35 uaL:-1.25,.2,.45 faL:-.4`) },
  // Essuyer une chope (tavernier)
  wipe_mug: { d: 1.2, loop: 1, k: '0|uaL:-.3,-.6,.05 faL:-1.55 uaR:-.35,-.6,.05 faR:-1.7 hd:.15;.3|uaR:-.42,-.5,.05 faR:-1.6;.6|uaR:-.35,-.4,.05 faR:-1.7;.9|uaR:-.28,-.5,.05 faR:-1.78' }
};
