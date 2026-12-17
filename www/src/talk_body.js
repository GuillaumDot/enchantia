// www/src/talk_body.js — La bonne distance entre deux qui se parlent (rendu ; body_focus.chatLook l'appelle). Debout et arrêtés, chacun
// fait au plus un petit pas vers l'autre (ou recule) pour se tenir à 1,1-1,4 m (tirés de la paire), 1 m entre proches, 1,7 m entre
// rivaux ; les corps s'ouvrent en V de 25 à 35° (body_focus : open), les yeux restent l'un sur l'autre. Le pas est un vrai déplacement
// (loco suit u.off) ; le décalage s'efface après l'échange ou dès qu'il repart.
import './react_fx.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { chatLook } from './body_focus.js';

export const TALKB = Object.freeze({ near: [1.1, 1.4], warm: 1, cold: 1.7, gap: 0.15, step: 0.6, open: [0.22, 0.3], hold: 6 });
const LOW = /^(sit_|sleep|lie_|kneel|crouch|beg|mourn|pray|rest|mend)/;
const free = (u) => !(u.spd > 0.2) && !u.lift && !u.faceLock && !u.fight && !LOW.test(u.act || '') && (!u.off || u.off.talk);

function put(u, dx, dz) { // décalage du corps par rapport à sa case, marqué « talk » (gfx_tote et climb_fx ont le leur)
  if (!u.off) u.off = Object.assign([0, 0], { talk: 1 });
  u.off[0] = Math.max(-TALKB.step, Math.min(TALKB.step, u.off[0] + dx)); u.off[1] = Math.max(-TALKB.step, Math.min(TALKB.step, u.off[1] + dz)); u.pxT = TALKB.hold;
}

// A parle à B (tone : '', 'warm', 'cold' ; h : graine de la phrase) : les remet à bonne distance, rend l'ouverture (rad) de A (B : l'opposé).
export function standOff(A, B, tone, h = 0) {
  const a = A.userData, b = B.userData; if (!a.rig || !b.rig || a.beast || b.beast) return 0;
  const op = (TALKB.open[0] + ((h >>> 4) % 100) / 100 * (TALKB.open[1] - TALKB.open[0])) * (h & 1 ? 1 : -1);
  if (!free(a) || !free(b)) return op;
  const dx = B.position.x - A.position.x, dz = B.position.z - A.position.z, d = Math.hypot(dx, dz); if (d < 0.05 || d > 3.2) return op;
  const want = tone === 'warm' ? TALKB.warm : tone === 'cold' ? TALKB.cold : TALKB.near[0] + ((h >>> 9) % 100) / 100 * (TALKB.near[1] - TALKB.near[0]);
  const e = d - want; if (Math.abs(e) < TALKB.gap) return op;
  const k = e / 2 / d; put(a, dx * k, dz * k); put(b, -dx * k, -dz * k); // chacun la moitié du chemin
  return op;
}
chatLook.stand = standOff;

// Une image (rigPost) : le décalage de conversation s'efface après l'échange, ou dès qu'il marche ailleurs.
function post(R, L, u, dt) {
  const o = u.off; if (!o || !o.talk) return;
  if ((u.pxT = (u.pxT || 0) - dt) <= 0 || u.spd > 0.9 || u.fight) u.off = null;
}

const last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt); };
