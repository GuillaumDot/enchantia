// www/src/clips_tote.js — Gestes pour porter à bras (format : anim_lib.js ; tote.js, gfx_tote.js) : soulever en pliant les genoux ou d'un
// coup de reins, porter devant soi, plus haut les coudes ouverts, serré contre soi, renversé à la limite de ses forces, d'une main le
// long du corps, sur l'épaule ; poser en pliant les genoux ou en se penchant ; caler la charge d'un coup de reins en marchant. Les tenues
// (porter) ne prennent que le buste et les bras : les jambes marchent dessous (anim_graph.KEEP_WALK). toteGrip choisit, selon l'objet,
// son poids, la force de qui le porte et une graine propre à chacun, la prise et ses gestes : deux porteurs ne portent pas pareil.
const K = (s) => s.replace(/\n\s*/g, '');
const SQUAT = 'hp:0,0,0,0,-.4,-.06 sp:.32 th:-1.3,0,.22 sh:1.9 ft:-.58';
export const TOTE_CLIPS = {
  // Soulever lourd : genoux pliés dos droit, les mains de part et d'autre, on se redresse la charge contre soi (grab : la main la tient)
  lift_arms: { d: 1.5, ev: '.62:grab', k: K(`.4|${SQUAT} ch:.16 hd:-.22 ua:-1.05,-.25,.2 fa:-.35 ha:.3;.65|${SQUAT} ch:.18 hd:-.15 ua:-.95,-.3,.18 fa:-.55 ha:.5;
    1.1|hp:0,0,0,0,-.08,-.02 sp:.05 ch:-.06 hd:0 th:-.25,0,.06 sh:.35 ft:-.1 ua:-.6,-.35,.12 fa:-1.25 ha:.4;1.5|hp:0 sp:0 ch:-.1 hd:-.02 th:0 sh:0 ft:0 ua:-.55,-.35,.1 fa:-1.35 ha:.4`) },
  // Soulever léger : on se penche du dos, on attrape, on se relève d'un coup
  lift_quick: { d: 0.9, ev: '.4:grab', k: K(`.12|hd:-.06 sp:.12;
    .3|hp:0,0,0,0,-.04,0 sp:.5 ch:.32 hd:-.25 th:-.24 sh:.45 ft:-.2 ua:-1.25,-.15,.15 fa:-.3 ha:.2;
    .45|hp:0,0,0,0,-.04,0 sp:.48 ch:.3 hd:-.2 th:-.24 sh:.45 ft:-.2 ua:-1.15,-.25,.15 fa:-.6 ha:.4;
    .68|hp:0,0,0,0,-.015,0 sp:.2 ch:.1 hd:-.08 th:-.1 sh:.2 ft:-.1 ua:-.8,-.3,.13 fa:-1 ha:.4;
    .9|hp:0 sp:0 ch:-.06 hd:0 th:0 sh:0 ft:0 ua:-.5,-.35,.1 fa:-1.35 ha:.4`) },
  // Soulever d'une main (lanterne, seau) : on se baisse de côté, la main droite prend l'anse
  lift_one: { d: 0.8, ev: '.36:grab', k: K(`.08|hd:-.03;
    .32|hp:0,0,0,0,-.035,0 sp:.42 ch:.25,0,.12 hd:-.12 th:-.2 sh:.4 ft:-.2 uaR:-.55,0,.1 faR:-.15 haR:.1;
    .55|hp:0,0,0,0,-.015,0 sp:.2 ch:.12,0,.04 hd:-.18 th:-.1 sh:.2 ft:-.1 uaR:-.3,0,.15 faR:-.18 haR:.3;
    .8|hp:0 sp:0 ch:0,0,-.05 hd:0 th:0 sh:0 ft:0 uaR:-.08,0,.2 faR:-.2 haR:.05`) },
  // Porter devant soi, plus haut, les coudes ouverts (variante de carry_heavy)
  carry_front: { d: 2, loop: 1, k: K(`0|ch:-.08 hd:-.05 ua:-.72,-.12,.38 fa:-1.55 ha:.25;
    .5|ch:-.09 hd:-.04 ua:-.71,-.12,.39 fa:-1.57 ha:.32;
    .75|ch:-.095 hd:-.035 ua:-.705,-.12,.395 fa:-1.575 ha:.3;
    1|ch:-.1 hd:-.03 ua:-.7,-.12,.4 fa:-1.58 ha:.25;
    1.5|ch:-.09 hd:-.04 ua:-.71,-.12,.39 fa:-1.56 ha:.18;
    1.75|ch:-.085 hd:-.045 ua:-.715,-.12,.385 fa:-1.555 ha:.2`) },
  // Serré contre soi (tonneau, brasero) : les bras l'enlacent, le buste en arrière
  carry_hug: { d: 2.2, loop: 1, k: K(`0|ch:-.24 hd:-.08 ua:-.62,-.6,.28 fa:-1.05 ha:.35;
    .55|ch:-.25 hd:-.07 ua:-.61,-.61,.28 fa:-1.07 ha:.42;
    .8|ch:-.255 hd:-.065 ua:-.605,-.615,.28 fa:-1.075 ha:.4;
    1.1|ch:-.26 hd:-.06 ua:-.6,-.62,.28 fa:-1.08 ha:.35;
    1.65|ch:-.25 hd:-.07 ua:-.61,-.61,.28 fa:-1.06 ha:.28;
    1.9|ch:-.245 hd:-.075 ua:-.615,-.605,.28 fa:-1.055 ha:.3`) },
  // À la limite de ses forces : renversé en arrière, le buste tangue d'un pas à l'autre
  carry_strain: { d: 1.4, loop: 1, k: K(`0|ch:-.3,0,.05 hd:.06 ua:-.5,-.35,.12 fa:-1.25 ha:.4;
    .35|ch:-.32,0,0 hd:.08 ua:-.49,-.35,.12 fa:-1.24 ha:.46;
    .7|ch:-.34,0,-.05 hd:.1 ua:-.48,-.35,.12 fa:-1.22 ha:.4;
    1.05|ch:-.32,0,0 hd:.08 ua:-.49,-.35,.12 fa:-1.24 ha:.34`) },
  // D'une main, le bras le long du corps, le buste penché de l'autre côté pour faire contrepoids
  carry_side: { d: 1.6, loop: 1, k: K(`0|uaR:-.08,0,.2 faR:-.2 haR:.05 ch:0,0,-.06;
    .4|uaR:-.09,0,.21 faR:-.21 haR:.12 ch:.02,0,-.065 hd:.02;
    .6|uaR:-.095,0,.215 faR:-.215 haR:.16 ch:.01,0,-.068;
    .8|uaR:-.1,0,.22 faR:-.22 haR:.18 ch:0,0,-.07;
    1.2|uaR:-.09,0,.21 faR:-.21 haR:.1 ch:-.02,0,-.065 hd:-.02;
    1.4|uaR:-.085,0,.205 faR:-.21 haR:.08 ch:-.01,0,-.062`) },
  // Sur l'épaule (banc, bannière, perche) : la main droite tient l'objet au-dessus de l'épaule, la tête s'écarte
  carry_shoulder: { d: 1.8, loop: 1, k: K(`0|uaR:-.4,.25,1.25 faR:-2.2 haR:.2 ch:0,0,-.06 hd:0,-.08;
    .45|uaR:-.41,.25,1.26 faR:-2.19 haR:.27 ch:.02,0,-.065 hd:.02,-.08;
    .65|uaR:-.415,.25,1.265 faR:-2.185 haR:.25 ch:.01,0,-.068;
    .9|uaR:-.42,.25,1.27 faR:-2.18 haR:.2 ch:0,0,-.07 hd:0,-.08;
    1.35|uaR:-.41,.25,1.26 faR:-2.19 haR:.13 ch:-.02,0,-.065 hd:-.02,-.08;
    1.6|uaR:-.405,.25,1.255 faR:-2.195 haR:.15 ch:-.01,0,-.062`) },
  // Poser lourd : on plie les genoux, on dépose, on se relève les mains vides (release : la main le lâche)
  set_down: { d: 1.3, ev: '.6:release', k: K(`0|ch:-.1 ua:-.55,-.35,.1 fa:-1.35 ha:.4;.55|${SQUAT} ch:.14 hd:-.2 ua:-1,-.28,.18 fa:-.5 ha:.45;
    .75|${SQUAT} ch:.14 hd:-.15 ua:-.9,-.15,.25 fa:-.3 ha:.1;1.3|hp:0 sp:0 ch:0 hd:0 th:0 sh:0 ft:0 ua:0 fa:0 ha:0`) },
  // Poser léger : on se penche, on dépose, on se redresse
  set_quick: { d: 0.85, ev: '.4:release', k: K(`0|ch:-.06 ua:-.5,-.35,.1 fa:-1.35 ha:.4;
    .18|hp:0,0,0,0,-.02,0 sp:.2 ch:.12 hd:-.08 ua:-.8,-.3,.12 fa:-.95 ha:.4 th:-.11 sh:.2 ft:-.09;
    .4|hp:0,0,0,0,-.035,0 sp:.45 ch:.3 hd:-.22 th:-.2 sh:.4 ft:-.2 ua:-1.1,-.25,.15 fa:-.55 ha:.4;
    .6|hp:0,0,0,0,-.02,0 sp:.22 ch:.12 hd:-.1 th:-.11 sh:.2 ft:-.09 ua:-.8,-.3,.12 fa:-.95 ha:.4;
    .85|hp:0 sp:0 ch:0 hd:0 th:0 sh:0 ft:0 ua:0 fa:0 ha:0`) },
  // Poser d'une main : on se baisse de côté et on lâche l'anse
  set_one: { d: 0.75, ev: '.35:release', k: K(`.08|hd:-.03;
    .33|hp:0,0,0,0,-.035,0 sp:.4 ch:.24,0,.12 hd:-.12 th:-.2 sh:.4 ft:-.2 uaR:-.5,0,.1 faR:-.15 haR:.1;
    .52|hp:0,0,0,0,-.015,0 sp:.2 ch:.12,0,.06 hd:-.16 th:-.1 sh:.2 ft:-.1 uaR:-.25,0,.15 faR:-.1 haR:.28;
    .75|hp:0 sp:0 ch:0 hd:0 th:0 sh:0 ft:0 uaR:0 faR:0 haR:0`) },
  // Caler la charge d'un coup de reins en marchant (de temps en temps, buste et bras seuls : les jambes marchent dessous)
  heave_up: { d: 0.7, k: K(`0|ch:-.12 ua:-.55,-.35,.1 fa:-1.35 ha:.3;
    .1|hd:-.02 ch:-.1;
    .25|ch:.08 hd:-.05 ua:-.62,-.35,.1 fa:-1.5 ha:.4;
    .45|ch:-.04 hd:-.01 ua:-.58,-.35,.1 fa:-1.42 ha:.36;
    .7|ch:-.12 hd:0 ua:-.55,-.35,.1 fa:-1.35 ha:0`) }
};

