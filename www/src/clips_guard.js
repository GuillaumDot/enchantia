// www/src/clips_guard.js — Gardes tournées vers la menace (format : anim_lib.js), six familles × haut / gauche / droite. La garde
// neutre de chaque arme reste celle de clips_def.js (guard_box, guard_blade, guard_heavy, guard_pole) ; fight_read.guardDir choisit
// la direction (coup reçu à la tête ou tombant de haut : haut ; taille venue d'un côté : ce côté), fight_fx la pose, anim_flow passe
// de l'une à l'autre en fondu (0,18 s lame et poings, 0,28 s hampe, 0,36 s arme lourde). Poings : avant-bras levés devant le front,
// ou collé contre la tempe du côté menacé. Lame : haute au-dessus de la tête, ou en travers devant l'épaule menacée. Dague : près du
// visage, l'autre main en avant. Arme lourde : hampe à l'horizontale au-dessus de la tête, ou dressée du côté menacé, à deux mains.
// Hampe : levée à deux mains au-dessus du front, pointe vers le côté menacé. Bouclier : levé au-dessus de la tête, ou porté du côté
// menacé, l'arme armée derrière. Appuis de la garde neutre (pas de glissade d'une direction à l'autre) ; souffle à 0,5 Hz sur le buste.
const LO = {
  box: 'hp:0,-.4,0,0,-.1,0 thL:-.62,-.02,.05 shL:.88 ftL:-.26,.01,-.05 thR:.23,.11,.16 shR:.56 ftR:-.48,-.02,-.18',
  blade: 'hp:0,-.6,0,0,-.07,0 thL:-.52,-.02,.1 shL:.68 ftL:-.16,.02,-.1 thR:.23,.12,.18 shR:.39 ftR:-.41,0,-.2',
  dagger: 'hp:0,-.45,0,0,-.1,0 thL:-.62,-.02,.08 shL:.87 ftL:-.25,.02,-.08 thR:.23,.11,.16 shR:.56 ftR:-.48,-.02,-.18',
  heavy: 'hp:0,-.3,0,0,-.13,0 thL:-.63,-.07,.23 shL:.97 ftL:-.35,.04,-.22 thR:.24,.18,.31 shR:.57 ftR:-.5,-.03,-.35',
  pole: 'hp:0,-.7,0,0,-.1,0 thL:-.64,-.04,.12 shL:.81 ftL:-.17,.02,-.12 thR:.27,.14,.22 shR:.48 ftR:-.44,-.03,-.25',
  shield: 'hp:0,-.35,0,0,-.08,0 thL:-.55,-.03,.1 shL:.75 ftL:-.19,.02,-.1 thR:.18,.1,.18 shR:.49 ftR:-.46,-.01,-.2',
};
// [famille, direction, buste (sp rx,ry), poitrine (ch rx,ry), tête (hd rx,ry), bras]
const POSES = [
  ['box', 'hi', '.22,.15', [0.14, 0.1], '.2,.05', 'uaL:-1.55,-.45,.1 faL:-2.2 uaR:-1.45,-.4,.15 faR:-2.25'],
  ['box', 'l', '.18,.3', [0.1, 0.35], '.14,.2', 'uaL:-1.15,-.2,.45 faL:-2.45 uaR:-.6,-.6,.1 faR:-2.2'],
  ['box', 'r', '.18,0', [0.1, -0.1], '.14,-.05', 'uaR:-1.1,-.15,.5 faR:-2.45 uaL:-.7,-.6,.05 faL:-2.1'],
  ['blade', 'hi', '.02,.2', [-0.02, 0.2], '-.04,.4', 'uaR:-2.35,-.35,.35 faR:-1.2 haR:-.5 uaL:-.5,-.1,.5 faL:-1.2'],
  ['blade', 'l', '.06,.35', [0.04, 0.5], '0,.3', 'uaR:-1.25,-.85,.1 faR:-.7 uaL:-.25,0,.7 faL:-1'],
  ['blade', 'r', '.06,.05', [0.04, 0], '0,.55', 'uaR:-.9,.25,.45 faR:-.55 uaL:-.4,-.1,.55 faL:-1.2'],
  ['dagger', 'hi', '.12,.15', [0.08, 0.15], '.05,.3', 'uaR:-1.9,-.4,.3 faR:-1.6 uaL:-1,-.4,.2 faL:-1.4'],
  ['dagger', 'l', '.12,.3', [0.08, 0.4], '.05,.2', 'uaR:-1,-.8,.1 faR:-1.3 uaL:-.9,-.2,.35 faL:-1.8'],
  ['dagger', 'r', '.12,0', [0.08, -0.05], '.05,.4', 'uaR:-.8,.15,.4 faR:-1.1 uaL:-1,-.55,.1 faL:-1.6'],
  ['heavy', 'hi', '.04,.1', [0, 0.1], '-.05,.15', 'uaR:-2.5,-.2,.4 faR:-.9 uaL:-2.4,-.5,.3 faL:-1'],
  ['heavy', 'l', '.1,.3', [0.06, 0.4], '0,0', 'uaR:-1.3,-.8,.15 faR:-1.2 uaL:-1.1,-.4,.3 faL:-1'],
  ['heavy', 'r', '.1,-.05', [0.06, -0.15], '0,.3', 'uaR:-1.4,.1,.6 faR:-1.4 uaL:-1,-.8,.1 faL:-1.3'],
  ['pole', 'hi', '.04,.15', [0, 0.2], '-.05,.5', 'uaR:-2.3,-.2,.5 faR:-.7 uaL:-2.3,-.3,.4 faL:-.6'],
  ['pole', 'l', '.1,.35', [0.05, 0.45], '0,.35', 'uaR:-1.5,-.35,.3 faR:-1 uaL:-.9,0,.7 faL:-.7'],
  ['pole', 'r', '.1,0', [0.05, 0], '0,.65', 'uaR:-1.5,.2,.6 faR:-1 uaL:-1,-.6,.05 faL:-.6'],
  ['shield', 'hi', '.08,.15', [0.06, 0.15], '.08,.25', 'uaL:-2,-.4,.35 faL:-1 uaR:-1.3,.1,.5 faR:-1.3'],
  ['shield', 'l', '.08,.3', [0.06, 0.35], '.05,.15', 'uaL:-1.1,0,.5 faL:-1.3 uaR:-.9,-.1,.3 faR:-.8'],
  ['shield', 'r', '.08,0', [0.06, -0.1], '.05,.4', 'uaL:-1.1,-.85,.1 faL:-1.4 uaR:-.7,.2,.5 faR:-.7'],
];
export const GUARD_CLIPS = {};
for (const [f, d, sp, ch, hd, arms] of POSES) { // deux clés : le buste se gonfle et retombe (0,5 Hz)
  const a = `${LO[f]} sp:${sp} hd:${hd} ${arms}`;
  GUARD_CLIPS['guard_' + f + '_' + d] = { d: 2, loop: 1, k: `0|${a} ch:${ch[0]},${ch[1]};1|${a} ch:${(ch[0] + 0.03).toFixed(3)},${ch[1]}` };
}
