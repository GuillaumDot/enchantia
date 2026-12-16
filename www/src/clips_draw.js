// www/src/clips_draw.js — Sortir et ranger chaque objet à sa façon (format : anim_lib.js ; pur, données seules). Les gestes de base
// (draw à la hanche, draw_belt, draw_back, draw_bow et leurs retours) restent ceux du fil Équipement ; ici ce qu'il manquait :
//  - le bouclier : la main gauche va le chercher dans le dos, le ramène par le côté et le monte devant soi (draw_shield) ; la bocle
//    se décroche de la hanche (draw_buckler) ;
//  - l'arme ET le bouclier ensemble : le geste de l'arme au bras droit, celui du bouclier au bras gauche, calés sur le même instant
//    (« nom_sh » dos, « nom_bk » bocle), composés depuis les gestes de base : ils suivent toute retouche de ces gestes ;
//  - l'espadon, la grande hache, le maillet : on se penche, la main droite hisse le fer par-dessus l'épaule, la gauche vient le
//    recevoir devant (draw_great) ; la lance, la hallebarde, le bâton sanglés au dos : la droite décroche la hampe, la gauche la
//    rattrape (draw_pole) ;
//  - la torche qu'on souffle et qu'on remet à la ceinture (stow_torch ; l'allumer : light_torch du fil Nuit).
// L'instant « draw » / « sheathe » est celui où l'objet change de place (gfx_carry). Le poids règle la vitesse (gfx_grip_heft.heftRate).
// drawOf(c, on, has) choisit le geste pour ce que porte quelqu'un (c : carry.carryOf).
import { ACTS } from './clips_act.js';
import { DEF } from './clips_def.js';
import { SIM } from './clips_sim.js';
import { armOf } from './arms.js';

const K = (s) => s.replace(/\n\s*/g, '');
const Z = 'sp:0 ch:0 hd:0 ua:0 fa:0';
const f2 = (x) => String(Math.round(x * 100) / 100);
// Bras gauche seul, autour de l'instant te où la main saisit (dégainer) ou lâche (rengainer) : [décalage, pose].
const ARM = {
  sh: [[[-0.5, 'uaL:.75,.2,.45 faL:-1.3'], [0, 'uaL:.95,.25,.5 faL:-1.7'], [0.3, 'uaL:-.85,-.1,.45 faL:-1.55'], [0.6, 'uaL:0 faL:0']],
    [[-0.6, 'uaL:-.8,-.1,.5 faL:-1.5'], [0, 'uaL:.95,.25,.5 faL:-1.7'], [0.2, 'uaL:.6,.2,.4 faL:-1.1'], [0.5, 'uaL:0 faL:0']]],
  bk: [[[-0.35, 'uaL:.3,.1,.22 faL:-.85'], [0, 'uaL:.34,.1,.22 faL:-.9'], [0.25, 'uaL:-.95,-.2,.25 faL:-1.25'], [0.5, 'uaL:0 faL:0']],
    [[-0.5, 'uaL:-.7,-.1,.2 faL:-1'], [0, 'uaL:.32,.1,.22 faL:-.88'], [0.3, 'uaL:0 faL:0']]]
};
// Le geste de base sans son bras gauche (« ua:0 » des deux côtés ne garde que le droit).
const rightOnly = (k) => k.split(';').map((key) => { const c = key.indexOf('|'); return key.slice(0, c + 1) + key.slice(c + 1).trim().split(/\s+/)
  .filter((t) => !/^(ua|fa|ha)L/.test(t)).map((t) => t.replace(/^(ua|fa|ha):/, '$1R:')).join(' '); }).join(';');
// base + bras du bouclier : même instant de saisie (te = événement du geste de base).
function withArm(base, kind, on) {
  const ev = String(base.ev || '').split(' ')[0], te = +ev.split(':')[0] || (on ? 0.3 : 0.55), A = ARM[kind][on ? 0 : 1], t0 = Math.max(0.08, te + A[0][0]);
  const keys = A.map(([dt, p], j) => f2(j ? Math.max(t0 + 0.05 * j, te + dt) : t0) + '|' + p);
  return { d: Math.round(Math.max(base.d, te + A[A.length - 1][0]) * 100) / 100, ev: base.ev, k: rightOnly(base.k) + ';' + keys.join(';') };
}

