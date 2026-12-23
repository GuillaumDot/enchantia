// www/src/stance.js — Se baisser, se coucher, se relever (pur, 0 DOM ni aléa) : la seule voie par laquelle un être qui n'est ni le héros ni sa
// recrue change de posture de lui-même. Qui se baisse a une raison (il guette une proie, il se cache d'un loup, il joue, il vole) et une
// échéance : passé l'heure, ou si le combat, la fuite, le sommeil, une charge le tiennent debout, il se relève. La posture est celle du
// héros (octet du tampon : 0 debout, 1 accroupi, 2 couché) : les mêmes règles de vue et de bruit s'y appliquent (perceive.js), le même
// corps la joue (anim_flow.js), le même pas ralenti. Les recrues suivent leur chef (squad_sense.js) : on n'y touche pas ici.
// Transitoire : s.wt.stn (Map être -> { p, t, why }) ; une posture relue d'une sauvegarde sans raison est effacée au balayage.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { transientOf } from './climate.js';
import { standsFor } from './squad_sense.js';
import { heroSees } from './stealth.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {};
// slow : un pas accroupi, un pas en rampant, en pas debout ; sweep : pas entre deux balayages ; why : ce qui se fait au grand jour, sans se cacher du héros
export const STANCE = Object.freeze({ slow: [1, 1.6, 3], sweep: 100, open: Object.freeze({ hunt: 1, fear: 1, play: 1, work: 1, duck: 1 }) });
const map = (s) => { const T = transientOf(s); return T.stn || (T.stn = new Map()); };

// Ce qui l'empêche de se baisser : '' si rien.
export function upright(s, i, n = getNpc(s, i, N)) {
  const e = s.ext[i] || {}; if (i === s.playerIdx || e.follow || e.tamed) return 'squad';
  if ((n.bitFlags & (FL.ALIVE | FL.DEAD)) !== FL.ALIVE || n.bitFlags & FL.PRISON) return 'gone';
  if (e.cart !== undefined || e.ride || (s.wd && s.wd.up && s.wd.up[i] !== undefined)) return 'busy'; // en selle, aux rênes, sur le rempart
  return standsFor(s, i, n);
}

// i prend la posture p (1 accroupi, 2 couché) pour `ticks` pas, pour la raison why. Rappeler la même raison prolonge. Vrai s'il est baissé.
export function stoop(s, i, p, ticks = 50, why = 'duck') {
  const n = getNpc(s, i, N); if (upright(s, i, n)) { rise(s, i); return false; }
  const W = map(s), o = W.get(i);
  if ((n.posture | 0) % 3 === 0 && !STANCE.open[why]) heroSees.keep(s, i); // le héros le regardait : il ne disparaît pas parce qu'il se baisse
  if (o) { o.p = p; o.t = s.tick + ticks; o.why = why; } else W.set(i, { p, t: s.tick + ticks, why });
  if ((n.posture | 0) % 3 !== p) { setNpc(s, i, { posture: p }); s.events.push({ t: 'stoop', idx: i, p, why, tick: s.tick }); }
  return true;
}
// Debout. Vrai s'il était baissé.
export function rise(s, i) {
  const W = s.wt && s.wt.stn, was = stoopWhy(s, i); if (W) W.delete(i);
  if (!((getNpc(s, i, M).posture | 0) % 3)) return false;
  setNpc(s, i, { posture: 0 }); s.events.push({ t: 'stoop', idx: i, p: 0, why: '', was, tick: s.tick }); return true;
}
// Pourquoi i est baissé (raison), '' sinon. .of : la fiche { p, t, why }.
export function stoopWhy(s, i) { const o = s.wt && s.wt.stn && s.wt.stn.get(i); return o ? o.why : ''; }
// Se cache-t-il au grand jour (un chasseur, un enfant qui joue, un passant qui a peur) ? Le héros le voit alors comme tout le monde.
stoopWhy.open = (s, i) => !!STANCE.open[stoopWhy(s, i)];
// De combien son pas est ralenti (routines, npc_routine.js ; rendu, life_anim.js).
export const slowOf = (n) => STANCE.slow[(n.posture | 0) % 3];

// À chaque pas (sneak_life.js) : ceux dont la raison a passé, ou que quelque chose relève. De loin en loin, les postures sans raison.
export function stepStance(s) {
  const W = s.wt && s.wt.stn; let k = 0;
  if (W && W.size) for (const [i, o] of W) if (o.t <= s.tick || upright(s, i)) { rise(s, i); k++; }
  if (s.tick % STANCE.sweep) return k;
  for (let i = 0, b = 13; i < s.npcCount; i++, b += 64) {
    if (!(s.dv.getUint8(b) % 3) || i === s.playerIdx || (W && W.has(i))) continue;
    const e = s.ext[i], n = getNpc(s, i, N); if ((e && e.follow) || !(n.bitFlags & FL.ALIVE)) continue; // la recrue, le mort
    setNpc(s, i, { posture: 0 }); k++;
  }
  return k;
}
