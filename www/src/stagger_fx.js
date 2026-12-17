// www/src/stagger_fx.js — Tituber à vrais pas (rendu) : un coup lourd, une bousculade, un « stagger » du cœur déséquilibrent le
// corps ; il fait 1 à 3 pas loin du coup, chacun plus court (hit_read.stepsOf / stepAt), face à l'adversaire, puis revient sur sa
// case. Les pas ne sont pas joués par un clip : le but de la marche est décalé (u.stg = [dx, dz, vitesse], lu par loco.js), le corps
// s'y porte à vitesse réelle, et l'allure (anim_flow) cale ses pas sur cette vitesse, à l'envers s'il recule : aucune glissade. Le
// clip de réaction garde le haut du corps et laisse les jambes à l'allure (entrée « nolo »).
// Repoussé d'une case (combat_blow « back ») : même chose sans décalage, la case a changé ; il y recule à pas comptés, face au coup.
import { HIT, stepsOf, stepAt } from './hit_read.js';

const ST = new Map(), REACT = /^(stagger_|hit_|flinch|parry|block|dodge|disarm|stumble)/;
export const STAGGER = { on: 1, back: 2.4, vmax: 3.2, ret: 1.3, hold: 0.25, max: 3 };

function legsFree(m) { // le clip de réaction en cours rend les jambes à l'allure
  const F = m.userData.rig && m.userData.rig.flow, a = F && F.act;
  if (a && !a.out && !a.then && REACT.test(a.D.name)) a.nolo = true;
}
const ok = (m) => !!(m && m.parent !== null && m.userData.rig && m.userData.rig.flow && !m.userData.beast);

// m titube dans la direction (wx, wz) du monde ; k : 0 léger, 1 lourd, 2 renversant ; o.back : repoussé d'une case ; o.n : pas imposés.
export function stagger(m, wx, wz, k = 1, o = {}) {
  if (!STAGGER.on || !ok(m)) return null;
  const u = m.userData, L = Math.hypot(wx, wz); if (!(L > 1e-6)) return null;
  const n = o.n || stepsOf(k, u.tire || 0), g = ST.get(m) || { m };
  g.x = wx / L; g.z = wz / L; g.n = n; g.k = k | 0; g.t = 0; g.T = n * HIT.stepT; g.mode = o.back ? 'back' : 'step'; ST.set(m, g);
  const s = (u.stg = u.stgB || (u.stgB = [0, 0, 0])); s[0] = s[1] = 0; s[2] = o.back ? STAGGER.back : STAGGER.vmax;
  if (o.back && u.mv) { u.mv.vx = g.x * STAGGER.back; u.mv.vz = g.z * STAGGER.back; } // l'élan du coup : il part tout de suite
  legsFree(m); return g;
}
// m titube loin de l'être a (ou en arrière s'il n'y a personne).
stagger.from = (m, a, k, o) => {
  if (!ok(m)) return null;
  const dx = a ? m.position.x - a.position.x : -Math.sin(m.rotation.y), dz = a ? m.position.z - a.position.z : -Math.cos(m.rotation.y);
  return stagger(m, dx, dz, k, o);
};
stagger.active = (m) => ST.has(m);

function end(m) { const u = m.userData; if (u.stg === u.stgB) u.stg = null; ST.delete(m); }

// Chaque image (fight_fx.stepFight).
export function stepStagger(dt) {
  if (!ST.size) return;
  for (const [m, g] of ST) {
    const u = m.userData; g.t += dt;
    if (m.parent === null || u.stg !== u.stgB || g.t > STAGGER.max + g.T) { end(m); continue; }
    if (g.t < 0.2) legsFree(m); // la réaction part parfois juste après nous (fx_router) : ses jambes aussi
    if (g.mode === 'step') {
      const d = stepAt(g.t, g.n, g.k); u.stg[0] = g.x * d; u.stg[1] = g.z * d;
      if (g.t > g.T + STAGGER.hold) { g.mode = 'ret'; g.t = 0; }
    } else if (g.mode === 'back') { if ((g.t > 0.6 && (u.spd || 0) < 0.1) || g.t > 2.2) end(m); }
    else { u.stg[0] = u.stg[1] = 0; u.stg[2] = STAGGER.ret; if ((g.t > 0.35 && (u.spd || 0) < 0.08) || g.t > 2.5) end(m); } // retour sur sa case, toujours face au coup
  }
}