export const DRAW_CLIPS = {
  // Bouclier du dos : la gauche passe derrière la hanche, le buste se tourne, le bouclier revient par le côté et monte devant
  draw_shield: { d: 1.1, ev: '.5:draw', k: K(`.25|uaL:.75,.2,.45 faL:-1.3 ch:0,-.3 hd:.1,-.35 sp:.04,-.1;.5|uaL:.95,.25,.5 faL:-1.7 ch:.03,-.36 hd:.12,-.4;
    .8|uaL:-.85,-.1,.45 faL:-1.55 ch:0,.12 hd:0,.1 sp:-.03;1.1|${Z}`) },
  sheathe_shield: { d: 1.2, ev: '.65:sheathe', k: K(`.3|uaL:-.8,-.1,.5 faL:-1.5 ch:0,.1;.65|uaL:.95,.25,.5 faL:-1.7 ch:.03,-.36 hd:.12,-.4 sp:.04,-.1;
    .85|uaL:.6,.2,.4 faL:-1.1 ch:0,-.2 hd:.05,-.2;1.2|${Z}`) },
  // Bocle : décrochée de la hanche gauche, poing en avant
  draw_buckler: { d: 0.8, ev: '.3:draw', k: K(`.2|uaL:.3,.1,.22 faL:-.85 hd:.15,-.2 ch:0,-.1;.3|uaL:.34,.1,.22 faL:-.9;.55|uaL:-.95,-.2,.25 faL:-1.25 ch:0,.06;.8|${Z}`) },
  sheathe_buckler: { d: 0.85, ev: '.55:sheathe', k: K(`.3|uaL:-.7,-.1,.2 faL:-1;.55|uaL:.32,.1,.22 faL:-.88 hd:.18,-.2 ch:0,-.1;.85|${Z}`) },
  // Grande arme en travers du dos : on se penche, la droite hisse le fer par-dessus l'épaule, la gauche le reçoit devant
  draw_great: { d: 1.25, ev: '.55:draw', k: K(`.3|uaR:-2.75,.3,.38 faR:-2.05 ch:.08,.28 hd:.1,.2 sp:.1;.55|uaR:-2.8,.3,.4 faR:-2 uaL:0 faL:0 ch:.14,.3 sp:.15;
    .85|uaR:-1.9,-.35,.35 faR:-.7 uaL:-1.2,-.5,.1 faL:-1.1 ch:.05,-.18 sp:.06 hd:0,-.1;1.05|uaR:-1.1,-.3,.2 faR:-.8 uaL:-1,-.55,.1 faL:-1.2 ch:0,-.05;1.25|${Z}`) },
  sheathe_great: { d: 1.35, ev: '.8:sheathe', k: K(`.3|uaR:-1.3,-.3,.25 faR:-.8 uaL:-1,-.55,.1 faL:-1.2 ch:0,-.1;.55|uaR:-2.3,-.2,.4 faR:-1 uaL:-.6,-.3,.1 faL:-.8 ch:.04,.1 sp:.05;
    .8|uaR:-2.8,.3,.4 faR:-2.05 uaL:0 faL:0 ch:.1,.3 hd:.1,.2 sp:.12;1|uaR:-2.6,.3,.38 faR:-1.9 ch:.05,.2;1.35|${Z}`) },
  // Grande hache, masse du dos : le fer monte par-dessus l'épaule, la droite redescend vers la hanche, la gauche prend le manche haut devant
  draw_haft: { d: 1.3, ev: '.55:draw', k: K(`.3|uaR:-2.75,.3,.38 faR:-2.05 ch:.08,.28 hd:.1,.2 sp:.1;.55|uaR:-2.8,.3,.4 faR:-2 uaL:0 faL:0 ch:.14,.3 sp:.15;
    .85|uaR:-1.5,-.3,.3 faR:-1.3 uaL:-1.6,-.5,.1 faL:-.9 ch:.05,-.15 sp:.06 hd:0,-.1;1.08|uaR:-.9,-.3,.25 faR:-1.3 uaL:-1.7,-.45,.1 faL:-.9 ch:0,-.08;1.3|${Z}`) },
  sheathe_haft: { d: 1.4, ev: '.85:sheathe', k: K(`.3|uaR:-.9,-.3,.25 faR:-1.3 uaL:-1.7,-.45,.1 faL:-.9 ch:0,-.08;.55|uaR:-1.6,-.3,.3 faR:-1.2 uaL:-1.5,-.45,.1 faL:-.9 ch:.04,.1 sp:.05;
    .85|uaR:-2.8,.3,.4 faR:-2.05 uaL:0 faL:0 ch:.1,.3 hd:.1,.2 sp:.12;1.05|uaR:-2.6,.3,.38 faR:-1.9 ch:.05,.2;1.4|${Z}`) },
  // Arme d'hast sanglée au dos : la droite décroche la hampe par-dessus l'épaule, la gauche la rattrape devant
  draw_pole: { d: 1.05, ev: '.4:draw', k: K(`.22|uaR:-2.35,.3,.3 faR:-2.2 ch:0,.22 hd:0,.2;.4|uaR:-2.5,.3,.32 faR:-2.1 uaL:0 faL:0 ch:0,.26 sp:-.04;
    .68|uaR:-1.5,-.25,.3 faR:-1 uaL:-1.25,-.45,.05 faL:-.7 ch:0,-.12 sp:.05;.88|uaR:-.6,-.3,.2 faR:-1.2 uaL:-1.15,-.3,.05 faL:-.6 ch:0,-.05;1.05|${Z}`) },
  sheathe_pole: { d: 1.15, ev: '.7:sheathe', k: K(`.22|uaR:-.6,-.3,.2 faR:-1.2 uaL:-1.15,-.3,.05 faL:-.6 ch:0,-.05;.45|uaR:-1.5,-.25,.3 faR:-1 uaL:-1.25,-.45,.05 faL:-.7 ch:0,-.12 sp:.05;
    .58|uaR:-2.2,0,.5 faR:-1.4 uaL:-.7,-.25,.05 faL:-.5 ch:0,.05;.7|uaR:-2.5,.3,.32 faR:-2.1 uaL:0 faL:0 ch:0,.26 hd:0,.2 sp:-.04;.88|uaR:-2.3,.3,.3 faR:-1.9;1.15|${Z}`) },
  // Torche : on la baisse, on la souffle, on la remet à la ceinture
  stow_torch: { d: 1.1, ev: '.45:sheathe', k: K(`.25|uaR:-1.1,-.3,.15 faR:-1.5 hd:.25,-.1 ch:.06;.45|uaR:-1.05,-.3,.15 faR:-1.55 hd:.3,-.1 ch:.1;.8|uaR:.15,.1,.25 faR:-.9 hd:.2 ch:0,-.1;1.1|${Z}`) }
};
// Arme + bouclier : composés des gestes de base (hanche, ceinture, dos).
const BASES = { draw: ACTS.draw, draw_belt: DEF.draw_belt, draw_back: DEF.draw_back, sheathe: SIM.sheathe, sheathe_belt: DEF.sheathe_belt, sheathe_back: DEF.sheathe_back };
for (const n in BASES) if (BASES[n]) for (const kind of ['sh', 'bk']) DRAW_CLIPS[n + '_' + kind] = withArm(BASES[n], kind, /^draw/.test(n));

