// www/src/phys_act.js — Les gestes de contact faits par le corps, sans clip (phys_body.INTENTS) : ramasser, poser, donner, prendre,
// frapper à une porte, caresser une bête, lui tendre à manger, puiser de l'eau. Le geste garde le tempo et les événements du clip qu'il
// remplace (anim_lib.libInfo, clip_foley.foleyEv : l'objet quitte le sol au même instant, les mêmes sons tombent) ; le reste vient du
// corps : la main va sur le vrai point (u.reach posé par anim_live, ou devant soi), le bassin descend et le buste se penche juste
// assez pour l'atteindre (phys_body.reachPose), les yeux y vont d'abord (body_focus.holdLook). R.play de chaque humain riggé passe
// par ici quand le corps physique tient le corps (phys_rig.js) ; sinon le clip joue, comme avant.
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { libInfo } from './anim_lib.js';
import { foleyEv } from './clip_foley.js';
import { holdLook } from './body_focus.js';
import { PHYS, INTENTS, reachPose } from './phys_body.js';

const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const OUT = { hand: 'R', T: new THREE.Vector3(), w: 0, bend: 0, drop: 0, twist: 0, open: 0, two: false };

// À la place du clip « name » : rend une entrée de geste (lue comme celle d'anim_flow : D.name, D.d, rate) ou null (le clip joue).
export function physPlay(R, mesh, name) {
  const S = INTENTS[name], ph = R.phys, u = mesh.userData;
  if (!S || !PHYS.on || !ph || !ph.ok || ph.w.lo < 0.9 || ph.w.ar < 0.5 || u.hold) return null;
  const I = libInfo(name), d = I ? I.d : 1.2, raw = I && I.ev.length ? I.ev : [[d * 0.45, 'touch']], ev = foleyEv(raw, name, false) || raw;
  const D = { name, d };
  u.pint = { n: name, S, t: 0, d, ev: ev.slice().sort((a, b) => a[0] - b[0]), k: 0, a: Math.max(0.2, raw[0][0]), h: raw[raw.length - 1][0], p: null, pose: [0, 0, 0], hand: S.hand, e: { D } };
  return { D, t: 0, dirn: 1, rate: 1, w: 1, phys: true };
}
// R.play passe d'abord par le corps physique (une seule fois par corps).
export function wrapPlay(R) { if (R.physPlay) return; const p0 = R.play; R.play = (m, n, d, o) => physPlay(R, m, n) || p0(m, n, d, o); R.physPlay = true; }

function fire(q, mesh, all) { // événements du clip remplacé, à leur instant (tous d'un coup si le geste est coupé : rien de ce qu'il devait faire n'est perdu)
  while (q.k < q.ev.length && (all || q.t >= q.ev[q.k][0])) { const n = q.ev[q.k++][1]; if (ANIM_HOOKS.clipEvent) ANIM_HOOKS.clipEvent(n, q.e, mesh); }
}
export function intentDrop(u, mesh) { const q = u.pint; if (!q) return; u.pint = null; fire(q, mesh, true); }

// Une image du geste : où va la main (OUT.T), à quel point (w), ce que fait le corps (bassin baissé, buste penché et tourné vers la
// cible). D : mesures du corps (phys_rig : hanche, buste, bras) ; gy : sol sous le corps. null : pas de geste.
export function intentStep(u, mesh, D, gy, dt) {
  const q = u.pint; if (!q) return null;
  const p = mesh.position, yaw = mesh.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
  if (!q.p) {
    const r = u.reach; q.p = new THREE.Vector3();
    if (r && r.p) { q.p.copy(r.p); if (r.hand && q.hand !== '2') q.hand = r.hand; u.reach = null; } // la cible posée par anim_live (reachFor) : c'est le corps qui y va
    else q.p.set(p.x + fx * q.S.d, gy + q.S.y, p.z + fz * q.S.d);
    if (q.p.y < gy + 0.04) q.p.y = gy + 0.04; // ce qui est par terre se prend au-dessus du sol
    holdLook(mesh, { x: q.p.x, z: q.p.z, h: q.p.y - p.y, sec: q.d * 0.9, pri: 1 });
    reachPose(q.p.y - gy, Math.max(0.15, Math.hypot(q.p.x - p.x, q.p.z - p.z) - 0.05), D.hipH, D.torso, D.arm, u.rig && u.rig.phys ? u.rig.phys.P : null, q.pose);
  }
  q.t += dt; fire(q, mesh, false);
  const a = q.a, hEnd = Math.min(q.d - 0.2, q.h + 0.12), out = Math.max(0.2, q.d - hEnd);
  const wH = q.t < a ? sm(q.t / a) : q.t < hEnd ? 1 : 1 - sm((q.t - hEnd) / out), wB = q.t < a * 0.8 ? sm(q.t / (a * 0.8)) : q.t < hEnd ? 1 : 1 - sm((q.t - hEnd) / (out * 1.1));
  if (q.t >= q.d) { u.pint = null; fire(q, mesh, true); return null; }
  const o = OUT; o.hand = q.hand; o.two = q.hand === '2'; o.w = wH; o.open = q.S.open || 0; o.T.copy(q.p);
  if (q.S.tap) { let k = 0; for (const e of q.ev) k = Math.max(k, Math.exp(-(((q.t - e[0]) / 0.07) ** 2))); const bx = p.x - q.p.x, bz = p.z - q.p.z, bl = Math.hypot(bx, bz) || 1; o.T.x += (bx / bl) * 0.08 * (1 - k); o.T.z += (bz / bl) * 0.08 * (1 - k); } // petits coups : la main revient frapper à chaque événement
  if (q.S.rub && q.t > a) { const r = Math.sin((q.t - a) * Math.PI * 2.4) * q.S.rub; o.T.x += fz * r; o.T.z -= fx * r; } // la main va et vient sur le dos de la bête
  o.drop = q.pose[0] * wB; o.bend = q.pose[1] * wB;
  o.twist = Math.max(-0.7, Math.min(0.7, wrap(Math.atan2(q.p.x - p.x, q.p.z - p.z) - yaw))) * wB * 0.6;
  return o;
}
