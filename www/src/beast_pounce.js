// www/src/beast_pounce.js — La chasse vue de près (rendu, retouche après beast_acts ; Euler, bornes du rig, 0 allocation). Traque : ventre
// à terre (beast_gait), et quand le chasseur se fige parce que sa proie guette (herd_run.stalkHold), une patte avant reste levée, la
// tête basse tendue vers elle. Course : à deux cases de la proie (life_anim : u.preyD), un bond d'au plus 3 m en trois temps : appel
// 0,2 s (il se ramasse), envol 0,35 s (le tronc en arc, l'avant relevé de -0,28 puis plongeant à +0,2, antérieurs lancés devant,
// postérieurs tendus), impact 0,1 s ; la proie encaisse au même instant (life_fx : morsure -> 'hit'). Mise à mort (u.killT, posé par
// life_fx quand la morsure tue) : prise au cou, secousses de tête de côté à 3 Hz pendant 1,5 s, tête basse vers la proie au sol.
// LOD : de loin (u.lodNear false) ni bond ni secousses, la translation suffit.
import './beast_acts.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { clampHip } from './beast_phase.js';
import { srcYaw } from './herd_fx.js';

export const POUNCE = Object.freeze({ call: 0.2, fly: 0.35, hit: 0.1, reach: 2, lift: 0.3, crouch: 0.08, p0: -0.28, p1: 0.2, fore: -0.6, hind: 0.5, kill: 1.5, hz: 3, shake: 0.4, bite: 0.3, paw: 0.6 });
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x) => (x > 0 && x < 1 ? Math.sin(x * Math.PI) : 0);
const TAU = Math.PI * 2;

// Phase du bond à l'instant t (s depuis l'appel) : { c : ramassé 0..1, f : envol 0..1 (-1 hors envol), i : impact 0..1 }, dans out.
export function pounceAt(t, out) {
  const P = POUNCE, t1 = P.call, t2 = t1 + P.fly, t3 = t2 + P.hit;
  out.c = t < t1 ? sm(0, t1, t) : t < t2 ? 1 - sm(t1, t1 + 0.08, t) : 0;
  out.f = t >= t1 && t < t2 ? (t - t1) / P.fly : -1;
  out.i = t >= t2 && t < t3 ? bump((t - t2) / P.hit) : 0;
  out.on = t < t3; return out;
}
const PZ = { c: 0, f: -1, i: 0, on: false };

function pounce(R, dt, mesh) {
  const u = mesh.userData, P = R.P, H = R.info.hipH, sp = P.spine || P.root, hd = P.head;
  if (!sp || u.lodNear === false) return;
  const B = R.bp || (R.bp = { t: 9, done: false, sf: 0, kt: 0 }), chase = u.mood === 'chase' && u.preyI >= 0;
  if (!chase) B.done = false;
  else if (!B.done && u.preyD <= POUNCE.reach && (u.spd || 0) > 1) { B.done = true; B.t = 0; } // un seul bond par course
  B.t += dt; pounceAt(B.t, PZ);
  if (PZ.on) {
    const c = PZ.c, f = PZ.f, arc = f >= 0 ? Math.sin(f * Math.PI) : 0, t2 = POUNCE.call + POUNCE.fly; // l'avant se relève à l'appel, plonge en vol, revient au pas de course
    const W = f >= 0 ? 1 : B.t < POUNCE.call ? c : 1 - sm(t2, t2 + POUNCE.hit, B.t), tg = f >= 0 ? POUNCE.p0 + (POUNCE.p1 - POUNCE.p0) * f : B.t < POUNCE.call ? POUNCE.p0 : POUNCE.p1;
    sp.position.y += (arc * POUNCE.lift - c * POUNCE.crouch - PZ.i * 0.05) * H; sp.rotation.x += (tg - sp.rotation.x) * W;
    for (let i = 0; i < P.legs.length; i++) {
      const l = P.legs[i]; if (!l.hip) continue; const fr = i < 2, k = f >= 0 ? bump(Math.min(1, f * 1.4)) : 0;
      l.hip.rotation.x = clampHip(l.hip.rotation.x * (1 - k) + (fr ? POUNCE.fore : POUNCE.hind) * k - (fr ? 0 : c * 0.3));
      if (l.knee) l.knee.rotation.x += (fr ? 0.3 : -0.6) * c + (fr ? 0.2 : -0.2) * k;
    }
    if (hd) hd.rotation.x += (f >= 0 ? -0.2 * arc : 0) + PZ.i * 0.25;
  }
  // traque figée : patte levée, tête tendue vers la proie
  const frozen = u.mood === 'stalk' && (u.spd || 0) < 0.15 && u.preyI >= 0 && !(u.prowlS > 0.5); // la nuit, loin d'elle, il flaire le sol (mob_life_fx.js)
  B.sf += ((frozen ? 1 : 0) - B.sf) * Math.min(1, dt * 6);
  if (B.sf > 0.01 && P.legs[0] && P.legs[0].knee) { P.legs[0].knee.rotation.x += POUNCE.paw * B.sf; P.legs[0].hip.rotation.x -= 0.15 * B.sf; if (hd) { hd.rotation.y += Math.max(-0.6, Math.min(0.6, srcYaw(mesh))) * B.sf; hd.rotation.x += 0.1 * B.sf; } }
  // mise à mort : secousses de tête à 3 Hz
  if (u.killT > 0) {
    u.killT -= dt; const e = Math.min(1, u.killT / 0.3, (POUNCE.kill - u.killT) / 0.2);
    if (hd) { hd.rotation.y += Math.sin((POUNCE.kill - u.killT) * TAU * POUNCE.hz) * POUNCE.shake * e; hd.rotation.x += POUNCE.bite * e; }
    sp.rotation.z += Math.sin((POUNCE.kill - u.killT) * TAU * POUNCE.hz + 0.6) * 0.06 * e; sp.position.y -= 0.04 * H * e;
  }
}

const last = ANIM_HOOKS.beastPost;
ANIM_HOOKS.beastPost = (R, dt, mesh) => { if (last) last(R, dt, mesh); pounce(R, dt, mesh); };
