// www/src/sf_height.js — Le Souffle, 16 : la hauteur (pur, 0 DOM/Three). Qui se bat plus haut touche mieux ; qui est poussé au bord d'une
// pente raide dévale jusqu'où elle s'adoucit, et se blesse d'autant ; un rempart se défend d'en haut, et l'on en tombe par-dessus le parapet.
// Les gestes d'avant (pousser, coup de masse qui repousse) passent tous par ici : rien à apprendre de plus.
//   highOver(s, i, t)  mètres dont i domine t (relief + rempart)     tumble(s, t, x, y, by)  la dégringolade ; rend les mètres tombés
//   branchements : shoveInto.drop, preview (combat.js, combat_env.js : highOver.of), reach.apart (combat.js)
import { getNpc, setNpc } from './state.js';
import { slopeAt } from './relief.js';
import { upOf, liftOf, goDown } from './ward_wall.js';
import { fallFrom } from './climb.js';
import { stun } from './combat_body.js';
import { shoveInto, reach, envMods } from './combat_env.js';
import { occupantAt } from './collide.js';

const A = {}, B = {};
export const HIGH = Object.freeze({ over: 0.9, far: 1.6, drop: 1.1, on: 0.5, roll: 4, wall: 1.5, bump: 0.6 }); // m qui comptent au contact, au tir ; bord d'où l'on tombe ; pente où l'on roule encore ; cases au plus ; écart rempart / sol hors d'atteinte ; élan de la poussée, en m
export function highOver(s, i, t) { const a = getNpc(s, i, A), d = getNpc(s, t, B); return slopeAt.rise(s.grid, d.gridX, d.gridY, a.gridX, a.gridY) + (s.wd ? liftOf(s, i) - liftOf(s, t) : 0); }
envMods.high = highOver.of = (s, i, t, far) => highOver(s, i, t) >= (far ? HIGH.far : HIGH.over);

// Poussé de (n) vers (x, y) : le vide ? (shoveInto, case libre seulement ; du haut d'un rempart, toujours)
shoveInto.drop = (s, n, x, y, t) => (s.wd && upOf(s, t) !== undefined ? 2 : slopeAt.rise(s.grid, n.gridX, n.gridY, x, y) <= -HIGH.drop ? 1 : 0);
reach.apart = (s, i, t, w) => !w.ammo && !!s.wd && Math.abs(liftOf(s, i) - liftOf(s, t)) > HIGH.wall; // la lame ne monte pas au rempart

export function tumble(s, t, x, y, by = -1) {
  const n = getNpc(s, t, B), dx = Math.sign(x - n.gridX), dy = Math.sign(y - n.gridY); let px = n.gridX, py = n.gridY, h = 0; const e0 = s.events.length;
  if (s.wd && upOf(s, t) !== undefined) { h = liftOf(s, t); goDown(s, t, true); }
  else {
    for (let k = 0; k < HIGH.roll; k++) { const qx = px + dx, qy = py + dy, r = -slopeAt.rise(s.grid, px, py, qx, qy); if (r < (k ? HIGH.on : HIGH.drop) || (s.blocked && s.blocked(qx, qy, t)) || occupantAt(s, qx, qy, t) >= 0) break; px = qx; py = qy; h += r; }
    if (h > 0) setNpc(s, t, { gridX: px, gridY: py, actionAnim: 3 });
  }
  if (!(h > 0)) return 0; stun(s, t, 3); fallFrom(s, t, h + HIGH.bump, 'shove'); for (let k = e0; k < s.events.length; k++) { const e = s.events[k]; if ((e.t === 'death' || e.t === 'down') && e.idx === t) { e.by = by; if (e.t === 'down' && s.combat.downBy) s.combat.downBy[t] = by; } } return h; // qui l'a poussé en répond
}
shoveInto.tumble = tumble;
