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
  lift_quick: { d: 0.9, ev: '.4:grab', k: K(`.3|sp:.5 ch:.32 hd:-.25 th:-.35,0,.05 sh:.45 ua:-1.25,-.15,.15 fa:-.3 ha:.2;.45|sp:.48 ch:.3 hd:-.2 th:-.35,0,.05 sh:.45 ua:-1.15,-.25,.15 fa:-.6 ha:.4;
    .9|sp:0 ch:-.06 hd:0 th:0 sh:0 ua:-.5,-.35,.1 fa:-1.35 ha:.4`) },
  // Soulever d'une main (lanterne, seau) : on se baisse de côté, la main droite prend l'anse
  lift_one: { d: 0.8, ev: '.36:grab', k: K(`.32|sp:.42 ch:.25,0,.12 hd:-.2 th:-.3,0,.05 sh:.4 uaR:-.55,0,.1 faR:-.15 haR:.1;.8|sp:0 ch:0,0,-.05 hd:0 th:0 sh:0 uaR:-.08,0,.2 faR:-.2 haR:.05`) },
  // Porter devant soi, plus haut, les coudes ouverts (variante de carry_heavy)
  carry_front: { d: 2, loop: 1, k: '0|ch:-.08 hd:-.05 ua:-.72,-.12,.38 fa:-1.55 ha:.25;1|ch:-.1 hd:-.03 ua:-.7,-.12,.4 fa:-1.58' },
  // Serré contre soi (tonneau, brasero) : les bras l'enlacent, le buste en arrière
  carry_hug: { d: 2.2, loop: 1, k: '0|ch:-.24 hd:-.08 ua:-.62,-.6,.28 fa:-1.05 ha:.35;1.1|ch:-.26 hd:-.06 ua:-.6,-.62,.28 fa:-1.08' },
  // À la limite de ses forces : renversé en arrière, le buste tangue d'un pas à l'autre
  carry_strain: { d: 1.4, loop: 1, k: '0|ch:-.3,0,.05 hd:.06 ua:-.5,-.35,.12 fa:-1.25 ha:.4;.7|ch:-.34,0,-.05 hd:.1 ua:-.48,-.35,.12 fa:-1.22' },
  // D'une main, le bras le long du corps, le buste penché de l'autre côté pour faire contrepoids
  carry_side: { d: 1.6, loop: 1, k: '0|uaR:-.08,0,.2 faR:-.2 haR:.05 ch:0,0,-.06;.8|uaR:-.1,0,.22 faR:-.22 ch:0,0,-.07' },
  // Sur l'épaule (banc, bannière, perche) : la main droite tient l'objet au-dessus de l'épaule, la tête s'écarte
  carry_shoulder: { d: 1.8, loop: 1, k: '0|uaR:-.4,.25,1.25 faR:-2.2 haR:.2 ch:0,0,-.06 hd:0,-.08;.9|uaR:-.42,.25,1.27 faR:-2.18 ch:0,0,-.07' },
  // Poser lourd : on plie les genoux, on dépose, on se relève les mains vides (release : la main le lâche)
  set_down: { d: 1.3, ev: '.6:release', k: K(`0|ch:-.1 ua:-.55,-.35,.1 fa:-1.35 ha:.4;.55|${SQUAT} ch:.14 hd:-.2 ua:-1,-.28,.18 fa:-.5 ha:.45;
    .75|${SQUAT} ch:.14 hd:-.15 ua:-.9,-.15,.25 fa:-.3 ha:.1;1.3|hp:0 sp:0 ch:0 hd:0 th:0 sh:0 ft:0 ua:0 fa:0 ha:0`) },
  // Poser léger : on se penche, on dépose, on se redresse
  set_quick: { d: 0.85, ev: '.4:release', k: K(`0|ch:-.06 ua:-.5,-.35,.1 fa:-1.35 ha:.4;.4|sp:.45 ch:.3 hd:-.22 th:-.3,0,.05 sh:.4 ua:-1.1,-.25,.15 fa:-.55 ha:.4;
    .85|sp:0 ch:0 hd:0 th:0 sh:0 ua:0 fa:0 ha:0`) },
  // Poser d'une main : on se baisse de côté et on lâche l'anse
  set_one: { d: 0.75, ev: '.35:release', k: K(`.33|sp:.4 ch:.24,0,.12 hd:-.18 th:-.3,0,.05 sh:.4 uaR:-.5,0,.1 faR:-.15 haR:.1;.75|sp:0 ch:0 hd:0 th:0 sh:0 uaR:0 faR:0 haR:0`) },
  // Caler la charge d'un coup de reins en marchant (de temps en temps, buste et bras seuls : les jambes marchent dessous)
  heave_up: { d: 0.7, k: '0|ch:-.12 ua:-.55,-.35,.1 fa:-1.35;.25|ch:.08 hd:-.05 ua:-.62,-.35,.1 fa:-1.5;.7|ch:-.12 hd:0 ua:-.55,-.35,.1 fa:-1.35' }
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
