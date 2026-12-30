// www/src/clips_vault.js — Franchir (format : anim_lib.js) : le corps au-dessus de l'obstacle, du dernier appui au premier. Le temps 0 est le pied
// qui quitte le sol, la dernière clé celui qui se repose ; vault_fx.js étire chaque clip à la durée du vol et porte le bassin, vault_ik.js pose les
// mains et garde les pieds au-dessus. Écrits à droite : pied gauche qui pousse, jambe droite devant, main gauche posée ; « @l » : le miroir.
const K = (s) => s.replace(/\n\s*/g, '');
const RUNR = 'hp:.1,-.14,0,0,-.06 sp:.14,.16 ch:.05,-.14 hd:-.12 uaR:.75,0,.12 faR:-1.45 haR:0 uaL:-.6,0,.1 faL:-1.7 haL:0 thR:-.6 shR:.35 ftR:.05 thL:.1 shL:1.6 ftL:-.3'; // il repart en courant, pied droit posé
const PUSH = 'hp:.14,.1,0,0,0 sp:.2 ch:.08 hd:-.2 thL:.45 shL:.3 ftL:.4 thR:-.9 shR:1.3 ftR:0';
export const VAULTC = {
  // Le pied passe ou se pose sur ce qui arrive au genou
  vt_step: { d: 0.6, in: 0.12, out: 0.2, ev: '.02:body', k: K(`0|${PUSH} uaL:-.7,0,.15 faL:-1.3 uaR:.5,0,.2 faR:-1.2;
    .3|hp:.12,0,0,0,0 sp:.18 hd:-.15 thR:-1.1 shR:1 ftR:-.1 thL:-.2,0,.1 shL:1.5 ftL:.2 uaL:-.2,0,.3 faL:-1 uaR:-.2,0,.35 faR:-1;.6|${RUNR}`) },
  // La haie : jambe droite tendue devant, la gauche passe pliée sur le côté, le buste se couche dessus
  vt_hurdle: { d: 0.6, in: 0.12, out: 0.2, ev: '.02:body', k: K(`0|${PUSH} uaL:-.9,0,.15 faL:-.9 uaR:.4,0,.25 faR:-1.2;
    .18|hp:.3,.1,0,0,0 sp:.35 ch:.15 hd:-.4 thR:-1.7 shR:.5 ftR:-.3 thL:.35,0,.35 shL:1.5 ftL:.3 uaL:-1.5,0,.1 faL:-.35 uaR:.5,0,.3 faR:-1.1;
    .34|hp:.4,-.05,0,0,0 sp:.42 ch:.18 hd:-.55 thR:-1.6 shR:.2 ftR:-.25 thL:-.5,0,1.1 shL:2 ftL:-.3 uaL:-.8,0,.5 faL:-.6 uaR:.1,0,.6 faR:-1;
    .48|hp:.2,-.1,0,0,0 sp:.25 ch:.1 hd:-.3 thR:-.9 shR:.15 ftR:0 thL:-1.2,0,.5 shL:1.7 ftL:-.1 uaL:.1,0,.35 faL:-1.2 uaR:-.4,0,.3 faR:-1.3;.6|${RUNR}`) },
  // Le saut de barrière : la main gauche se pose, les jambes passent à droite, l'une après l'autre, sans casser la course
  vt_speed: { d: 0.6, in: 0.12, out: 0.2, ev: '.02:body .15:grab', k: K(`0|${PUSH} uaL:-.95,0,.25 faL:-.4 haL:-.6 uaR:.4,0,.3 faR:-1.1;
    .08|hp:.24,0,-.14,0,0 sp:.22,0,-.04 ch:.1 hd:-.3,0,.1 thR:-1.55,0,.4 shR:1.5 ftR:.1 thL:.4,0,.05 shL:.6 ftL:.5 uaL:-1,0,.25 faL:-.3 haL:-.9 uaR:.2,0,.35 faR:-1;
    .16|hp:.32,-.12,-.38,0,0 sp:.2,0,-.08 ch:.1 hd:-.35,0,.26 thR:-1.85,0,.6 shR:1.1 ftR:.1 thL:-.1,0,.05 shL:1.5 ftL:.4 uaL:-.95,0,.3 faL:-.12 haL:-1.1 uaR:.05,0,.4 faR:-.95;
    .3|hp:.3,-.22,-.62,0,0 sp:.18,0,-.05 ch:.1 hd:-.3,0,.45 thR:-1.5,0,.45 shR:.3 ftR:.2 thL:-1.45,0,-.12 shL:1.5 ftL:.3 uaL:-.6,0,.42 faL:-.06 haL:-1.2 uaR:-.25,0,.42 faR:-.85;
    .45|hp:.22,-.08,-.3,0,0 sp:.2 ch:.08 hd:-.3,0,.2 thR:-1.15,0,.2 shR:.25 ftR:0 thL:-1.25,0,.05 shL:1.3 ftL:.1 uaL:.1,0,.4 faL:-.3 haL:-.4 uaR:-.1,0,.4 faR:-1.05;.6|${RUNR}`) },
  // Des deux mains, les genoux entre les bras : ce qui est large
  vt_kong: { d: 0.66, in: 0.12, out: 0.2, ev: '.02:body .13:grab', k: K(`0|hp:.35 sp:.3 ch:.1 hd:-.45 ua:-1.5,0,.12 fa:-.45 ha:-.5 thL:.5 shL:.25 ftL:.5 thR:-.4 shR:.9 ftR:.1;
    .13|hp:.8 sp:.22 ch:.1 hd:-.75 ua:-1.75,0,.1 fa:-.12 ha:-1 thL:.35 shL:.7 ftL:.5 thR:0 shR:1.1 ftR:.4;
    .3|hp:.66 sp:.3 ch:.15 hd:-.65 ua:-1.15,0,.16 fa:-.05 ha:-1.2 th:-1.75,0,.16 sh:2.25 ft:.2;
    .45|hp:.2 sp:.2 ch:.1 hd:-.35 ua:-.15,0,.35 fa:-.35 ha:-.3 th:-1.8,0,.12 sh:1.5 ft:-.1;
    .56|hp:.12 sp:.18 hd:-.2 thR:-1 shR:.4 ftR:0 thL:-.9 shL:1.4 ftL:-.1 uaL:-.3,0,.25 faL:-1.2 uaR:.3,0,.25 faR:-1.1;.66|${RUNR}`) },
  // Sur la hanche, les pieds devant : une table, un plateau de charrette, une caisse
  vt_slide: { d: 0.8, in: 0.12, out: 0.22, ev: '.02:body .2:grab .26:rub', k: K(`0|${PUSH} uaR:.1,0,.35 faR:-.6 uaL:-.6,0,.3 faL:-1;
    .22|hp:-.12,.3,.12,0,0 sp:.2,-.15 ch:.12 hd:-.2 thR:-1.55,0,.1 shR:.35 ftR:.1 thL:-1.2,0,.15 shL:1.1 ftL:.1 uaR:.45,0,.5 faR:-.25 haR:.6 uaL:-.9,0,.45 faL:-.7;
    .45|hp:-.3,.38,.14,0,0 sp:.32,-.2 ch:.15 hd:-.2 thR:-1.42,0,.08 shR:.18 ftR:.25 thL:-1.35,0,.12 shL:.65 ftL:.2 uaR:.55,0,.55 faR:-.2 haR:.7 uaL:-.7,0,.6 faL:-.8;
    .64|hp:.05,.15,0,0,0 sp:.28 ch:.1 hd:-.25 thR:-1.05 shR:.5 ftR:0 thL:-1.1 shL:1.2 ftL:0 uaR:.2,0,.4 faR:-.6 haR:0 uaL:-.5,0,.4 faL:-1;.8|${RUNR}`) },
  // Au pas : une main, le pied droit posé dessus, la jambe gauche passe entre les deux
  vt_safety: { d: 1.15, in: 0.18, out: 0.28, ev: '.12:grab .36:rub', k: K(`0|hp:.1 sp:.22 ch:.05 hd:-.1 uaL:-.9,0,.25 faL:-.45 haL:-.7 uaR:0,0,.2 faR:-.4 thR:-.9,0,.25 shR:1.4 thL:.1 shL:.1;
    .32|hp:.34,0,-.18,0,0 sp:.36,0,.12 ch:.14 hd:-.35,0,.1 uaL:-.8,0,.3 faL:-.15 haL:-1.1 uaR:-.2,0,.6 faR:-.6 thR:-1.75,0,.4 shR:2 ftR:-.2 thL:.05 shL:1.1 ftL:.5;
    .46|hp:.36,-.06,-.2,0,0 sp:.38,0,.12 ch:.14 hd:-.35,0,.1 uaL:-.62,0,.34 faL:-.1 haL:-1.15 uaR:-.25,0,.6 faR:-.6 thR:-1.6,0,.42 shR:1.95 ftR:-.25 thL:-1.15,0,.25 shL:2.2 ftL:.3;
    .6|hp:.34,-.12,-.22,0,0 sp:.36,0,.12 ch:.14 hd:-.35,0,.1 uaL:-.45,0,.38 faL:-.08 haL:-1.2 uaR:-.3,0,.8 faR:-.5 thR:-1.2,0,.42 shR:1.55 ftR:-.3 thL:-1.75,0,.1 shL:2.1 ftL:.1;
    .85|hp:.16,0,0,0,0 sp:.2 ch:.05 hd:-.15 uaL:.1,0,.3 faL:-.3 haL:-.4 uaR:-.1,0,.4 faR:-.4 thL:-1.15 shL:.75 ftL:0 thR:-.7,0,.35 shR:1.8 ftR:.1;
    1.15|hp:.08,0,0,0,-.03 sp:.1 ch:.02 hd:-.05 ua:0,0,.12 fa:-.35 ha:0 thL:-.35 shL:.2 ftL:.1 thR:.15 shR:.8 ftR:.2`) },
  // Plus haut que la taille : un pied sur la face, les mains au faîte, on se hisse, le pied gauche se pose dessus, accroupi, puis on se laisse tomber
  vt_over: { d: 1.7, in: 0.14, out: 0.3, ev: '.08:body .16:grab .95:rub', k: K(`0|hp:.02 sp:.05 ch:-.05 hd:-.45 ua:-2.2,0,.2 fa:-.5 ha:-.2 thR:-1.3 shR:1.2 ftR:-.4 thL:.25 shL:.15 ftL:.5;
    .25|hp:.05 sp:.08 ch:0 hd:-.5 ua:-2.5,0,.22 fa:-.3 ha:-.4 thR:-1.35 shR:1.4 ftR:-.5 thL:.1 shL:.4 ftL:.5;
    .58|hp:.2 sp:.2 ch:.1 hd:-.45 ua:-1.8,0,.3 fa:-1.5 ha:-.6 thR:-.6,0,.12 shR:1 ftR:.2 thL:-.9,0,.25 shL:1.7 ftL:.1;
    .88|hp:.55,0,-.06,0,0 sp:.36 ch:.15 hd:-.6 ua:-.75,0,.28 fa:-.35 ha:-1.1 thL:-1.85,0,.35 shL:2.35 ftL:-.1 thR:-.15,0,.08 shR:.55 ftR:.5;
    1.12|hp:.38,0,.05,0,0 sp:.42 ch:.16 hd:-.5 uaL:-.7,0,.35 faL:-.35 haL:-.8 uaR:-.55,0,.5 faR:-.6 haR:-.2 thL:-1.95,0,.25 shL:2.2 ftL:-.45 thR:-1.05,0,.15 shR:1.95 ftR:.2;
    1.36|hp:.12 sp:.24 ch:.08 hd:-.3 uaL:-.1,0,.75 faL:-.6 uaR:-.45,0,.65 faR:-.6 ha:-.15 thL:-.5,0,.12 shL:1.45 ftL:.3 thR:-1.1,0,.1 shR:.75 ftR:.15;
    1.54|hp:.1 sp:.2 ch:.05 hd:-.25 ua:-.35,0,.62 fa:-.55 thL:-.35,0,.12 shL:.75 ftL:.35 thR:-.6,0,.1 shR:.5 ftR:.2;
    1.7|hp:.18,0,0,0,-.12 sp:.35 ch:.12 hd:-.2 ua:-.5,0,.4 fa:-.5 ha:0 th:-.75,0,.14 sh:1.15 ft:-.42`) },
  // À cheval dessus : l'ancien, le blessé, le chargé, l'enfant devant plus haut que lui
  vt_strad: { d: 2.3, in: 0.22, out: 0.34, ev: '.1:grab .5:v_grunt 1:rub 1.85:rub', k: K(`0|hp:.25 sp:.3 ch:.1 hd:-.15 ua:-.95,0,.2 fa:-.45 ha:-.9 thL:0 shL:.1 thR:-.2 shR:.4;
    .46|hp:.45,0,-.08,0,0 sp:.35 ch:.12 hd:-.35 ua:-.6,0,.24 fa:-.12 ha:-1.2 thR:-1.35,0,1.05 shR:1.9 ftR:0 thL:.25 shL:.1 ftL:.5;
    .7|hp:.42,.06,-.1,0,0 sp:.38 ch:.14 hd:-.3 ua:-.55,0,.25 fa:-.18 ha:-1.15 thR:-1.85,0,.75 shR:1.7 ftR:0 thL:.25 shL:.35 ftL:.5;
    .92|hp:.24,.1,0,0,0 sp:.4 ch:.15 hd:-.25,-.1 ua:-.5,0,.26 fa:-.25 ha:-1.1 thR:-1.25,0,.3 shR:1.05 ftR:.15 thL:.1,0,.2 shL:.75 ftL:.45;
    1.4|hp:.3,.08,0,0,0 sp:.42 ch:.18 hd:-.2,.05 ua:-.52,0,.26 fa:-.3 ha:-1.1 thR:-1.05,0,.25 shR:.75 ftR:.1 thL:-.05,0,.4 shL:1.25 ftL:.4;
    1.85|hp:.28,-.1,.1,0,0 sp:.34 ch:.1 hd:-.2 uaL:-.5,0,.4 faL:-.2 haL:-1 uaR:-.2,0,.4 faR:-.5 haR:-.3 thL:-1.1,0,.7 shL:1.75 ftL:0 thR:-.2,0,.1 shR:.25 ftR:.2;
    2.3|hp:.12,0,0,0,-.06 sp:.2 ch:.05 hd:-.05 ua:-.1,0,.2 fa:-.4 ha:0 thL:-.35 shL:.55 ftL:-.2 thR:-.15 shR:.4 ftR:-.2`) }
};
