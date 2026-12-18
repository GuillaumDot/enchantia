// www/src/fight_more.js — Le combat P2 qui se lit (rendu ; crochets posés sur fight_fx.fightLate) :
//  - feinte (jeu de jambes « feint ») : l'arme part comme un vrai coup puis se fige à 55 % de l'armé (flowPlay.cut) et revient en garde
//    en 0,2 s ; l'adversaire « mord » : il amorce sa parade 0,1 s après, l'abandonne 0,15 s plus tard, les yeux sur l'arme (près de la caméra) ;
//  - riposte : dans les 1,2 s qui suivent une parade, le coup suivant contre le même est court (revers montant, estoc, pommeau, coup de
//    bouclier, direct) et son armé part plus vite (u.stkM & 4 -> fight_read k1 1,2) ;
//  - esquive qui déplace vraiment le corps (u.lng) : pas de côté ou retrait de 0,6 m (× 1 − 0,4·fatigue ; jambe blessée × 0,5), roulade
//    de 1,2 m (dodge_roll, @l vers la gauche) une fois sur trois si l'armure est légère (≤ gambeson), la charge sous 40 %, les jambes saines
//    et la case libre ; on tient 0,5 s puis on revient sur sa case ;
//  - achever un homme à terre : un geste par famille d'arme (clips_fight2.FINISH), hit-stop lourd, les yeux sur la victime.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { flowPlay } from './anim_flow.js';
import { libInfo } from './anim_lib.js';
import { fightLate } from './fight_fx.js';
import { strikeAt } from './strike_fx.js';
import { holdLook } from './body_focus.js';
import { faceToward } from './loco.js';
import { strikeOf, famOf } from './fight_style.js';
import { armOf } from './combat_body.js';
import { armorOf } from './combat_blow.js';
import { guardOf } from './combat_guard.js';
import { loadOf } from './body.js';
import { FINISH } from './clips_fight2.js';
import { foesNear } from './fight_ring.js';

export const FMORE = Object.freeze({ feint: 0.55, back: 0.2, bite: 0.1, biteT: 0.15, rip: 1.2, step: 0.6, roll: 1.2, rollKg: 0.4, rollOdds: 3, tire: 0.4, limp: 0.5,
  inStep: 0.3, inRoll: 0.55, hold: 0.5, home: 0.9, near: 3 });
const CM = MATH_CAPS.CELL_M, N = {}, Q = [], DG = new Set(), NEAR = [], G = { s: null, M: null, t: 0 };
const PARRY = /^(parry|block)/, EVADE = /^(dodge|duck|slip|hop)/, DOWN = /^(lie_hurt|knock_down|ground_guard)$/, LIGHT = /^(none|gambeson)$/;
const RIP = { blade: 'slash_rise', dagger: 'stab', heavy: 'pommel_strike', pole: 'thrust', staff: 'staff_butt', fists: 'cross', shield: 'shield_bash' };
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const later = (t, fn) => { Q.push({ t, fn }); };
const idxOf = (m) => ((m.userData.entityId | 0) - 1);
const live = (m) => !!(m && m.parent !== null && m.userData.rig && m.userData.rig.flow && !m.userData.beast);

// Feinte : rend vrai si le geste est pris en charge (le jeu de jambes ne joue alors rien d'autre).
fightLate.onFoot = (m, i, c) => {
  const s = G.s; if (c !== 'feint' || !s) return false;
  const u = m.userData, R = u.rig, n = strikeOf(armOf(s, i).base, 0, (u.combo = (u.combo | 0) + 1)); if (!R.has(n)) return false;
  u.stkM = 0; if (!R.play(m, n)) return false;
  const I = libInfo(n), h = I && I.ev.find((v) => v[1] === 'hit'), tc = strikeAt(u, n, h ? h[0] : 0.36), F = R.flow;
  later(tc * FMORE.feint, () => { if (m.parent !== null) flowPlay.cut(F, FMORE.back); }); // l'arme se fige à 55 % de son armé
  const o = foesNear(s, G.M, i, m, FMORE.near, NEAR)[0]; if (!live(o)) return true;
  faceToward(m, o.position.x, o.position.z); holdLook(m, { m: o, sec: 1, pri: 2 });
  if (!u.lodNear || !o.userData.lodNear) return true; // de loin : la feinte seule, sans parade amorcée
  holdLook(o, { m, h: 1.35, sec: 0.7, pri: 2 }); // il regarde l'arme partir
  later(FMORE.bite, () => { const R2 = o.userData.rig; if (o.parent === null || !R2.has('parry_high') || !R2.play(o, 'parry_high')) return; later(FMORE.biteT, () => { if (o.parent !== null) flowPlay.cut(R2.flow, 0.2); }); }); // il mord : parade amorcée puis abandonnée
  return true;
};

