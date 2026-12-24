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
  draw_shield: { d: 1.1, ev: '.5:draw', k: K(`0|sp:0 ch:0 hd:0 ha:0;.13|sp:.02,-.06 ch:0,-.13 hd:.07,-.24;.15|haL:.24 haR:-.24;.25|sp:.04,-.1 ch:0,-.3 hd:.11,-.37 uaL:.75,.2,.45 faL:-1.3;.28|haL:-.08 haR:.08;.38|sp:.03,-.08 ch:.02,-.35 hd:.12,-.4;.4|haL:-.24 haR:.24;.5|sp:.01,-.06 ch:.03,-.36 hd:.12,-.4 uaL:.95,.25,.5 faL:-1.7 ha:0;.65|sp:-.02,-.02 ch:.02,-.13 hd:.04,-.06;.68|haL:.24 haR:-.24;.8|sp:-.03 ch:0,.12 hd:0,.09 uaL:-.85,-.1,.45 faL:-1.55;.83|haL:-.08 haR:.08;.95|sp:-.01 ch:0,.06 hd:0,.03;.98|haL:-.24 haR:.24;1.1|sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) },
  sheathe_shield: { d: 1.2, ev: '.65:sheathe', k: K(`0|sp:0 ch:0 hd:0 ha:0;.16|sp:.01,-.02 ch:0,.05 hd:.03,-.09;.2|haL:.24 haR:-.24;.3|ch:0,.1 uaL:-.8,-.1,.5 faL:-1.5;.33|sp:.02,-.05 hd:.08,-.25;.36|haL:-.08 haR:.08;.49|sp:.03,-.09 ch:.02,-.15 hd:.11,-.36;.52|haL:-.24 haR:.24;.65|sp:.04,-.1 ch:.03,-.36 hd:.12,-.4 uaL:.95,.25,.5 faL:-1.7 ha:0;.79|sp:.03,-.08 ch:.01,-.26 hd:.06,-.22;.82|haL:.24 haR:-.24;.85|ch:0,-.2 hd:.04,-.16 uaL:.6,.2,.4 faL:-1.1;.93|sp:.02,-.04 ch:0,-.14 hd:.02,-.1;.95|haL:-.08 haR:.08;1.06|sp:.01,-.01 ch:0,-.05 hd:.01,-.03;1.09|haL:-.24 haR:.24;1.2|sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) },
  // Bocle : décrochée de la hanche gauche, poing en avant
  draw_buckler: { d: 0.8, ev: '.3:draw', k: K(`0|sp:0 ch:0 hd:0 ha:0;.08|sp:0 ch:0,-.03 hd:.09,-.13;.09|haL:.24 haR:-.24;.15|sp:0 ch:0,-.08 hd:.15,-.2;.17|haL:-.08 haR:.08;.2|ch:0,-.1 hd:.15,-.2 uaL:.3,.1,.22 faL:-.85;.22|sp:0;.24|haL:-.24 haR:.24;.3|sp:0 ch:0,-.07 hd:.14,-.19 uaL:.34,.1,.22 faL:-.9 ha:0;.43|sp:0 ch:0,.01 hd:.09,-.12;.45|haL:.24 haR:-.24;.55|sp:0 ch:0,.06 hd:.04,-.05 uaL:-.95,-.2,.25 faL:-1.25;.57|haL:-.08 haR:.08;.68|sp:0 ch:0,.03 hd:.01,-.01;.7|haL:-.24 haR:.24;.8|sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) },
  sheathe_buckler: { d: 0.85, ev: '.55:sheathe', k: K(`0|sp:0 ch:0 hd:0 ha:0;.14|sp:0 ch:0,-.02 hd:.04,-.05;.17|haL:.24 haR:-.24;.28|sp:0 ch:0,-.05 hd:.12,-.13;.3|uaL:-.7,-.1,.2 faL:-1;.3|haL:-.08 haR:.08;.41|sp:0 ch:0,-.08 hd:.16,-.18;.44|haL:-.24 haR:.24;.55|sp:0 ch:0,-.1 hd:.18,-.2 uaL:.32,.1,.22 faL:-.88 ha:0;.63|sp:0 ch:0,-.08 hd:.12,-.13;.64|haL:.24 haR:-.24;.7|sp:0 ch:0,-.05 hd:.05,-.05;.72|haL:-.08 haR:.08;.78|sp:0 ch:0,-.02 hd:.01,-.01;.79|haL:-.24 haR:.24;.85|sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) },
  // Grande arme en travers du dos : on se penche, la droite hisse le fer par-dessus l'épaule, la gauche le reçoit devant
  draw_great: { d: 1.25, ev: '.55:draw', k: K(`0|sp:0 ch:0 hd:0 ha:0;.14|sp:.04 ch:.03,.11 hd:.06,.13;.17|haL:.24 haR:-.24;.28|sp:.1 ch:.07,.27 hd:.1,.2;.3|uaR:-2.75,.3,.38 faR:-2.05;.3|haL:-.08 haR:.08;.41|sp:.13 ch:.11,.3 hd:.08,.15;.44|haL:-.24 haR:.24;.55|sp:.15 ch:.14,.3 hd:.06,.07 uaL:0 faL:0 ha:0 uaR:-2.8,.3,.4 faR:-2;.73|sp:.1 ch:.1 hd:.01,-.08;.76|haL:.24 haR:-.24;.85|sp:.06 ch:.05,-.18 hd:0,-.1 uaL:-1.2,-.5,.1 faL:-1.1 uaR:-1.9,-.35,.35 faR:-.7;.9|sp:.05 ch:.04,-.17 hd:0,-.08;.94|haL:-.08 haR:.08;1.05|ch:0,-.05 uaL:-1,-.55,.1 faL:-1.2 uaR:-1.1,-.3,.2 faR:-.8;1.08|sp:.01 hd:0,-.03;1.11|haL:-.24 haR:.24;1.25|sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) },
  sheathe_great: { d: 1.35, ev: '.8:sheathe', k: K(`0|sp:0 ch:0 hd:0 ha:0;.2|sp:.01 ch:0,-.07 hd:.02,.04;.24|haL:.24 haR:-.24;.3|ch:0,-.1 uaL:-1,-.55,.1 faL:-1.2 uaR:-1.3,-.3,.25 faR:-.8;.4|sp:.03 ch:.01,-.05 hd:.06,.12;.44|haL:-.08 haR:.08;.55|sp:.05 ch:.04,.1 uaL:-.6,-.3,.1 faL:-.8 uaR:-2.3,-.2,.4 faR:-1;.6|sp:.07 ch:.05,.14 hd:.09,.18;.64|haL:-.24 haR:.24;.8|sp:.12 ch:.1,.3 hd:.1,.2 uaL:0 faL:0 ha:0 uaR:-2.8,.3,.4 faR:-2.05;.94|sp:.1 ch:.07,.24 hd:.08,.15;.97|haL:.24 haR:-.24;1|ch:.05,.2 uaR:-2.6,.3,.38 faR:-1.9;1.08|sp:.05 ch:.04,.15 hd:.04,.07;1.1|haL:-.08 haR:.08;1.21|sp:.02 ch:.01,.05 hd:.01,.02;1.24|haL:-.24 haR:.24;1.35|sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) },
  // Grande hache, masse du dos : le fer monte par-dessus l'épaule, la droite redescend vers la hanche, la gauche prend le manche haut devant
  draw_haft: { d: 1.3, ev: '.55:draw', k: K(`0|sp:0 ch:0 hd:0 ha:0;.14|sp:.04 ch:.03,.11 hd:.06,.13;.17|haL:.24 haR:-.24;.28|sp:.1 ch:.07,.27 hd:.1,.2;.3|uaR:-2.75,.3,.38 faR:-2.05;.3|haL:-.08 haR:.08;.41|sp:.13 ch:.11,.3 hd:.08,.15;.44|haL:-.24 haR:.24;.55|sp:.15 ch:.14,.3 hd:.06,.07 uaL:0 faL:0 ha:0 uaR:-2.8,.3,.4 faR:-2;.74|sp:.09 ch:.09,-.01 hd:0,-.09;.78|haL:.24 haR:-.24;.85|sp:.06 ch:.05,-.15 hd:0,-.1 uaL:-1.6,-.5,.1 faL:-.9 uaR:-1.5,-.3,.3 faR:-1.3;.93|sp:.04 ch:.03,-.14 hd:0,-.08;.96|haL:-.08 haR:.08;1.08|ch:0,-.08 uaL:-1.7,-.45,.1 faL:-.9 uaR:-.9,-.3,.25 faR:-1.3;1.11|sp:.01 hd:0,-.03;1.15|haL:-.24 haR:.24;1.3|sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) },
  sheathe_haft: { d: 1.4, ev: '.85:sheathe', k: K(`0|sp:0 ch:0 hd:0 ha:0;.21|sp:.01 ch:0,-.06 hd:.02,.04;.26|haL:.24 haR:-.24;.3|ch:0,-.08 uaL:-1.7,-.45,.1 faL:-.9 uaR:-.9,-.3,.25 faR:-1.3;.43|sp:.03 ch:.01,-.01 hd:.06,.12;.47|haL:-.08 haR:.08;.55|sp:.05 ch:.04,.1 uaL:-1.5,-.45,.1 faL:-.9 uaR:-1.6,-.3,.3 faR:-1.2;.64|sp:.08 ch:.06,.17 hd:.09,.18;.68|haL:-.24 haR:.24;.85|sp:.12 ch:.1,.3 hd:.1,.2 uaL:0 faL:0 ha:0 uaR:-2.8,.3,.4 faR:-2.05;.99|sp:.1 ch:.07,.24 hd:.08,.15;1.01|haL:.24 haR:-.24;1.05|ch:.05,.2 uaR:-2.6,.3,.38 faR:-1.9;1.13|sp:.05 ch:.04,.15 hd:.04,.07;1.15|haL:-.08 haR:.08;1.26|sp:.02 ch:.01,.05 hd:.01,.02;1.29|haL:-.24 haR:.24;1.4|sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) },
  // Arme d'hast sanglée au dos : la droite décroche la hampe par-dessus l'épaule, la gauche la rattrape devant
  draw_pole: { d: 1.05, ev: '.4:draw', k: K(`0|sp:0 ch:0 hd:0 ha:0;.1|sp:-.01 ch:0,.08 hd:0,.13;.12|haL:.24 haR:-.24;.2|sp:-.02 ch:0,.2 hd:0,.2;.22|haL:-.08 uaR:-2.35,.3,.3 faR:-2.2 haR:.08;.3|sp:-.03 ch:0,.25 hd:0,.19;.32|haL:-.24 haR:.24;.4|sp:-.04 ch:0,.26 hd:0,.18 uaL:0 faL:0 ha:0 uaR:-2.5,.3,.32 faR:-2.1;.56|sp:.02 ch:0,.04 hd:0,.11;.6|haL:.24 haR:-.24;.68|sp:.05 ch:0,-.12 uaL:-1.25,-.45,.05 faL:-.7 uaR:-1.5,-.25,.3 faR:-1;.73|sp:.05 ch:0,-.11 hd:0,.05;.76|haL:-.08 haR:.08;.88|ch:0,-.05 uaL:-1.15,-.3,.05 faL:-.6 uaR:-.6,-.3,.2 faR:-1.2;.89|sp:.02 hd:0,.01;.92|haL:-.24 haR:.24;1.05|sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) },
  sheathe_pole: { d: 1.15, ev: '.7:sheathe', k: K(`0|sp:0 ch:0 hd:0 ha:0;.18|sp:.02 ch:0,-.04 hd:0,.05;.21|haL:.24 haR:-.24;.22|ch:0,-.05 uaL:-1.15,-.3,.05 faL:-.6 uaR:-.6,-.3,.2 faR:-1.2;.35|sp:.05 ch:0,-.1 hd:0,.12;.39|haL:-.08 haR:.08;.45|sp:.05 ch:0,-.12 uaL:-1.25,-.45,.05 faL:-.7 uaR:-1.5,-.25,.3 faR:-1;.52|sp:.03 ch:0,-.06 hd:0,.18;.56|haL:-.24 haR:.24;.58|ch:0,.05 uaL:-.7,-.25,.05 faL:-.5 uaR:-2.2,0,.5 faR:-1.4;.7|sp:-.04 ch:0,.26 hd:0,.2 uaL:0 faL:0 ha:0 uaR:-2.5,.3,.32 faR:-2.1;.81|sp:-.03 ch:0,.22 hd:0,.15;.84|haL:.24 haR:-.24;.88|uaR:-2.3,.3,.3 faR:-1.9;.93|sp:-.02 ch:0,.13 hd:0,.06;.95|haL:-.08 haR:.08;1.04|sp:-.01 ch:0,.04 hd:0,.01;1.06|haL:-.24 haR:.24;1.15|sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) },
  // Torche : on la baisse, on la souffle, on la remet à la ceinture
  stow_torch: { d: 1.1, ev: '.45:sheathe', k: K(`0|sp:0 ch:0 hd:0 ha:0;.11|sp:0 ch:.02 hd:.13,-.06;.14|haL:.24 haR:-.24;.23|sp:0 ch:.05 hd:.27,-.1;.25|haL:-.08 haR:.08;.25|uaR:-1.1,-.3,.15 faR:-1.5;.34|sp:0 ch:.08 hd:.3,-.1;.36|haL:-.24 haR:.24;.45|sp:0 ch:.1 hd:.3,-.1 ha:0 uaR:-1.05,-.3,.15 faR:-1.55;.61|sp:0 ch:.06,-.04 hd:.26,-.04;.65|haL:.24 haR:-.24;.78|sp:0 ch:0,-.1 hd:.18;.8|uaR:.15,.1,.25 faR:-.9;.81|haL:-.08 haR:.08;.94|sp:0 ch:0,-.06 hd:.06;.97|haL:-.24 haR:.24;1.1|sp:0 ch:0 hd:0 ua:0 fa:0 ha:0`) }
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
