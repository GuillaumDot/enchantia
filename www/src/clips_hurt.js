// www/src/clips_hurt.js — Encaisser (format : anim_lib.js) : le corps part dans le sens du coup, un appui rattrape, on se redresse.
// Un clip par côté d'où vient le coup et par zone touchée (anim_graph.js choisit) ; un coup lourd fait reculer d'un pas, un coup très
// lourd jette à terre (knock_down, puis lie_hurt tant qu'on y reste, get_up pour se relever). Le sursaut bref qui s'ajoute à tout
// cela (le buste qui claque sous l'impact) est un ressort, pas un clip : anim_touch.js.
import { BACK, KNEE1 } from './clips_move.js';
const K = (s) => s.replace(/\n\s*/g, '');
const Z = 'hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 thL:0 shL:0 thR:0 shR:0';
export const HURT = {
  // Coup lourd de face : le buste part en arrière, un pied recule, les bras s'ouvrent
  stagger_back: { d: 0.95, k: K(`.1|hp:-.12,0,0,0,-.03,-.1 sp:-.3 ch:-.3 hd:-.35 ua:-.7,0,.8 fa:-.9 thL:.25 shL:.3 thR:-.3 shR:.2;
    .32|hp:-.08,0,0,0,-.08,-.25 sp:-.12 ch:-.1 hd:.1 ua:-.3,0,.5 fa:-.7 thL:-.1 shL:.5 thR:.35 shR:.4;.6|hp:0,0,0,0,-.05,-.15 sp:.15 ch:.1 hd:.15 thL:-.2 shL:.4 thR:.1 shR:.3 ua:-.2,0,.2 fa:-.5;.95|${Z}`) },
  // Coup lourd dans le dos : plié en avant, un pas pour ne pas tomber
  stagger_fwd: { d: 0.95, k: K(`.1|hp:.15,0,0,0,-.03,.1 sp:.4 ch:.3 hd:-.3 ua:.5,0,.5 fa:-.5 thL:-.5 shL:.3 thR:.2 shR:.5;
    .32|hp:.1,0,0,0,-.1,.25 sp:.3 ch:.2 hd:.1 thL:-.7 shL:.9 thR:.3 shR:.4 ua:-.6,0,.4 fa:-.6;.6|hp:0,0,0,0,-.05,.15 sp:.15 ch:.1 thL:-.3 shL:.4 thR:.1 shR:.3 ua:-.2,0,.2 fa:-.4;.95|${Z}`) },
  // Coup lourd venu de la gauche : le corps est chassé vers la droite
  stagger_l: { d: 0.9, k: K(`.1|hp:0,0,0,-.08,-.03,0 sp:0,0,-.3 ch:0,.15,-.25 hd:0,0,.35 uaL:-.3,0,.9 faL:-.8 uaR:-.2,0,.5 faR:-.6 thR:0,0,.3 shR:.3 thL:0,0,.1 shL:.1;
    .32|hp:0,0,0,-.24,-.08,0 sp:0,0,-.12 ch:0,0,-.1 hd:0,0,.1 thR:-.2,0,.15 shR:.55 thL:0,0,.3 shL:.15 uaL:-.2,0,.4 faL:-.6;.6|hp:0,0,0,-.12,-.04 sp:0 thR:0,0,.08 shR:.3 thL:0,0,.14 shL:.1;.9|${Z}`) },
  stagger_r: { mir: 'stagger_l' },
  // Touché à la tête : elle claque en arrière, une main y monte
  hit_head: { d: 0.9, k: '.08|hd:-.5,.2,.1 nk:-.2 ch:-.15;.3|hd:.2,-.1 nk:0 ch:.1 uaR:-1.5,-.45,-.2 faR:-2.5;.58|hd:.22,-.1 ch:.12 uaR:-1.5,-.45,-.2 faR:-2.5;.9|hd:0 ch:0 uaR:0 faR:0' },
  // Touché au bras : il part en arrière, l'autre main vient le serrer
  hit_arm_l: { d: 0.85, k: K(`.08|uaL:.6,0,.5 faL:-.6 ch:0,.3 hd:.1,.2;.3|uaL:-.1,-.3,.1 faL:-1 uaR:-.5,-1.2,.05 faR:-1.6 ch:.15,.15 hd:.2,.25;
    .58|uaL:-.1,-.3,.1 faL:-1 uaR:-.5,-1.2,.05 faR:-1.6 ch:.15,.15 hd:.2,.25;.85|uaL:0 faL:0 uaR:0 faR:0 ch:0 hd:0`) },
  hit_arm_r: { mir: 'hit_arm_l' },
  // Touché à la jambe : le genou cède, on se rattrape
  hit_leg_l: { d: 0.9, k: K(`.1|hp:0,0,-.1,0,-.12,0 sp:.25 ch:.1 hd:.1 thL:-.5,0,.1 shL:1.2 ftL:.3 thR:0 shR:.25 ua:-.3,0,.5 fa:-.6;
    .35|hp:0,0,-.06,0,-.1 sp:.35 thL:-.3,0,.1 shL:.9 uaL:-.6,-.2,.05 faL:-.5;.6|hp:0,0,0,0,-.04 sp:.15 thL:-.15 shL:.4 ftL:0 shR:.1;.9|${Z} ftL:0`) },
  hit_leg_r: { mir: 'hit_leg_l' },
  // Jeté à terre sur le dos
  knock_down: { d: 1.05, hold: 1, tr: 1, next: 'lie_hurt', ev: '.7:thud', k: K(`0|${Z} ft:0;.15|hp:-.25,0,0,0,-.05,-.15 sp:-.3 ch:-.25 hd:.3 ua:-1,0,.7 fa:-.6 thL:-.5 shL:.3 thR:.2 shR:.7;
    .45|hp:-.9,0,0,0,-.5,-.45 sp:-.1 ch:.1 hd:.4 ua:-1.4,0,.9 fa:-.5 th:-1,0,.1 sh:.9;.75|hp:-1.5,0,0,0,-.78,-.3 sp:-.1 hd:.3 ua:-1.9,0,.9 fa:-.5 th:-.5,0,.12 sh:.6 ft:.4;1.05|${BACK}`) },
  // À terre, sonné : la tête roule, une jambe se replie, on cherche son souffle
  lie_hurt: { d: 3, loop: 1, k: `0|${BACK};1.5|hd:.13,-.2,-.06 ch:-.05 uaL:-2.3,0,.7 faL:-.8 thL:-.3,0,.14 shL:.5` },
  // Sonné debout : la tête ballotte, le corps tangue
  daze: { d: 2.2, loop: 1, k: '0|sp:.1,0,.06 ch:.1,0,.05 hd:.3,.15,.15 ua:-.05,0,.12 fa:-.25;1.1|sp:.08,0,-.06 ch:.1,0,-.05 hd:.25,-.15,-.15 ua:-.03,0,.14 fa:-.2' },
  // À bout : un genou à terre, une main au sol, l'autre sur la blessure
  pain_kneel: { d: 2.6, loop: 1, k: `0|${KNEE1} sp:.5 ch:.25 hd:.35 uaL:-.9,0,.1 faL:-.15 uaR:-.3,-.9,.05 faR:-1.5;1.3|sp:.56 ch:.3 hd:.4 uaL:-.92,0,.1` },
  // En feu : on se frappe pour éteindre les flammes
  burn: { d: 0.5, loop: 1, k: K(`0|hp:0,.2,0,0,-.04 sp:.15,.15 ch:.1,.25 hd:.1,.2 uaL:-1.8,0,.6 faL:-1.3 uaR:-.6,-.9,.05 faR:-1.6 thL:-.3 shL:.5 thR:.1 shR:.3;
    .25|hp:0,-.2,0,0,-.04 sp:.15,-.15 ch:.1,-.25 hd:.1,-.2 uaR:-1.8,0,.6 faR:-1.3 uaL:-.6,-.9,.05 faL:-1.6 thR:-.3 shR:.5 thL:.1 shL:.3`) },
  // Se rendre : les mains en l'air (gardé en marchant)
  surrender: { d: 3, loop: 1, k: '0|ua:-.4,1.4,1.45 fa:-1.6 hd:.08 ch:-.03;1.5|ua:-.42,1.4,1.5 fa:-1.55 hd:.1' },
  // Désarmé : la main est chassée, on la secoue
  disarm: { d: 0.78, k: K(`.08|uaR:-.6,.5,1.1 faR:-.5 haR:-.5 ch:0,-.25 hd:0,-.2;.3|uaR:-.5,-.6,.1 faR:-1.5 uaL:-.5,-.9,.05 faL:-1.5 ch:.15;.52|uaR:-.5,-.6,.1 faR:-1.4 uaL:-.5,-.9,.05 faL:-1.5 ch:.15;
    .78|uaR:0 faR:0 haR:0 uaL:0 faL:0 ch:0 hd:0`) },
  // Malade : plié en deux, une main au ventre, deux haut-le-cœur
  retch: { d: 1.8, k: K(`.4|hp:0,0,0,0,-.08,-.06 sp:.7 ch:.35 hd:.3 uaR:-.3,-.9,.05 faR:-1.5 uaL:-.6,0,.2 faL:-.4 th:-.4 sh:.5;.65|sp:.85 ch:.45 hd:.45;.9|sp:.7 ch:.35 hd:.3;1.15|sp:.85 ch:.45 hd:.45;
    1.8|hp:0 sp:0 ch:0 hd:0 uaR:0 faR:0 uaL:0 faL:0 th:0 sh:0`) },
  // Blessé : une main serrée sur le flanc, le dos rond (gardé en marchant)
  hold_wound: { d: 2.8, loop: 1, k: '0|uaR:-.3,-.95,.05 faR:-1.45 ch:.18,0,.06 hd:.14;1.4|ch:.22,0,.06 hd:.18 uaR:-.32,-.95,.05' }
};
