// www/src/clips_combo.js — Enchaînements, coups du corps entier et jeu de jambes (format : anim_lib.js). combo.js dit lequel vient
// après lequel ; ici, chaque coup a son armé, son contact (« ev ») et son retour. Les poings : direct du bras avant (jab), direct du
// bras arrière qui vrille la hanche (cross), crochet, uppercut qui remonte des genoux. Le corps : genou en tenant la nuque, coude à
// l'horizontale, coup de pied circulaire, coup de pied bas dans la cuisse, pommeau au visage. Les armes : taille montante, double
// estoc, fente profonde, moulinet complet du génie, écrasement à deux mains, fauche lourde aux jambes, talon de la hampe.
// Jeu de jambes (fight_fx.js, entre deux coups) : pas d'appel, pas en arrière, on tourne autour, on plonge sous la garde, on feinte ;
// seuls le bassin, les jambes et le buste bougent : les bras restent en garde.
const K = (s) => s.replace(/\n\s*/g, '');
const Z = 'hp:0 sp:0 ch:0 hd:0 ua:0 fa:0 thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0';
const LO = 'hp:0 sp:0 ch:0 hd:0 thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0'; // retour du jeu de jambes (bras laissés à la garde)
export const COMBO_CLIPS = {
  jab: { d: 0.46, ev: '.2:hit', k: K(`.1|hp:0,-.15,0,0,-.06,0 sp:.1,-.1 ch:.05,-.15 uaL:-.6,-.4,.05 faL:-2 uaR:-.6,-.5,.15 faR:-2.2 thL:-.4 shL:.5 thR:.25 shR:.45;
    .2|hp:0,-.3,0,0,-.05,.08 sp:.1,-.2 ch:.08,-.3 hd:0,.15 uaL:-1.52,.15,.05 faL:-.08 thL:-.5 shL:.55;.28|uaL:-1.4,.1,.05 faL:-.4;.46|${Z}`) },
  cross: { d: 0.56, ev: '.26:hit', k: K(`.13|hp:0,-.3,0,0,-.08,-.04 sp:.08,-.2 ch:0,-.3 uaR:.2,0,.3 faR:-2.1 uaL:-.8,-.4,.05 faL:-2.1 thL:-.4 shL:.5 thR:.3 shR:.5;
    .26|hp:0,.35,0,0,-.08,.12 sp:.12,.3 ch:.1,.45 hd:0,-.35 uaR:-1.55,-.15,.05 faR:-.05 uaL:-.7,-.4,.05 faL:-2.2 thL:-.55 shL:.6 thR:.35 shR:.2 ftR:.35;.36|uaR:-1.4,-.15,.05 faR:-.4;.56|${Z}`) },
  uppercut: { d: 0.62, ev: '.3:hit', k: K(`.16|hp:0,.2,0,0,-.2,0 sp:.3,.15 ch:.15,.2 hd:.15 uaR:.15,0,.2 faR:-1.9 uaL:-.8,-.4,.05 faL:-2.1 thL:-.75 shL:1 thR:-.3 shR:.9;
    .3|hp:0,-.25,0,0,-.02,.06 sp:-.15,-.2 ch:-.1,-.3 hd:-.15 uaR:-1.7,.1,.1 faR:-2.2 thL:-.3 shL:.35 thR:.15 shR:.2 ftR:.3;.4|uaR:-1.75,.1,.1 faR:-2.1;.62|${Z}`) },
  knee_strike: { d: 0.74, ev: '.34:hit', k: K(`.16|hp:0,0,0,0,-.03,.08 sp:.15 ch:.1 ua:-1.55,0,.15 fa:-.7 thR:.2 shR:.35;
    .34|hp:-.15,0,0,0,.02,.1 sp:.35 ch:.2 hd:.2 ua:-1.15,0,.12 fa:-1.5 thR:-1.7 shR:1.9 ftR:.3 thL:.05 shL:.2;.46|thR:-1.5 shR:1.9 ua:-1.1,0,.12 fa:-1.5;.74|${Z}`) },
  elbow_strike: { d: 0.56, ev: '.25:hit', k: K(`.12|hp:0,-.25 sp:0,-.2 ch:0,-.3 uaR:-1.2,-.4,1.2 faR:-2.6 uaL:-.8,-.4,.05 faL:-2.1 thL:-.35 shL:.45;
    .25|hp:0,.35,0,0,-.05,.1 sp:.1,.3 ch:.1,.5 hd:0,-.3 uaR:-1.4,.7,1.4 faR:-2.6 thL:-.5 shL:.55 thR:.25 shR:.2 ftR:.3;.34|uaR:-1.35,.8,1.35 faR:-2.5;.56|${Z}`) },
  kick_round: { d: 0.92, ev: '.42:hit', k: K(`.2|hp:0,.35,0,0,-.04,0 sp:0,0,-.15 thR:-1.2,0,.55 shR:1.8 ftR:.2 thL:-.1 shL:.25 ua:-.7,-.3,.2 fa:-1.8;
    .42|hp:0,.95,0,0,-.02,.05 sp:-.05,0,-.45 ch:0,0,-.15 hd:0,-.5,.3 thR:-1.35,0,1.25 shR:.15 ftR:.4 thL:-.05 shL:.15 ftL:.3 uaL:-.9,-.3,.1 faL:-1.9 uaR:.2,0,.5 faR:-1.2;
    .55|hp:0,.9 thR:-1.2,0,1.1 shR:.9;.92|${Z}`) },
  kick_low: { d: 0.72, ev: '.32:hit', k: K(`.15|hp:0,.15,0,0,-.04,0 thR:-.4,0,.35 shR:.9 thL:-.2 shL:.3 ua:-.8,-.4,.1 fa:-1.9;
    .32|hp:0,.7,0,0,-.06,.06 sp:0,.15,-.2 ch:0,.15 thR:-.75,0,.6 shR:.15 ftR:.3 thL:-.15 shL:.35 ftL:.2;.42|hp:0,.6 thR:-.6,0,.5 shR:.6;.72|${Z}`) },
  pommel_strike: { d: 0.58, ev: '.26:hit', k: K(`.13|sp:0,-.15 ch:0,-.2 uaR:-1.9,0,.35 faR:-2 uaL:-.8,-.3,.05 faL:-1.6 thL:-.3 shL:.4;
    .26|hp:0,.25,0,0,-.05,.12 sp:.2,.2 ch:.12,.3 hd:0,-.2 uaR:-1.45,-.2,.1 faR:-.9 thL:-.5 shL:.6 thR:.25 shR:.2;.36|uaR:-1.4,-.2,.1 faR:-1;.58|${Z}`) },
  // Lames : taille montante, double estoc, fente, moulinet (le génie tourne sur lui-même : la lame passe devant au contact)
  slash_rise: { d: 0.78, ev: '.34:hit', k: K(`.2|hp:0,-.3,0,0,-.14,0 sp:.3,-.2 ch:.1,-.3 hd:.1,.2 uaR:-.4,-1.1,.15 faR:-.6 uaL:-.5,0,.3 faL:-1 thL:-.6 shL:.8 thR:.3 shR:.6;
    .34|hp:0,.35,0,0,-.03,.08 sp:-.1,.3 ch:-.1,.35 hd:-.1,-.2 uaR:-2.45,.6,.6 faR:-.15 uaL:-.3,0,.45 faL:-.8 thL:-.35 shL:.4 thR:.2 shR:.3;.5|uaR:-2.6,.7,.7 faR:-.1;.78|${Z}`) },
  stab_twin: { d: 0.72, ev: '.22:hit', k: K(`.11|sp:0,-.15 ch:0,-.25 uaR:.2,-.2,.2 faR:-1.9 uaL:-.9,-.3,.05 faL:-1.4 thL:-.3 shL:.35;
    .22|hp:0,.12,0,0,-.05,.1 sp:.08,.15 ch:.12,.3 uaR:-1.2,-.25,.05 faR:-.3 thL:-.45 shL:.5;.31|uaR:.05,-.2,.2 faR:-1.8 hp:0,0,0,0,-.04,.05;
    .43|hp:0,.15,0,0,-.06,.14 uaR:-1.3,-.2,.05 faR:-.2 ch:.12,.35;.72|${Z}`) },
  lunge_thrust: { d: 0.95, ev: '.45:hit', k: K(`.24|hp:0,-.3,0,0,-.06,-.1 sp:0,-.25 ch:0,-.3 hd:0,.4 uaR:.5,-.3,.2 faR:-1.7 uaL:-1.1,-.3,.05 faL:-.5 thL:-.3 shL:.45 thR:.2 shR:.35;
    .45|hp:0,.3,0,0,-.3,.5 sp:.3,.25 ch:.1,.3 hd:-.15,-.3 uaR:-1.55,-.1,.05 faR:-.05 uaL:.5,0,.4 faL:-.3 thL:-1.35 shL:1.35 ftL:.1 thR:.85 shR:.1 ftR:.5;
    .6|hp:0,.3,0,0,-.3,.48 uaR:-1.55,-.1,.05 faR:-.08 thL:-1.35 shL:1.35 thR:.85 shR:.1;.95|${Z}`) },
  spin_slash: { d: 1, ev: '.55:hit', k: K(`.12|hp:0,.5,0,0,-.1,0 sp:.1,.2 ch:.05,.3 uaR:-1.2,-1.2,.1 faR:-1.2 uaL:-.6,0,.4 faL:-1 thL:-.4 shL:.6 thR:.3 shR:.5;
    .3|hp:0,-1.8,0,0,-.14,0 sp:.15 ch:.05 hd:0,.4 uaR:-1.3,-.9,.3 faR:-.8;.45|hp:0,-3.9,0,0,-.14,.05 hd:0,.5;
    .55|hp:0,-5.6,0,0,-.16,.1 sp:.2,-.2 ch:.1,-.3 hd:0,.4 uaR:-1.4,.6,.95 faR:-.1 uaL:-.3,0,.6 faL:-.6 thL:-.5 shL:.65 thR:.35 shR:.5;
    .7|hp:0,-6.05,0,0,-.1,.05 uaR:-1.1,.75,1.1 faR:-.1;1|hp:0,-6.283,0,0,0,0 sp:0 ch:0 hd:0 ua:0 fa:0 thL:0 shL:0 ftL:0 thR:0 shR:0 ftR:0`) },
  // Armes lourdes et hampes : écraser à deux mains, faucher bas, frapper du talon
  overhead: { d: 1.05, ev: '.5:hit', k: K(`.34|hp:0,0,0,0,.03,-.05 sp:-.25 ch:-.2 hd:-.1 ua:-2.9,0,.15 fa:-1.4 thL:-.25 shL:.3 thR:.15 shR:.3;
    .5|hp:0,.05,0,0,-.2,.15 sp:.55 ch:.3 hd:-.15 ua:-.9,0,.1 fa:-.2 thL:-.9 shL:1 thR:.35 shR:.4;.65|ua:-.6,0,.1 fa:-.15 sp:.6;1.05|${Z}`) },
  sweep_heavy: { d: 1, ev: '.48:hit', k: K(`.3|hp:0,.7,0,0,-.25,0 sp:.3,.4 ch:.1,.4 hd:.1,-.4 uaR:-1,-1.3,.2 faR:-.6 uaL:-1,-1,.1 faL:-.8 thL:-.8 shL:1.1 thR:.35 shR:.9;
    .48|hp:0,-.6,0,0,-.3,.05 sp:.5,-.45 ch:.2,-.45 hd:.35,.4 uaR:-.4,.8,.9 faR:-.1 uaL:-.5,.9,.6 faL:-.3 thL:-1.1 shL:1.4 thR:.45 shR:1;.62|hp:0,-.8,0,0,-.28,.05;1|${Z}`) },
  staff_butt: { d: 0.62, ev: '.28:hit', k: K(`.14|hp:0,-.3 sp:0,-.2 uaR:-.5,-.3,.2 faR:-1.3 uaL:-1.1,-.3,.05 faL:-.5 thL:-.3 shL:.4;
    .28|hp:0,.35,0,0,-.06,.14 sp:.15,.25 ch:.1,.35 uaR:-1.3,.2,.1 faR:-.3 uaL:-.4,0,.3 faL:-1.4 thL:-.55 shL:.6 thR:.3 shR:.2;.38|uaR:-1.25,.2,.1 faR:-.4;.62|${Z}`) },
  // Jeu de jambes : le bassin porte le déplacement (px : vers la gauche, pz : vers l'avant), il revient sur sa case
  step_in: { d: 0.7, k: K(`.22|hp:0,-.3,0,0,-.12,.3 sp:.15,.1 thL:-.7 shL:.7 thR:.35 shR:.6 ftR:.2;.45|hp:0,-.3,0,0,-.1,.32 thL:-.6 shL:.6 thR:.4 shR:.5;.7|${LO}`) },
  step_back: { d: 0.7, k: K(`.22|hp:0,-.3,0,0,-.13,-.3 sp:.18,.1 thL:-.2 shL:.6 thR:.55 shR:.7 ftL:.25;.45|hp:0,-.3,0,0,-.1,-.28 thL:-.25 shL:.55;.7|${LO}`) },
  circle_l: { d: 0.8, k: K(`.25|hp:0,-.1,0,.32,-.1,.05 sp:.12,.2,.05 thL:-.3,0,.25 shL:.5 thR:.2,0,-.05 shR:.55;.5|hp:0,-.15,0,.34,-.11,.05 thL:-.35,0,.1 shL:.55 thR:.25,0,.15 shR:.5;.8|${LO}`) },
  circle_r: { mir: 'circle_l' },
  bob_weave: { d: 0.9, k: K(`.22|hp:0,-.2,0,.12,-.3,0 sp:.4,0,.25 ch:.2,0,.15 hd:.2 thL:-.9 shL:1.2 thR:-.6 shR:1.2;.5|hp:0,-.2,0,-.12,-.3,0 sp:.4,0,-.25 ch:.2,0,-.15 thL:-.6 shL:1.2 thR:-.9 shR:1.2;.9|${LO}`) },
  feint: { d: 0.62, k: K(`.16|hp:0,.15,0,0,-.12,.12 sp:.2,.2 ch:.1,.3 hd:0,-.2 thL:-.6 shL:.7 thR:.3 shR:.5;.34|hp:0,-.2,0,0,-.1,-.05 sp:.12,-.1 ch:.05,-.15 thL:-.4 shL:.55;.62|${LO}`) }
};