const ONE = /^(prop_lantern|candelabra)$/, LONG = /^(int_bench|banner_z5)$/, ROUND = /^(prop_barrel|prop_barrel_02|prop_brazier|brazier_ruin)$/;
// La prise d'un objet : { hold : 'two' (deux mains sur les côtés) | 'one' (une main, l'anse) | 'shoulder', carry, lift, put, heave }.
// kg : son poids ; max : ce que le porteur soulève (heft.liftKg) ; seed : entier propre au porteur (variante de chacun).
export function toteGrip(k, kg, max, seed = 0) {
  const r = kg / Math.max(1, max), v = (seed >>> 0) % 2;
  if (ONE.test(k)) return { hold: 'one', carry: 'carry_side', lift: 'lift_one', put: 'set_one', heave: '' };
  if (LONG.test(k)) return { hold: 'shoulder', carry: 'carry_shoulder', lift: r < 0.45 ? 'lift_quick' : 'lift_arms', put: r < 0.45 ? 'set_quick' : 'set_down', heave: '' };
  const carry = r > 0.82 ? 'carry_strain' : ROUND.test(k) ? 'carry_hug' : v ? 'carry_front' : 'carry_heavy';
  return { hold: 'two', carry, lift: r < 0.4 ? 'lift_quick' : 'lift_arms', put: r < 0.4 ? 'set_quick' : 'set_down', heave: r > 0.55 ? 'heave_up' : '' };
}
