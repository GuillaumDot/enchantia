// www/src/talk_body.js — La bonne distance entre deux qui se parlent (rendu ; body_focus.chatLook l'appelle). Debout et arrêtés, chacun
// fait au plus un petit pas vers l'autre (ou recule) pour se tenir à 1,1-1,4 m (tirés de la paire, pas de la phrase : personne ne va et
// vient), 1 m entre proches, 1,7 m entre rivaux, jamais moins que leurs deux rayons ; les corps s'ouvrent en V de 25 à 35° (body_focus :
// open), les yeux restent l'un sur l'autre. Le pas est une place tenue (u.spot marqué talk : loco.js), sans retour à la case après
// l'échange : elle se rend quand la case simulée change, ou dès qu'un siège, une paroi, un combat tient le corps.
import './react_fx.js';
import { chatLook } from './body_focus.js';
import { bodyRadius } from './body_col.js';
import { hash2D } from './state.js';

export const TALKB = Object.freeze({ near: [1.1, 1.4], warm: 1, cold: 1.7, gap: 0.15, held: 0.35, step: 0.6, open: [0.22, 0.3], air: 0.1 }); // held : écart toléré une fois placés ; air : jeu entre les deux corps (m)
const LOW = /^(sit_|sleep|lie_|kneel|crouch|beg|mourn|pray|rest|mend)/, clamp = (v) => Math.max(-TALKB.step, Math.min(TALKB.step, v));
const placed = (u) => !!(u.spot && u.spot.talk);
const free = (u) => !(u.spd > 0.2) && !u.lift && !u.seat && !u.lnP && !u.tote && !u.faceLock && !u.fight && !u.off && !LOW.test(u.act || '') && (!u.spot || u.spot.talk);
const away = (m) => { const v = m.userData.mv; return !!v && v.tx !== undefined && Math.hypot(v.tx - m.position.x + (v.cx || 0) + (v.qx || 0), v.tz - m.position.z + (v.cz || 0) + (v.qz || 0)) > 0.3; }; // encore en route vers sa case : il la rejoint d'abord

function put(m, dx, dz) { // sa place de causerie, à 0,6 m au plus de l'endroit où il se tenait
  const u = m.userData, v = u.mv || {}, o = u.spot, x = m.position.x - (v.cx || 0), z = m.position.z - (v.cz || 0), ox = o ? o.ox : x, oz = o ? o.oz : z;
  const sx = ox + clamp(x + dx - ox), sz = oz + clamp(z + dz - oz); u.spot = { x: sx, z: sz, hx: sx, hz: sz, ox, oz, talk: 1 }; // hx, hz : input_move y mesure le retard du héros
}

// A parle à B (tone : '', 'warm', 'cold') : les remet à bonne distance, rend l'ouverture (rad) de A (B : l'opposé).
export function standOff(A, B, tone) {
  const a = A.userData, b = B.userData; if (!a.rig || !b.rig || a.beast || b.beast) return 0;
  const ia = a.entityId | 0, ib = b.entityId | 0, h = hash2D(Math.min(ia, ib), Math.max(ia, ib), 0x7B0) >>> 0;
  const op = (TALKB.open[0] + ((h >>> 4) % 100) / 100 * (TALKB.open[1] - TALKB.open[0])) * ((h & 1) === (ia < ib ? 1 : 0) ? 1 : -1); // le même V, qui que ce soit qui parle
  if (!free(a) || !free(b) || away(A) || away(B)) return op;
  const dx = B.position.x - A.position.x, dz = B.position.z - A.position.z, d = Math.hypot(dx, dz); if (d < 0.05 || d > 3.2) return op;
  const want = Math.max(bodyRadius.fromMesh(A) + bodyRadius.fromMesh(B) + TALKB.air, tone === 'warm' ? TALKB.warm : tone === 'cold' ? TALKB.cold : TALKB.near[0] + ((h >>> 9) % 100) / 100 * (TALKB.near[1] - TALKB.near[0]));
  const e = d - want; if (Math.abs(e) < (placed(a) && placed(b) ? TALKB.held : TALKB.gap)) return op;
  const k = e / 2 / d; put(A, dx * k, dz * k); put(B, -dx * k, -dz * k); // chacun la moitié du chemin
  return op;
}
chatLook.stand = standOff;
