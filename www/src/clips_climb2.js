// www/src/clips_climb2.js — Les mouvements de la grimpe (format : anim_lib.js ; climb_fx.js les ajoute à la bibliothèque). Les mains et
// les pieds vont aux prises par climb_ik.js : ces gestes donnent surtout le bassin, le buste et le regard. Traverser vers la droite (le
// miroir « @l » pour la gauche) : main menante, pied suiveur, main suiveuse, pied menant, le regard sur la prise d'à côté. Glisser puis se
// rattraper de la main droite (« @l » : de la gauche) : l'autre bras fouette, les jambes pédalent, le corps pend autour de la main qui
// tient, puis la seconde main revient. Le jeté : genoux fléchis, envol du bassin, bras au plus haut (épaule bornée à 135°), capture,
// jambes ballantes, pieds qui retrouvent la paroi. Désescalader, le regard vers le bas ; se suspendre bras tendus avant de lâcher le bas
// d'une paroi. Prendre la paroi en courant (appel, un pied qui court sur la paroi, les mains qui frappent, l'amorti) ou en marchant.
const K = (s) => s.replace(/\n\s*/g, '');
const UP0 = 'hp:.06,.1,0,0,-.06,.05 sp:.12,-.08 ch:.06 hd:-.42 uaL:-2.36,0,.3 faL:-.35 uaR:-1.75,0,.42 faR:-1.5 thL:-.12,0,.16 shL:.3 ftL:.35 thR:-1.3,0,.42 shR:1.7 ftR:-.1'; // 1re image de climb_up
const HUG = 'hp:.02,0,0,0,0,.08 sp:.22 ch:.12 hd:-.15 ua:-1.45,-.55,.1 fa:-1.15 ha:.2 thL:-.35,0,.12 shL:.5 thR:-.15,0,.1 ftL:.3 shR:.3 ftR:.35'; // enlacé au cou de la wyrm
const HANG = 'hp:.02,0,0,0,0,.02 sp:0 ch:-.05 hd:.25 ua:-2.36,0,.18 fa:-.08 ha:0 th:.05,0,.06 sh:.12 ft:.35'; // suspendu bras tendus, le regard sur le sol
export const CLIMBS2 = {
  // Traverser vers la droite : 0,6 m par cycle de 1,4 s, jamais deux membres du même côté ensemble (climb_holds.sideLimbs)
  climb_traverse: { d: 1.4, loop: 1, in: 0.25, out: 0.3, k: K(`0|hp:.06,0,0,-.03,-.04,.05 sp:.12,0,-.1 ch:.06 hd:-.3,-.35 uaL:-2.2,0,.3 faL:-.6 uaR:-1.9,0,.75 faR:-.3 thL:-.5,0,.2 shL:.8 thR:-.5,0,.3 shR:.8;
    .35|hp:.06,0,.04,-.07,-.05,.05 sp:.12,0,-.15 hd:-.25,-.3 uaR:-2.1,0,.55 faR:-.5 thL:-.7,0,.05 shL:1.1;
    .7|hp:.06,0,0,-.08,-.04,.05 sp:.12,0,-.08 hd:-.3,-.15 uaL:-2,0,.15 faL:-.9 thL:-.5,0,.2 shL:.8;
    1.05|hp:.06,0,-.03,-.04,-.05,.05 sp:.12,0,-.05 hd:-.3,-.3 uaL:-2.2,0,.3 faL:-.6 thR:-.6,0,.45 shR:1`) },
  // Glisser et se rattraper de la main droite : décrochage, glissade, choc, pédalage, seconde main, retour sur quatre appuis
  climb_catch: { d: 1.75, in: 0.04, out: 0.35, tr: 1, next: 'climb_up', ev: '.43:grab 1.33:grab', k: K(`0|${UP0};
    .08|hp:-.05,0,.1,0,.04,.08 sp:.05 ch:-.05 hd:-.55 uaR:-2.3,0,.3 faR:-.3 uaL:-1.6,0,.7 faL:-.4 th:.05,0,.1 sh:.2 ft:.4;
    .33|hp:-.08,0,.14,0,-.02,.1 ch:-.1 hd:-.5,-.25 uaR:-2.36,0,.25 faR:-.1 uaL:-.6,0,1.1 faL:-.4 thL:-.6,0,.1 shL:1 thR:.2,0,.1 shR:.2;
    .43|hp:-.06,0,-.12,0,-.08,.1 ch:-.15 sp:.02 uaL:-.4,0,1.25;
    .7|hp:-.02,0,.06,0,-.06,.08 ch:-.08 thL:.2,0,.12 shL:.3 thR:-.7,0,.2 shR:1.1;
    1.03|hp:.02,0,-.04,0,-.05,.06 thL:-.7,0,.2 shL:1.1 thR:.1,0,.12 shR:.3 uaL:-1.5,0,.7 faL:-.8;
    1.33|hp:.05,0,0,0,-.05,.05 ch:0 hd:-.42 uaL:-2.2,0,.35 faL:-.6 thL:-.4,0,.2 shL:.8 thR:-.8,0,.3 shR:1.2;1.75|${UP0}`) },
  // Jeté vers la prise haute : charge, envol (le bassin et les bras, l'épaule reste à 135°), capture, amorti jambes ballantes, pieds
  climb_dyno: { d: 1.23, in: 0.1, out: 0.3, tr: 1, next: 'climb_up', ev: '.58:grab', k: K(`0|${UP0};
    .3|hp:.15,0,0,0,-.18,.1 sp:.25,0 ch:.1 hd:-.6 ua:-1.6,0,.4 fa:-1.3 th:-1.4,0,.3 sh:2 ft:-.3;
    .5|hp:-.05,0,0,0,.3,.02 sp:-.05 ch:-.12 hd:-.65 ua:-2.36,0,.2 fa:-.05 th:.15,0,.08 sh:.15 ft:.5;
    .58|hp:-.04,0,0,0,.25,.03 ua:-2.36,0,.25 fa:-.15;
    .93|hp:0,0,.08,0,.08,.04 sp:0 ch:-.05 hd:-.45 ua:-2.3,0,.28 fa:-.3 th:.05,0,.1 sh:.25 ft:.45;1.23|${UP0}`) },
  // Désescalader : le corps cherche du pied, le regard vers le bas (35° au plus)
  climb_down: { d: 1.15, loop: 1, in: 0.25, out: 0.3, k: K(`0|hp:.08,.1,0,0,-.04,.08 sp:.18,-.08 ch:.1 hd:.35 uaL:-2.1,0,.32 faL:-.8 uaR:-1.6,0,.42 faR:-1.4 thL:-.9,0,.3 shL:1.3 thR:-.1,0,.16 shR:.35 ftR:.45;
    .575|hp:.08,-.1,0,0,-.04,.08 sp:.18,.08 hd:.35 uaR:-2.1,0,.32 faR:-.8 uaL:-1.6,0,.42 faL:-1.4 thR:-.9,0,.3 shR:1.3 thL:-.1,0,.16 shL:.35 ftL:.45 ftR:0`) },
  // Suspendu bras tendus avant de lâcher le bas d'une paroi (climb_drop.js : 0,4 s)
  climb_drop: { d: 0.4, hold: 1, tr: 1, in: 0.12, out: 0.1, k: K(`0|${HANG};.4|${HANG} ch:-.08`) },
  // Prendre la paroi en courant : appel, saut d'accroche (un pied court sur la paroi), impact des mains (cambrure), amorti
  climb_grab_run: { d: 0.73, in: 0.07, out: 0.25, next: 'climb_up', ev: '.48:grab', k: K(`0|hp:.2,0,0,0,-.05,0 sp:.15 ch:.05 hd:-.2 uaL:.5,0,.1 faL:-1 uaR:-.6,0,.1 faR:-1 thL:-.8 shL:.6 thR:.3 shR:.8;
    .15|hp:.25,0,0,0,-.12,.05 thL:-.4 shL:.9 thR:-.2 shR:.4 ua:-.9,0,.2 fa:-.8;
    .4|hp:.05,0,0,0,.12,.1 sp:.05 ch:-.1 hd:-.45 ua:-2.1,0,.3 fa:-.4 thR:-1.4,0,.3 shR:1.5 ftR:-.2 thL:.2,0,.1 shL:.5;
    .48|hp:.04,0,0,0,.08,.08 ch:-.15 ua:-2.3,0,.3 fa:-.3;.73|${UP0}`) },
  // Prendre la paroi en marchant : le dernier pas, les mains qui montent, un pied sur la première prise
  climb_grab: { d: 0.45, in: 0.12, out: 0.25, next: 'climb_up', ev: '.3:grab', k: K(`0|hp:.08,0,0,0,-.03,.02 sp:.08 hd:-.25 ua:-.8,0,.25 fa:-.9 thR:-.5 shR:.6;
    .25|hp:.08,0,0,0,-.05,.04 sp:.1 hd:-.4 ua:-1.9,0,.35 fa:-.6 thR:-1.1,0,.35 shR:1.4;.45|${UP0}`) },
  // La courte échelle (climb_boost.js), le grimpeur : mains à la paroi, le genou monte, le pied dans l'étrier, poussé jusqu'aux prises
  boost_step: { d: 1.2, in: 0.15, out: 0.25, next: 'climb_up', k: K(`.25|hp:.04,0,0,0,0,.03 sp:.08 hd:-.35 ua:-1.9,0,.3 fa:-.6 thR:-1.3,0,.25 shR:1.6 ftR:-.2 thL:0 shL:.1;
    .5|hp:.04,0,0,0,-.04,.05 sp:.12 hd:-.4 ua:-2.1,0,.3 fa:-.5 thR:-1.5,0,.25 shR:1.8 ftR:-.15;.8|hp:.06,0,0,0,-.1,.08 sp:.16 hd:-.45 ua:-2.2,0,.3 fa:-.45 thR:-1.4,0,.25 shR:1.7;
    1.2|${UP0}`) },
  // La courte échelle, le porteur : accroupi, mains jointes en étrier devant les genoux, le poids reçu, puis il pousse bras et jambes
  boost_stirrup: { d: 1.6, in: 0.2, out: 0.3, k: K(`.35|hp:0,0,0,0,-.38,-.06 sp:.4 ch:.15 hd:-.3 th:-1.2,0,.25 sh:1.8 ft:-.55 ua:-.85,-.75,.1 fa:-.55 ha:.35;
    .5|hp:0,0,0,0,-.38,-.06 sp:.4 ch:.15 hd:-.35;.8|hp:0,0,0,0,-.44,-.07 sp:.45 ch:.18 hd:-.4 th:-1.3,0,.25 sh:1.95 ft:-.6;
    1.2|hp:0,0,0,0,-.08,0 sp:.1 ch:-.05 hd:-.55 th:-.25 sh:.35 ft:-.05 ua:-1.9,-.3,.15 fa:-.7 ha:.1;1.6|hp:0,0,0,0,0,0 sp:0 ch:0 hd:0 th:0 sh:0 ft:0 ua:0 fa:0 ha:0`) },
  // S'accrocher au cou de la wyrm (cling.js, cling_fx.js) : accroupi, l'envol bras hauts, puis enlacé, la poitrine contre l'écaille
  cling_jump: { d: 0.5, in: 0.08, out: 0.2, next: 'cling_hold', ev: '.3:grab', k: K(`0|hp:0,0,0,0,-.22,-.04 sp:.3 ch:.1 hd:-.2 th:-1,0,.2 sh:1.4 ft:-.4 ua:-.6,0,.2 fa:-.6;
    .2|hp:0,0,0,0,.08,.02 sp:-.05 ch:-.08 hd:-.45 ua:-2.2,0,.3 fa:-.3 th:.1,0,.08 sh:.2 ft:.4;.5|${HUG}`) },
  // Accroché : bras enlacés au cou, buste penché contre lui, jambes ballantes qui se balancent l'une contre l'autre
  cling_hold: { d: 1.4, loop: 1, in: 0.15, out: 0.2, k: K(`0|${HUG};.7|${HUG} thL:-.12,0,.1 shL:.25 thR:-.38,0,.12 shR:.55 hd:-.12,.12`) }
};