// Le coup de a sur m : achever (à terre) ou riposter (après une parade sur lui) ; null : le coup déjà choisi.
fightLate.pick = (s, e, a, m, base, n) => {
  const au = a.userData, R = au.rig; au.ripK = 0;
  if (e.t === 'hit' && live(m) && (DOWN.test(m.userData.rig.fu || '') || DOWN.test(stanceName(m)))) {
    const f = FINISH[famOf(base)]; if (f && R.has(f)) { holdLook(a, { m, h: 0.3, sec: 2, pri: 2 }); return f; } // les yeux sur la victime
  }
  if (e.clip || !m || au.parBy !== m || !(G.t - (au.parT ?? -9) < FMORE.rip)) return null;
  const r = RIP[guardOf(s, e.a).shield ? 'shield' : famOf(base)]; au.parT = -9;
  if (!r || r === n || !R.has(r)) return null; au.ripK = 1; return r;
};
const stanceName = (m) => { const st = m.userData.rig.flow.stance; return st ? st.D.name : ''; };

// La défense d de m contre a, juste avant d'être jouée : parade retenue, esquive qui part pour de bon (ou roulade).
fightLate.onDef = (m, a, d) => {
  const u = m.userData; if (PARRY.test(d)) { u.parT = G.t; u.parBy = a; return d; }
  return EVADE.test(d) && G.s ? dodge(G.s, m, a, d) : d;
};
function dodge(s, m, a, d) {
  const u = m.userData, i = idxOf(m); if (i < 0) return d;
  const dx = a.position.x - m.position.x, dz = a.position.z - m.position.z, ry = m.rotation.y, rel = Math.atan2(Math.sin(Math.atan2(dx, dz) - ry), Math.cos(Math.atan2(dx, dz) - ry));
  if (d === 'dodge') d = Math.abs(rel) < 0.6 || Math.abs(rel) > 2.5 ? 'dodge_back' : rel > 0 ? 'dodge_r' : 'dodge_l'; // comme anim_graph : à l'opposé du coup
  const side = /^dodge_l/.test(d) ? 1 : /^dodge_r/.test(d) ? -1 : 0, back = /^(dodge_back|hop_back)/.test(d); if (!side && !back) return d; // baissé, tête qui glisse : sur place
  const n = getNpc(s, i, N), leg = ((n.injuryFlags | 0) | (u.injury | 0)) & 12, tire = Math.min(1, u.tire || 0), lx = Math.cos(ry) * side, lz = -Math.sin(ry) * side;
  let dist = FMORE.step * (1 - FMORE.tire * tire) * (leg ? FMORE.limp : 1), T = FMORE.inStep, vx = back ? -Math.sin(ry) : lx, vz = back ? -Math.cos(ry) : lz;
  const roll = FMORE.roll * (1 - FMORE.tire * tire);
  if (side && !leg && (hash2D(i, s.tick | 0, 0x70D) >>> 0) % FMORE.rollOdds === 0 && LIGHT.test(armorOf(s, i)) && loadOf(n).ratio < FMORE.rollKg && free(s, m, lx, lz, roll)) {
    d = side > 0 ? 'dodge_roll@l' : 'dodge_roll'; dist = roll; T = FMORE.inRoll; // roulade sur l'épaule, du côté opposé au coup
  }
  if (!free(s, m, vx, vz, dist)) return d; // un mur, un arbre, quelqu'un : le geste seul
  const S = u.dgS || (u.dgS = { lg: [0, 0] }); S.x = vx * dist; S.z = vz * dist; S.t = 0; S.T = T; DG.add(m);
  return d;
}
function free(s, m, vx, vz, d) { // la case d'arrivée et celle du milieu sans décor ni être
  for (const k of [0.5, 1]) { const x = Math.round((m.position.x + vx * d * k) / CM), y = Math.round((m.position.z + vz * d * k) / CM), c = Math.round(m.position.x / CM) === x && Math.round(m.position.z / CM) === y; if (!c && s.blocked(x, y, idxOf(m))) return false; }
  return true;
}

// Chaque image (anim_sim.stepSimAnim) : ce qui attend, et les corps qui esquivent.
export function stepMore(ctx, s, dt) {
  G.s = s; G.M = ctx.entityMeshes; G.t += dt;
  for (let k = Q.length - 1; k >= 0; k--) if ((Q[k].t -= dt) <= 0) { const q = Q[k]; Q.splice(k, 1); q.fn(); }
  for (const m of DG) {
    const u = m.userData, S = u.dgS; S.t += dt;
    const f = S.t < S.T ? sm(S.t / S.T) : 1 - sm((S.t - S.T - FMORE.hold) / FMORE.home), own = !u.lng || u.lng === S.lg;
    if (m.parent === null || S.t > S.T + FMORE.hold + FMORE.home) { if (u.lng === S.lg) u.lng = null; u.dgS = null; DG.delete(m); continue; }
    if (own && !u.lgo) { S.lg[0] = S.x * f; S.lg[1] = S.z * f; u.lng = S.lg; }
  }
}
stepMore.clock = () => G.t;
