// www/src/manhunt.js — La chasse à l'homme du bourg lésé (pur, 0 DOM/Three/aléa). Le bourg ne sait pas où est le héros : il sait où on l'a
// vu, si quelqu'un est venu le lui dire (wanted.js fait naître la nouvelle « vu à … », tid_carry.js l'apporte). Une fois par jour, deux gardes
// partent vers le dernier lieu signalé : le jour même si c'est proche, le lendemain si c'est loin ; un signalement de plus de trois jours ne
// vaut plus rien. Là-bas ils fouillent : s'il y est encore, la traque commence (ils hèlent avant de frapper, justice.js) ; sinon ils rentrent
// bredouilles. Personne ne l'a signalé : personne ne vient. Sans registre des nouvelles (tests unitaires, vieux mondes) : ils surgissent près de lui.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { soc, placeById } from './repute.js';
import { newsAt } from './tidings.js';
import { LAW, wantedLevel, stepJustice } from './justice.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const HUNT = Object.freeze({ near: 60, old: 3, find: 25, ring: 15 });
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const isGuard = (s, i, n) => ((((s.ext[i] || {}).cls) ?? n.primaryDisc) & 7) === 0 && n.faction === 1 && (n.ageLife & 7) >= 3;

// Le dernier endroit où le bourg tn sait qu'on a vu le héros : { t, d } ou null.
export function lastSeen(s, tn) { let b = null; for (const x of newsAt(s, tn)) if (x.t.k === 'seen' && (!b || x.t.d > b.t.d || (x.t.d === b.t.d && x.t.i > b.t.i))) b = x; return b; }

export function stepManhunt(s) {
  const S = soc(s), p = getNpc(s, s.playerIdx, P);
  if (S.jail || s.combat || p.bountyOrDebt < LAW.hunt || wantedLevel(s) < 3 || (S.hunt | 0) === s.day) return 0;
  let tn = -1; for (const k in S.law) if (S.law[k][0] >= 3 && S.law[k][1] > 0) { tn = +k; break; }
  const t = placeById(tn); if (!t) return 0;
  let tx = p.gridX, ty = p.gridY, sn = null;
  if (s.w && s.w.nv) {
    sn = lastSeen(s, tn); if (!sn || sn.t.i === (S.hs | 0) || s.day - sn.t.d > HUNT.old) return 0; // personne ne leur a dit où chercher, ou c'est déjà fouillé
    if (s.day < sn.d + (Math.hypot(sn.t.x - t.x, sn.t.y - t.y) > HUNT.near ? 1 : 0)) return 0; // le temps d'y aller
    tx = sn.t.x; ty = sn.t.y;
  }
  const there = cheb(p, tx, ty) <= HUNT.find, ang = Math.atan2(t.y - ty, t.x - tx); let k = 0;
  for (let i = 0; i < s.npcCount && k < LAW.posse; i++) {
    const n = getNpc(s, i, N), e = s.ext[i];
    if (!e || e.town !== tn || !isGuard(s, i, n) || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.COMBAT || cheb(n, tx, ty) < 20) continue;
    const c = stepJustice.freeNear(s, Math.round(tx + Math.cos(ang + k * 0.5) * HUNT.ring), Math.round(ty + Math.sin(ang + k * 0.5) * HUNT.ring));
    setNpc(s, i, { gridX: c[0], gridY: c[1], bitFlags: n.bitFlags & ~(FL.ASLEEP | FL.FLEE) }); if (there) stepJustice.chase(s, i); k++;
  }
  if (k) { S.hunt = s.day; if (sn) S.hs = sn.t.i; s.events.push({ t: 'manhunt', n: k, town: tn, x: tx, y: ty, found: there ? 1 : 0, tick: s.tick }); }
  return k;
}
