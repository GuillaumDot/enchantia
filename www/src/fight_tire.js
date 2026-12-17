// www/src/fight_tire.js — La fatigue qui se voit au fil de l'échange (rendu ; règles dans hit_read.js). u.tire (0-1) grimpe à
// chaque coup donné (plus avec une arme lourde, plus encore pour un coup lourd), parade, esquive, coup reçu et pas de combat, et
// redescend de 0,08 par seconde quand le corps ne fait rien ; plancher : la fatigue du corps (n.fatigue). Armure lourde × 1,3,
// grande endurance × 0,7. Ce qui se voit (retouche après le mixer, près de la caméra) : le souffle (0,45 → 0,9 Hz, la poitrine qui
// se soulève, la tête qui monte à l'inspiration et tombe un peu), la garde qui baisse (bras + 0,35 × tire), le bassin plus bas ;
// au-delà de 0,85, entre deux actions : s'essuyer le front ou les mains sur les genoux. strike_fx lit u.tire : récupérations plus
// longues. Le souffle survit au combat et s'apaise avec la fatigue.
import './hit_body.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addDrop, addUndo } from './rig_add.js';
import { TIRE, tireCost, tireMul, tireBase, breathOf } from './hit_read.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { armorOf } from './combat_blow.js';
import { getPhysique } from './ecology.js';

const FL = MATH_CAPS.FLAGS, N = {}, ON = new Set(), NAMES = ['Hips', 'Chest', 'Head', 'UpperArm_L', 'UpperArm_R'], TAU = Math.PI * 2;
const TT = { t: 0, k: 0 };
const ok = (m) => !!(m && m.parent !== null && m.userData.rig && m.userData.rig.flow && !m.userData.beast);

// m dépense l'effort key (blow, heavy, parry, dodge, hit, move) ; heft 0-1 : arme lourde pour ce bras.
export function tireAdd(m, key, heft = 0) {
  if (!ok(m)) return; const u = m.userData;
  u.tire = Math.min(1, (u.tire || 0) + tireCost(key, heft) * (u.tireM || 1)); ON.add(m);
}

// Chaque image (fight_fx.stepFight) : corps du combat revus chaque seconde (armure, endurance, plancher, pas faits), puis récupération.
export function stepTire(ctx, s, dt) {
  TT.t += dt;
  if (s.combat && (TT.k -= dt) <= 0) {
    TT.k = 1;
    for (const i of s.combat.slots || []) {
      const m = i >= 0 ? ctx.entityMeshes.get(i + 1) : null; if (!ok(m)) continue;
      const u = m.userData, n = getNpc(s, i, N), ar = armorOf(s, i), hvy = ar === 'plate' || ar === 'mail';
      u.hvy = hvy; u.tireM = tireMul(hvy, getPhysique(n).endurance, false); u.tireB = tireBase(n.fatigue);
      const c = n.gridX * 4096 + n.gridY; if (u.tcC !== undefined && u.tcC !== c) tireAdd(m, 'move'); u.tcC = c;
      if ((u.tire || 0) < u.tireB) { u.tire = u.tireB; ON.add(m); }
    }
  }
  for (const m of ON) {
    const u = m.userData; if (m.parent === null || !u.rig) { ON.delete(m); continue; }
    const F = u.rig.flow, busy = !!(F && F.busy > 0), base = s.combat && u.fight ? u.tireB || 0 : 0;
    if (!busy) u.tire = Math.max(base, (u.tire || 0) - TIRE.rec * dt);
    if (!(u.tire > 1e-3)) { u.tire = 0; u.tcC = undefined; ON.delete(m); continue; }
    if (u.tire > TIRE.wipe && !busy && u.fight && (u.wpT = (u.wpT ?? 2) - dt) <= 0) { // hors d'haleine entre deux actions
      u.wpT = TIRE.every; const g = (hash2D(u.entityId | 0, TT.t | 0, 7) >>> 0) & 1 ? 'hands_knees' : 'wipe_brow';
      if (u.rig.has(g)) u.rig.play(m, g);
    }
  }
}

function post(R, L, u, dt, mesh) {
  const k = u.tire || 0; if (k < 0.02) return;
  const T = addAxes(addOf(L, 'trT', NAMES), mesh), B = breathOf(k), F = R.flow, g = F ? F.lc.fight : 0;
  u.trPh = ((u.trPh || 0) + dt * B[0]) % 1; const sn = Math.sin(u.trPh * TAU);
  addTurn(T, 'Chest', T.ax, -B[1] * sn); // inspiration : la poitrine se soulève
  addTurn(T, 'Head', T.ax, 0.1 * k - B[1] * 0.5 * sn); // la tête tombe un peu et monte à chaque souffle
  if (g > 0.05) { addTurn(T, 'UpperArm_L', T.ax, 0.35 * k * g); addTurn(T, 'UpperArm_R', T.ax, 0.35 * k * g); addDrop(T, 'Hips', -0.02 * k * g * (F.rest ? F.rest.k : 1)); } // la garde baisse
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.trT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
