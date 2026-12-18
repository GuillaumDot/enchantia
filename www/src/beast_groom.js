// www/src/beast_groom.js — Les attentes d'une bête et ses rencontres (rendu, retouche après beast_rest ; Euler, 0 allocation). Immobile et
// tranquille depuis 6 s : elle se lèche le flanc (1,5 s, cou tourné de 0,6 rad, roulis du dos, coups de langue à 3 Hz). Elle flaire le
// vent (tête haute vers d'où il souffle, narines à 6 Hz) ; une proie qui a un prédateur au vent à moins de 30 m le flaire 2 s toutes
// les 6 s, la tête vers lui. Sous la pluie, elle s'ébroue de temps en temps. Domptage (geste « feed » joué par anim_live sur une bête
// sauvage) : elle recule d'un pas, tend le museau vers la main en flairant, puis accepte. L'alerte, la fuite, la chasse coupent tout.
// stepBeastEnv (anim_sim.stepSimAnim, deux fois par seconde) : pluie, vent, prédateurs proches, petits qui jouent ensemble et leur mère,
// loups et chiens qui se soumettent au plus fort de deux ; feedBeast : une bête domptée se soumet à son maître.
import './beast_rest.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { windOf } from './climate.js';
import { BP2, cueAt, subHold, upwind, canid } from './beast_lie.js';

const PRED = /^(wolf|bear|lynx|fox|ghoul)$/, BUSY = /^(alert|flee|growl|chase|stalk|eat|play)$/, TAU = Math.PI * 2;
const ENV = { rain: 0, wx: 0, wz: 0, wf: 0, pred: new Float32Array(48), np: 0, g: 0, t: 0 }, YNG = [], ADU = [], DOG = [];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), cl = (a, m) => Math.max(-m, Math.min(m, a));
const d2 = (a, b) => (a.position.x - b.position.x) ** 2 + (a.position.z - b.position.z) ** 2;

// Deux fois par seconde : le temps qu'il fait, et qui est près de qui (seulement les bêtes vues de près).
export function stepBeastEnv(ctx, s, dt) {
  ENV.t += dt; if ((ENV.g -= dt) > 0 || !ctx || !ctx.entityMeshes) return; ENV.g = 0.5;
  ENV.rain = s && (s.weather === 2 || s.weather === 3) ? 1 : 0;
  if (s) { const W = windOf(s); ENV.wx = W.dx; ENV.wz = W.dy; ENV.wf = W.f; }
  ENV.np = 0; YNG.length = ADU.length = DOG.length = 0;
  for (const m of ctx.entityMeshes.values()) {
    const u = m.userData; if (!u || !u.beast || u.lodNear === false || !m.parent) continue;
    if (PRED.test(u.kind || '') && ENV.np < 24) { ENV.pred[ENV.np * 2] = m.position.x; ENV.pred[ENV.np * 2 + 1] = m.position.z; ENV.np++; }
    u.bpP = null; u.bpW = null;
    if (u.mood === 'play') YNG.push(m); else ADU.push(m);
    if (canid(u.kind) && !u.mood && !(u.bsT > 0)) DOG.push(m);
  }
  const nr = BP2.play.near ** 2, wr = BP2.play.watch ** 2;
  for (const y of YNG) { // le petit le plus proche ; la mère : la plus proche de son espèce
    let b = null, bd = nr; for (const o of YNG) { if (o !== y && o.userData.kind === y.userData.kind) { const d = d2(o, y); if (d < bd) { bd = d; b = o; } } } y.userData.bpP = b;
    let a = null, ad = wr; for (const o of ADU) { if (o.userData.kind === y.userData.kind) { const d = d2(o, y); if (d < ad) { ad = d; a = o; } } } if (a && !a.userData.bpW) a.userData.bpW = y;
  }
  const sr = BP2.sub.near ** 2;
  for (const m of DOG) { // de deux loups côte à côte, le plus petit baisse la tête devant l'autre, une fois par créneau
    const u = m.userData, k = Math.floor(ENV.t / BP2.sub.slot); if (u.bsK === k || ENV.t - k * BP2.sub.slot < ((u.entityId | 0) * 7) % (BP2.sub.slot - 6)) continue; // son moment dans le créneau
    for (const o of DOG) { if (o === m || o.userData.kind !== u.kind || d2(o, m) > sr || (o.scale.y || 1) <= (m.scale.y || 1) + 0.02) continue;
      u.bsK = k; u.bsT = subHold(u.entityId, k); u.bsA = o; break; }
  }
}

