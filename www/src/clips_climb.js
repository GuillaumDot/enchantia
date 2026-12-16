// www/src/clips_climb.js — Grimper et voler (format : anim_lib.js). Le corps est face à la paroi : une main monte chercher la prise
// pendant que la jambe opposée pousse, puis l'autre côté ; suspendu, on ne tient que par les bras ; perché, on s'accroupit sur
// l'appui, une main posée ; en vol, le buste se couche dans l'air, bras ouverts, jambes traînantes. climb_fx.js ajoute ces clips à
// la bibliothèque (anim_lib.LIB) : aucun fichier d'animation à livrer.
const K = (s) => s.replace(/\n\s*/g, '');
const STAND = 'hp:0 sp:0 ch:0 nk:0 hd:0 ua:0 fa:0 ha:0 th:0 sh:0 ft:0';
export const CLIMBS = {
  // Montée (et descente) : quatre appuis qui alternent, bassin près de la paroi
  climb_up: { d: 1.15, loop: 1, in: 0.22, out: 0.3, k: K(`0|hp:.06,.1,0,0,-.06,.05 sp:.12,-.08 ch:.06 hd:-.42 uaL:-2.85,0,.3 faL:-.35 uaR:-1.75,0,.42 faR:-1.5 thL:-.12,0,.16 shL:.3 ftL:.35 thR:-1.3,0,.42 shR:1.7 ftR:-.1;
    .29|hp:.06,0,0,0,0,.05 sp:.12,0 uaL:-2.5,0,.34 faL:-.85 uaR:-2.3,0,.36 faR:-1 thL:-.45,0,.24 shL:.8 thR:-.8,0,.3 shR:1.1;
    .575|hp:.06,-.1,0,0,-.06,.05 sp:.12,.08 ch:.06 hd:-.42 uaR:-2.85,0,.3 faR:-.35 uaL:-1.75,0,.42 faL:-1.5 thR:-.12,0,.16 shR:.3 ftR:.35 thL:-1.3,0,.42 shL:1.7 ftL:-.1;
    .865|hp:.06,0,0,0,0,.05 sp:.12,0 uaR:-2.5,0,.34 faR:-.85 uaL:-2.3,0,.36 faL:-1 thR:-.45,0,.24 shR:.8 thL:-.8,0,.3 shL:1.1`) },
  // Suspendu au faîte d'une palissade : les bras tiennent, les jambes cherchent
  climb_hang: { d: 2.2, loop: 1, in: 0.25, out: 0.3, k: K(`0|hp:.04,0,0,0,-.04,.04 sp:.08 ch:.05 hd:-.5 ua:-2.95,0,.26 fa:-.25 thL:-.5,0,.2 shL:.9 thR:-.15,0,.14 shR:.35 ft:.4;
    1.1|hp:.04,0,0,0,-.08,.04 sp:.1 hd:-.45 ua:-2.9,0,.28 fa:-.32 thL:-.2,0,.14 shL:.4 thR:-.55,0,.2 shR:.95`) },
  // Perché : accroupi sur l'appui, une main posée devant soi, on reprend son souffle
  climb_perch: { d: 3, loop: 1, in: 0.3, out: 0.3, k: K(`0|hp:0,0,0,0,-.46,-.1 sp:.5 ch:.16 hd:-.3 uaL:-.95,0,.2 faL:-.45 uaR:-.4,0,.24 faR:-.9 th:-1.55,0,.3 sh:2.2 ft:-.62;
    1.5|hp:0,.05,0,0,-.44,-.1 sp:.46 ch:.2 hd:-.22,.25 uaL:-.9,0,.2 faL:-.5 uaR:-.42,0,.26 faR:-.95`) },
  // Se hisser sur un rocher en marchant (walk_fx.js) : les mains se posent sur le dessus, un genou monte, on se redresse dessus
  mantle: { d: 0.85, ev: '.18:grab', k: K(`.15|hp:.35,0,0,0,-.18,.05 sp:.4 ch:.2 hd:-.35 ua:-2.1,0,.3 fa:-.35 ha:-.6 thL:-.2 shL:.5 thR:-1.1,0,.2 shR:1.5;
    .4|hp:.5,0,0,0,-.05,.12 sp:.5 ch:.25 hd:-.2 ua:-.9,0,.35 fa:-.15 ha:-1 thL:.25 shL:.7 thR:-1.7,0,.25 shR:2.1 ftR:-.4;
    .65|hp:.2,0,0,0,-.12,.06 sp:.2 ch:.08 hd:-.1 ua:-.3,0,.25 fa:-.4 ha:0 thL:-.9 shL:1.3 thR:-.5 shR:.7 ftR:-.1;.85|${STAND}`) },
  // Vol plané : le corps à l'horizontale, bras en croix, jambes dans le sillage
  fly_glide: { d: 2.4, loop: 1, in: 0.4, out: 0.4, k: K(`0|hp:1.05,0,.05,0,.1,0 sp:-.18 ch:-.16 hd:-.55 uaL:-.25,-.5,1.32 faL:-.2 uaR:-.25,-.5,1.32 faR:-.2 thL:.2,0,.1 shL:.25 thR:.05,0,.14 shR:.5 ft:.7;
    1.2|hp:1,0,-.05,0,.16,0 sp:-.14 ch:-.2 hd:-.5 uaL:-.3,-.5,1.2 faL:-.28 uaR:-.3,-.5,1.2 faR:-.28 thL:.05,0,.14 shL:.5 thR:.2,0,.1 shR:.25`) }
};
