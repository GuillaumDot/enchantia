// www/src/lgd_fight.js — Une bête légendaire au combat (pur, 0 DOM/Three/aléa : hachage de la graine). Ses PV, ses crocs, sa taille et son
// sang-froid viennent de sa fiche (lgd_data) là où ces règles vivent déjà (combat_body, body_col, relations, fight_ai, beast_mood) ; ici, ce
// qu'elle est seule à faire : son coup repousse (sanglier, aurochs, élan, troll), les siens accourent à son cri (loup, rat, goule), et sa
// dépouille se garde (butcherCarcass.more, posé par survival.js).
import { getNpc, setNpc, hash2D } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { shoveInto } from './combat_env.js';
import { stun } from './combat_body.js';
import { afterBlow } from './combat_blow.js';
import { draft } from './relations.js';
import { venomOf } from './fauna.js';
import { lgdSheet, lgdTrophy, lgdVenom } from './lgd_data.js';

const FL = MATH_CAPS.FLAGS, A = {}, D = {}, M = {};
export const LGDF = Object.freeze({ call: 22, calls: 2 }); // d'où accourent les siens (cases) ; combien à chaque cri

// Les siens accourent : jusqu'à LGDF.calls membres de son groupe entrent dans le combat. -> combien
export function rally(s, i) {
  const e = s.ext[i], a = getNpc(s, i, A), x = a.gridX, y = a.gridY, L = []; if (!e || e.grp === undefined || !s.combat) return 0;
  for (let j = 0; j < s.npcCount; j++) {
    const q = s.ext[j]; if (!q || q.grp !== e.grp || j === i) continue;
    const m = getNpc(s, j, M), d = Math.max(Math.abs(m.gridX - x), Math.abs(m.gridY - y)); if (m.bitFlags & FL.ALIVE && !(m.bitFlags & FL.COMBAT) && (m.stage | 0) >= 1 && d <= LGDF.call) L.push([d, j]);
  }
  L.sort((p, q) => p[0] - q[0] || p[1] - q[1]); let k = 0;
  for (const [, j] of L.slice(0, LGDF.calls)) if (draft(s, j) >= 0) k++;
  if (k) s.events.push({ t: 'lgd', k: 'call', idx: i, sp: lgdSheet.kind(a, e), n: k, tick: s.tick });
  return k;
}

// Après un coup au but de a sur t (combat_blow.afterBlow) : il repousse, il appelle.
export function lgdBlow(s, a, t, ev) {
  const e = s.ext[a]; if (!e || !e.lgd) return 0; const T = lgdSheet(getNpc(s, a, A), e); if (!T) return 0; let k = 0;
  for (; k < T.push && !ev.ko; k++) {
    const to = shoveInto(s, getNpc(s, a, A), getNpc(s, t, D), t);
    if (to.into === 'drop') { shoveInto.tumble(s, t, to.x, to.y, a); ev.back = (ev.back | 0) + 1; break; } // il l'envoie dévaler la pente (sf_height.js)
    if (to.into) { stun(s, t, 1); if (to.into === 'wall') ev.wall = 1; break; } // il s'écrase contre l'obstacle
    setNpc(s, t, { gridX: to.x, gridY: to.y }); ev.back = (ev.back | 0) + 1;
  }
  const c = s.combat; if (T.call && c && (c.lgdR ?? -9) < c.round - 1 && (hash2D(a, c.round, s.seed ^ 0xca11) >>> 0) % 3 === 0) { c.lgdR = c.round; rally(s, a); }
  return k;
}

// Dépecer une bête légendaire : sa dépouille au sac de a, une seule. d : l'état de la carcasse.
export function lgdYield(s, a, d, loot, e) {
  const T = lgdSheet(d, s.ext[d.entityId - 1]); if (!T) return 0;
  const k = lgdTrophy(lgdSheet.kind(d, s.ext[d.entityId - 1])); loot[k] = 1; e.inv[k] = (e.inv[k] | 0) + 1; delete s.ext[d.entityId - 1].lgd;
  return 1;
}
export function installLgdFight() { afterBlow.more = lgdBlow; venomOf.more = lgdVenom; }