const SLOT = { hip: ['draw', 'sheathe'], small: ['draw_belt', 'sheathe_belt'], belt: ['draw_belt', 'sheathe_belt'], back: ['draw_back', 'sheathe_back'], shoulder: ['draw_back', 'sheathe_back'], bowback: ['draw_bow', 'sheathe_bow'] };
// Le geste pour sortir (on) ou ranger ce que décrit c ({ w, at, two, sh, shAt } de carry.carryOf). has(nom) : le clip existe-t-il ?
export function drawOf(c, on, has = () => true) {
  const j = on ? 0 : 1, sh = c.sh && !(c.two || c.w === 'bow' || c.w === 'crossbow') && !c.lit ? (c.shAt === 'belt' ? 'bk' : 'sh') : '';
  if (!c.w) return sh ? (sh === 'bk' ? ['draw_buckler', 'sheathe_buckler'] : ['draw_shield', 'sheathe_shield'])[j] : '';
  const base = (SLOT[c.at] || SLOT.hip)[j]; let n = base;
  if (c.at === 'back' && c.two && c.w !== 'crossbow') { const A = armOf(c.wk || c.w), haft = !!A && (A.fam === 'axe' || A.fam === 'blunt'); n = (haft ? ['draw_haft', 'sheathe_haft'] : ['draw_great', 'sheathe_great'])[j]; } // un manche ne se reçoit pas comme une lame
  else if (c.at === 'shoulder' && !sh && !c.lit) n = on ? 'draw_pole' : 'sheathe_pole';
  else if (sh && DRAW_CLIPS[base + '_' + sh]) n = base + '_' + sh;
  return has(n) ? n : has(base) ? base : on ? 'draw' : 'sheathe';
}
