// www/src/clips_fight.js — Coups et parades (format : anim_lib.js). Un coup a trois temps : l'armé (le corps se vrille à l'opposé), la
// frappe (hanches puis épaules puis bras, le poids passe sur la jambe avant), le retour en garde. « ev » = l'instant où le coup porte.
// anim_graph.js enchaîne ces coups selon l'arme tenue pour qu'on ne voie jamais deux fois de suite le même.
const K = (s) => s.replace(/\n\s*/g, '');
const Z = 'hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0';
export const FIGHT = {
  // En garde : de trois quarts, jambe gauche devant, genoux souples, mains hautes, léger rebond
  fight_idle: { d: 1.1, loop: 1, k: K(`0|hp:0,-.35,0,0,-.08,0 sp:.12,.15 ch:.08,.15 hd:0,.12 thL:-.45,0,.05 shL:.5 ftL:-.05 thR:.3,0,.12 shR:.45 ftR:.1 uaL:-.9,-.3,.05 faL:-1.5 uaR:-.6,-.1,.2 faR:-1.55;
    .55|hp:0,-.35,0,0,-.115,0 sp:.14,.15 thL:-.5,0,.05 shL:.58 thR:.32,0,.12 shR:.52 uaL:-.93,-.3,.05 faL:-1.47 uaR:-.63,-.1,.2 faR:-1.52`) },
  // Revers : la lame part de la hanche opposée et fauche à l'horizontale
  slash_back: { d: 0.78, ev: '.36:hit', k: K(`.2|hp:0,.25 sp:.05,.3 ch:.05,.35 hd:0,-.3 uaR:-1.3,-1.2,.05 faR:-1.3 uaL:-.5,0,.25 faL:-1 thL:-.3 shL:.35 thR:.2 shR:.3;
    .38|hp:0,-.3,0,0,-.05,.06 sp:.1,-.35 ch:.05,-.4 hd:0,.3 uaR:-1.35,.5,.75 faR:-.15 uaL:-.3,0,.4 faL:-.8 thL:-.2 shL:.3 thR:-.25 shR:.4;.52|uaR:-1.1,.7,1 faR:-.1;.78|${Z}`) },
  // Coup de taille de haut en bas
  chop_down: { d: 0.88, ev: '.4:hit', k: K(`.25|hp:0,0,0,0,.02,-.03 sp:-.1 ch:-.15,-.15 hd:-.05 uaR:-2.75,0,.3 faR:-1.3 uaL:-.9,0,.2 faL:-.9 thL:-.3 shL:.3 thR:.2 shR:.3;
    .42|hp:0,.1,0,0,-.1,.08 sp:.4,.1 ch:.25,.1 hd:-.2 uaR:-1,-.2,.05 faR:-.2 uaL:-.2,0,.3 faL:-.7 thL:-.6 shL:.75 thR:.3 shR:.35;.55|uaR:-.75,-.2,.05 faR:-.15 sp:.45,.1;.88|${Z}`) },
  // Estoc : le bras se replie, puis tout le corps se fend derrière la pointe
  thrust: { d: 0.82, ev: '.36:hit', k: K(`.22|hp:0,-.3,0,0,-.05,-.08 sp:0,-.25 ch:0,-.3 hd:0,.4 uaR:.5,-.3,.2 faR:-1.7 uaL:-1.1,-.3,.05 faL:-.5 thL:-.25 shL:.4 thR:.15 shR:.3;
    .38|hp:0,.25,0,0,-.14,.22 sp:.2,.25 ch:.1,.3 hd:-.1,-.3 uaR:-1.5,-.15,.05 faR:-.05 uaL:.3,0,.3 faL:-.6 thL:-.95 shL:.9 ftL:.05 thR:.55 shR:.15 ftR:.4;
    .5|hp:0,.25,0,0,-.14,.2 uaR:-1.5,-.15,.05 faR:-.08 thL:-.95 shL:.9 thR:.55 shR:.15;.82|${Z}`) },
  // Coup de dague, court et sec
  stab: { d: 0.6, ev: '.28:hit', k: K(`.16|sp:0,-.15 ch:0,-.25 uaR:.2,-.2,.2 faR:-1.9 uaL:-.9,-.3,.05 faL:-1.4;
    .3|hp:0,.1,0,0,-.05,.08 sp:.08,.15 ch:.12,.3 uaR:-1.2,-.25,.05 faR:-.3 thL:-.4 shL:.45 thR:.2 shR:.2;.4|uaR:-1.15,-.25,.05 faR:-.4;.6|${Z}`) },
  punch_r: { d: 0.55, ev: '.25:hit', k: K(`.14|sp:0,-.15 ch:0,-.3 uaR:.25,0,.3 faR:-2.1 uaL:-.9,-.3,.05 faL:-1.9;
    .27|hp:0,.2,0,0,-.03,.05 sp:.05,.2 ch:.08,.4 hd:0,-.3 uaR:-1.5,-.2,.05 faR:-.1 thL:-.3 shL:.35 thR:.2 shR:.2;.36|uaR:-1.4,-.2,.05 faR:-.3;.55|${Z}`) },
  punch_l: { mir: 'punch_r' },
  // Coup de pied de face : le genou monte, la jambe se détend, revient
  kick: { d: 0.82, ev: '.33:hit', k: K(`.2|hp:-.05,0,0,0,0,-.03 sp:-.05 ch:.1 thR:-1.3 shR:1.7 ftR:-.2 thL:.05 shL:.15 ua:-.5,0,.3 fa:-1.5;.34|hp:-.15,0,0,0,0,.03 sp:-.1 thR:-1.45 shR:.15 ftR:.3;
    .46|hp:-.05 thR:-1.2 shR:1.3 ftR:0;.82|${Z}`) },
  // Coup de bouclier : l'épaule gauche derrière l'avant-bras, un pas
  shield_bash: { d: 0.72, ev: '.34:hit', k: K(`.2|hp:0,.3 sp:0,.2 hd:0,-.3 uaL:-.6,-.9,.05 faL:-1.6 uaR:.2,0,.2 faR:-1 thR:-.2 shR:.3;
    .36|hp:0,-.25,0,0,-.08,.18 sp:.15,-.2 ch:.1,-.25 hd:0,.3 uaL:-1.25,-.9,.05 faL:-1.5 uaR:.3,0,.3 faR:-.8 thL:-.8 shL:.8 thR:.45 shR:.2 ftR:.3;
    .46|hp:0,-.25,0,0,-.08,.16 uaL:-1.25,-.9,.05 faL:-1.5 thL:-.8 shL:.8 thR:.45 shR:.2;.72|${Z}`) },
  // Parer du bras ou du bouclier : l'avant-bras gauche monte devant le visage, la tête rentre
  block: { d: 0.72, k: '.12|uaL:-1.35,-.95,.05 faL:-1.7 uaR:-.3,0,.2 faR:-1.2 ch:.12,.12 hd:.15 sp:.08;.45|uaL:-1.35,-.95,.05 faL:-1.7 uaR:-.3,0,.2 faR:-1.2 ch:.12,.12 hd:.15 sp:.08;.72|uaL:0 faL:0 uaR:0 faR:0 ch:0 hd:0 sp:0' },
  // Esquives : le buste s'efface, un appui encaisse, on revient
  dodge_back: { d: 0.7, k: K(`.18|hp:-.15,0,0,0,-.08,-.3 sp:-.25 ch:-.15 hd:.2 ua:-.6,0,.5 fa:-.9 thL:-.5 shL:.3 thR:.1 shR:.6;.4|hp:-.05,0,0,0,-.1,-.22 thL:-.2 shL:.5 thR:-.1 shR:.5 sp:-.1;.7|${Z}`) },
  dodge_l: { d: 0.66, k: K(`.18|hp:0,0,0,.28,-.12,0 sp:0,0,.3 ch:0,0,.15 hd:0,0,-.25 thL:-.35,0,.1 shL:.7 thR:0,0,.36 shR:.1 uaL:-.4,0,.5 faL:-1.2 uaR:-.5,0,.3 faR:-1.2;
    .4|hp:0,0,0,.2,-.08 sp:0,0,.12 thL:-.25,0,.08 shL:.5 thR:0,0,.26 shR:.08;.66|${Z}`) },
  dodge_r: { mir: 'dodge_l' },
  // Provoquer : « approche »
  taunt: { d: 1.6, k: '.3|ua:-.4,.9,.5 fa:-.8 ch:-.15 hd:-.15;.55|fa:-1.5;.8|fa:-.8;1.05|fa:-1.5;1.6|ua:0 fa:0 ch:0 hd:0' },
  // Cri de guerre : poings serrés, la poitrine s'ouvre, la tête part en arrière
  war_cry: { d: 1.5, ev: '.35:cry', k: K(`.35|hp:0,0,0,0,-.1 sp:-.15 ch:-.2 hd:-.35 ua:-.5,.3,.9 fa:-1.6 th:-.35,0,.15 sh:.5;1|hp:0,0,0,0,-.1 sp:-.15 ch:-.25 hd:-.4 ua:-.6,.3,1 fa:-1.5 th:-.35,0,.15 sh:.5;
    1.5|hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 th:0 sh:0`) },
  // Achever un adversaire à terre : la lame tenue à deux mains, pointe en bas
  finish_down: { d: 1.25, ev: '.56:hit', k: K(`.38|sp:-.1 ch:-.1 hd:.2 ua:-2.4,-.4,.1 fa:-1.8 th:-.2 sh:.3;.58|hp:0,0,0,0,-.3,.05 sp:.6 ch:.3 hd:.1 ua:-.8,-.5,.05 fa:-.6 thL:-1.1 shL:1.3 thR:-.2 shR:1.2 ftR:.4;
    .85|hp:0,0,0,0,-.3,.05 sp:.62 ch:.3 ua:-.8,-.5,.05 fa:-.6 thL:-1.1 shL:1.3 thR:-.2 shR:1.2;1.25|${Z}`) }
};
