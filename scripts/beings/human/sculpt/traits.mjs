// scripts/beings/human/sculpt/traits.mjs — Ce qu'on prend à MakeHuman (noms de ses cibles) : les quatre têtes du jeu, ce que l'âge et la corpulence
// font à un visage, et les traits qui distinguent deux habitants. Lu par scripts/make_heads.mjs ; les noms des traits sont ceux de www/src/face_id.js.
const M = 'macrodetails/', mix = (sex, age, race) => Object.entries(age).flatMap(([a, w]) => [...Object.entries(race).map(([r, q]) => [`${M}${r}-${sex}-${a}`, w * q]), [`${M}universal-${sex}-${a}-averagemuscle-averageweight`, w]]);
const sides = (dir, n, w) => ['l', 'r'].map((s) => [`${dir}/${s}-${n}`, w]), pair = (n, a, b, w = 1) => [[`${n}-${a}`, w / 2], [`${n}-${b}`, -w / 2]], both = (dir, n, a, b, w = 1) => [...sides(dir, `${n}-${a}`, w / 2), ...sides(dir, `${n}-${b}`, -w / 2)];
const RACE = { caucasian: 0.7, african: 0.15, asian: 0.15 };
export const KINDS = {
  m: [...mix('male', { young: 0.9, old: 0.1 }, RACE), ['mouth/mouth-lowerlip-volume-incr', 0.35], ['mouth/mouth-upperlip-volume-incr', 0.3], ['chin/chin-prominent-incr', 0.15], ['head/head-oval', 0.2]],
  f: [...mix('female', { young: 1 }, RACE), ['mouth/mouth-lowerlip-volume-incr', 0.35], ['mouth/mouth-upperlip-volume-incr', 0.35], ...sides('eyes', 'eye-scale-incr', 0.25), ['head/head-oval', 0.25]],
  c: [...mix('male', { baby: 0.6, child: 0.4 }, RACE), ...sides('eyes', 'eye-scale-incr', 0.3)],
  cf: [...mix('female', { baby: 0.6, child: 0.4 }, RACE), ...sides('eyes', 'eye-scale-incr', 0.35)],
};
export const SIZE = { m: 0.1104, f: 0.1098, c: 0.113, cf: 0.113 }; // mètres du jeu par unité de la base (10 cm) : la tête du jeu est un peu plus grande que nature
export const AGES = (sex, kid) => (kid ? {} : { // écarts à la tête de base
  Old: [...mix(sex, { old: 0.9, young: -0.9 }, RACE)],
  Fat: [[`${M}universal-${sex}-young-averagemuscle-maxweight`, 0.75], [`${M}universal-${sex}-young-averagemuscle-averageweight`, -0.75], ['head/head-fat-incr', 0.5]],
  Thin: [[`${M}universal-${sex}-young-averagemuscle-minweight`, 0.9], [`${M}universal-${sex}-young-averagemuscle-averageweight`, -0.9], ['head/head-fat-decr', 0.35]],
});
// un trait = une direction ; un habitant y prend une valeur de -1 à 1
export const TRAITS = (sex, kid) => {
  const a = kid ? 'child' : 'young', race = (r) => [[`${M}${r}-${sex}-${a}`, 0.85], [`${M}caucasian-${sex}-${a}`, -0.85]];
  const T = {
    afr: race('african'), asi: race('asian'),
    square: [['head/head-square', 0.5], ['head/head-oval', -0.5]], round: [['head/head-round', 0.5], ['head/head-rectangular', -0.5]], vee: [['head/head-invertedtriangular', 0.45], ['head/head-triangular', -0.45]],
    nosew: [...pair('nose/nose-width1', 'incr', 'decr'), ...pair('nose/nose-width2', 'incr', 'decr'), ...pair('nose/nose-width3', 'incr', 'decr'), ...pair('nose/nose-flaring', 'incr', 'decr', 0.5)],
    noseh: [...pair('nose/nose-hump', 'incr', 'decr', 1.1), ...pair('nose/nose-curve', 'convex', 'concave', 0.8)],
    nosel: [...pair('nose/nose-scale-vert', 'incr', 'decr', 0.8), ...pair('nose/nose-point', 'down', 'up', 0.8), ...pair('nose/nose-scale-depth', 'incr', 'decr', 0.7)],
    nosev: [...pair('nose/nose-volume', 'incr', 'decr'), ...pair('nose/nose-point-width', 'incr', 'decr')],
    cheek: [...both('cheek', 'cheek-bones', 'incr', 'decr', 1.1), ...both('cheek', 'cheek-volume', 'decr', 'incr', 0.8)],
    chin: [...pair('chin/chin-prominent', 'incr', 'decr'), ...pair('chin/chin-height', 'incr', 'decr', 0.8)], jaw: [...pair('chin/chin-width', 'incr', 'decr'), ...pair('chin/chin-bones', 'incr', 'decr')],
    lips: [...pair('mouth/mouth-lowerlip-volume', 'incr', 'decr'), ...pair('mouth/mouth-upperlip-volume', 'incr', 'decr'), ...pair('mouth/mouth-lowerlip-height', 'incr', 'decr', 0.8), ...pair('mouth/mouth-upperlip-height', 'incr', 'decr', 0.8)], mouthw: [...pair('mouth/mouth-scale-horiz', 'incr', 'decr', 0.9)],
    brow: [...pair('eyebrows/eyebrows-trans', 'forward', 'backward', 0.9), ...pair('eyebrows/eyebrows-angle', 'down', 'up', 0.8)], front: [...pair('forehead/forehead-temple', 'incr', 'decr', 0.7), ...pair('forehead/forehead-trans', 'forward', 'backward', 0.6)],
    slant: both('eyes', 'eye-corner2', 'up', 'down', 1), fold: [...both('eyes', 'eye-eyefold', 'down', 'up', 0.9), ...both('eyes', 'eye-bag', 'incr', 'decr', 0.8)],
    skew: [['asym/asym-nose-1-l', 0.5], ['asym/asym-jaw-1-r', 0.45], ['asym/asym-mouth-1-l', 0.45], ['asym/asym-brown-1-r', 0.5]], skew2: [['asym/asym-nose-3-r', 0.5], ['asym/asym-cheek-1-l', 0.5], ['asym/asym-mouth-2-r', 0.45], ['asym/asym-jaw-2-l', 0.4]],
  };
  if (kid) for (const k of ['cheek', 'brow', 'fold', 'front', 'chin', 'jaw', 'square']) delete T[k]; return T;
};