// Événements du cœur (anim_sim.feedSimAnim) : la bête domptée baisse la tête devant son maître.
export function feedBeast(app, ev) {
  const M = app.ctx && app.ctx.entityMeshes, s = app.state; if (!M || !s) return;
  for (const e of ev) if (e.t === 'tamed') { const m = M.get(e.idx + 1), h = M.get(s.playerIdx + 1); if (m) m.userData.faction = 0; if (m && canid(m.userData.kind)) { m.userData.bsT = subHold(m.userData.entityId, 0); m.userData.bsA = h || null; } }
}

function groom(R, dt, mesh) {
  const u = mesh.userData, P = R.P, hd = P && P.head, sp = P && (P.spine || P.root); if (!hd || u.lodNear === false || R.dead > 0.01) return;
  const G = R.gr || (R.gr = { st: 0, g: 0 }), calm = !BUSY.test(u.mood || '') && !/^(attack|hit|flinch|threat|drink|graze|die|death|sleep)/.test(R.act) && !(u.bsT > 0);
  const still = calm && R.amp < 0.1; G.st = still ? G.st + dt : 0; G.g += ((calm ? 1 : 0) - G.g) * Math.min(1, dt * BP2.fade);
  const seed = u.entityId | 0, t = R.t, H = R.info.hipH, lying = R.lie > 0.5;
  if (G.g > 0.01) {
    const L = BP2.lick, lk = G.st > L.idle ? cueAt(seed, t, L.slot, L.d, 1) * G.g : 0;
    if (lk > 0) { const sd = seed & 1 ? 1 : -1; hd.rotation.y += (L.yaw * sd - hd.rotation.y) * lk; hd.rotation.x += (L.pitch + Math.sin(t * TAU * L.hz) * L.a - hd.rotation.x) * lk; if (sp) sp.rotation.z += L.roll * sd * lk; }
    const F = BP2.sniff; let sx = -ENV.wx, sz = -ENV.wz, sn = ENV.wf >= 1 && lk < 0.01 ? cueAt(seed, t, F.slot, F.d, 2) : 0, bd = F.prey * F.prey;
    if (!PRED.test(u.kind || '') && lk < 0.01) for (let i = 0; i < ENV.np; i++) { // un prédateur au vent : on le sent
      const dx = ENV.pred[i * 2] - mesh.position.x, dz = ENV.pred[i * 2 + 1] - mesh.position.z, d = dx * dx + dz * dz;
      if (d < bd && d > 1 && upwind(dx, dz, ENV.wx, ENV.wz)) { bd = d; sx = dx; sz = dz; sn = Math.max(sn, cueAt(seed, t, F.again, F.hold, 3)); }
    }
    sn *= G.g;
    if (sn > 0) { const a = cl(wrap(Math.atan2(sx, sz) - mesh.rotation.y), F.yaw); hd.rotation.y += (a - hd.rotation.y) * sn; hd.rotation.x += (F.pitch + Math.sin(t * TAU * F.hz) * F.a - hd.rotation.x) * sn; }
    const sh = ENV.rain && !lying ? cueAt(seed, t, BP2.shake.slot, BP2.shake.d, 4) * G.g : 0; // sous la pluie : s'ébroue
    if (sh > 0) { if (sp) { sp.rotation.z += Math.sin(t * 30) * sh * 0.07; sp.rotation.y += Math.sin(t * 27) * sh * 0.04; } hd.rotation.y += Math.sin(t * 30) * sh * 0.12; }
  }
  if (R.act === 'feed' && u.faction !== 0 && R.actT < BP2.tame.back + BP2.tame.sniff) { // sauvage : recule, puis flaire la main
    const T = BP2.tame, b = R.actT < T.back ? Math.sin(R.actT / T.back * Math.PI) : 0, f = R.actT >= T.back ? Math.sin((R.actT - T.back) / T.sniff * Math.PI) : 0;
    if (sp) sp.position.z -= T.dz * H * b; hd.rotation.x += (-0.2 + Math.sin(t * TAU * T.hz) * T.a) * f - 0.15 * b;
  }
}

const last = ANIM_HOOKS.beastPost;
ANIM_HOOKS.beastPost = (R, dt, mesh) => { if (last) last(R, dt, mesh); groom(R, dt, mesh); };
