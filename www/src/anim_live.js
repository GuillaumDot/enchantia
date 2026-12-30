// www/src/anim_live.js — Les gestes branchés sur le jeu. Trois entrées :
//  - playGesture : le héros agit sur le monde (interact_fx.js). Il fait le pas qui le sépare de la chose, se tourne, et le geste part
//    quand il y est ; la main est posée sur la cible à l'instant où le clip dit « je touche » (anim_touch.js) ; la bête répond ;
//  - feedAnimFx : les événements du cœur (fx_router.js). Force et zone d'un coup, sursaut du buste, esquive d'un coup manqué,
//    bousculade, pierre lancée, soin, objet bu ou mangé, sonné, désarmé, brûlé, à terre, cri de guerre au début du combat ;
//  - stepAnimLive : chaque image (npc_life.js). Garde de combat, salut des habitants au passage du héros selon leur rôle et ce
//    qu'ils pensent de lui, petits gestes d'attente (bâiller, s'étirer, regarder autour), le héros qui grelotte ou tient sa plaie.
// Tout passe par le moteur de fondu (anim_flow.js) : un geste se pose sur ce que le corps fait déjà et le lui rend ensuite.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { BODY_DATA } from './body_data.js';
import { playAction } from './anim3d.js';
import { faceToward } from './loco.js';
import { joltBody, reachFor, TOUCH } from './anim_touch.js';
import { libInfo } from './anim_lib.js';
import { opinionOf, toneOf } from './npc_bonds.js'; import { toneFor } from './repute.js';
import { greetFor, fidgetFor, hitForce, hitZone, useGesture, actGesture } from './gesture.js'; import { fitGesture, handsOf, holdsOf } from './hands_free.js'; import { stepPeers, lookAway } from './greet_fx.js'; import { presenceOf } from './presence.js'; import { talkGesture } from './restraint_fx.js';
import { holdLook } from './body_focus.js'; import { fightLate } from './fight_fx.js'; import { feedSimAnim, stepSimAnim } from './anim_sim.js'; // gestes que réclame la simulation, contact du corps avec le décor
import { bearingOf } from './bearing.js'; import { abordAt } from './abord.js';
import { stepWorkLive } from './work_live.js'; import { stepHandItem } from './hand_item.js'; // le souffle, les voisins, ce qu'ils portent
import { takeHit } from './hit_body.js'; import { stagger } from './stagger_fx.js'; // la zone touchée réagit, un coup lourd fait tituber

const FL = MATH_CAPS.FLAGS, CM = MATH_CAPS.CELL_M, N = {}, Q = [], KEEP = [], NOLO = { nolo: true }, CALM = /^(idle|idle_breath)?$/, LOOSE = /^(pickup|search|doc|drop|beast|butcher)$/; // LOOSE : posé au sol ou vivant, on va droit dessus
const SND = { chop: 'syn_chop', mine: 'syn_mine', build: 'syn_chop', saw: 'syn_chop' }; // le son tombe avec le coup de hache, de pic, de marteau
const rel = (m, x, z) => { const a = Math.atan2(x - m.position.x, z - m.position.z) - m.rotation.y; return Math.atan2(Math.sin(a), Math.cos(a)); }; // d'où ça vient, vu du corps
const flowOf = (m) => (m && m.userData.rig && m.userData.rig.flow ? m.userData.rig : null);

function over(m, name, opt, dir) { const R = flowOf(m); return R ? R.play(m, name, dir, opt) : null; } // geste posé par-dessus, la routine reprend ensuite
function act(m, name, opt, dir) { // geste qui occupe le corps : la marche automatique attend sa fin (anim3d.js)
  const e = over(m, name, opt, dir); if (e) { const u = m.userData; u.anim = name; u.t = 0; u.actOn = null; }
  return e;
}
function face(m, o) { if (m && o && m !== o) faceToward(m, o.position.x, o.position.z); }

// Le héros agit sur « it » (option o) en (x, y, z) monde. legacy : clip d'avant, joué si le corps n'a pas de squelette ou pas ce geste.
// opt.touch : appelé à l'instant où la main saisit (l'objet ramassé quitte alors le sol : gfx_ground.holdGround) ; opt.keep() : tant
// qu'elle rend vrai, la tenue dure (à genoux devant le sac tant que la fenêtre de fouille est ouverte). Un objet au sol sur une case
// libre : le héros marche jusqu'à lui (les tas sont posés hors du centre de leur case, jusqu'à 3,4 m de lui : ground.js).
export function playGesture(app, pm, it, o, legacy, x, y, z, opt) {
  if (!pm) return false;
  const s = app.state, u = pm.userData, tm = it.idx !== undefined ? app.ctx.entityMeshes.get(getNpc(s, it.idx, N).entityId) : null;
  const g = flowOf(pm) ? actGesture(it.kind, o, it.sub, tm && tm.userData.beast && BODY_DATA[tm.userData.kind] ? BODY_DATA[tm.userData.kind].h * tm.scale.x : false) : null;
  if (!g) { if (legacy) playAction(pm, legacy); return false; }
  const far = (it.kind === 'pickup' || it.kind === 'search' || it.kind === 'board') && !(s.blocked && s.blocked(it.x, it.y, s.playerIdx)), touch = opt && opt.touch;
  const P = it.idx === undefined && it.x !== undefined && g[3] < 5 && !s.combat && o !== 'push' && !LOOSE.test(it.kind) ? playGesture.at(s, it, pm, g[3]) : null; // le décor : à la place que prévoit son modèle, sinon au bord vrai de sa forme (abord.js)
  if (P) { x = P.hx; z = P.hz; }
  const dx = (P ? P.x : x) - pm.position.x, dz = (P ? P.z : z) - pm.position.z, d = Math.hypot(dx, dz), sh = P ? d : d < (far ? 5 : 3.4) && !s.combat ? Math.min(far ? 3 : 0.95, d - g[3]) : 0;
  if (sh > 0.15) u.spot = { x: pm.position.x + (dx / d) * sh, z: pm.position.z + (dz / d) * sh }; // le pas vers la chose (loco.js), tenu jusqu'au prochain déplacement
  for (let k = Q.length - 1; k >= 0; k--) if (Q[k].m === pm) { if (Q[k].touch) Q[k].touch(); Q.splice(k, 1); }
  Q.push({ m: pm, g, x, y, z, t: sh > 0.15 ? (P ? 1 + sh / 0.6 : 0.5 + sh / 1.6) : 0, tm, legacy, o, touch, at: !!P, keep: opt && opt.keep });
  holdLook(pm, tm ? { m: tm, sec: 2.2 + (sh > 0.15 ? sh / 1.6 : 0), pri: 1 } : { x, z, h: (y || 0) - pm.position.y + Math.max(0, g[1]), sec: 2 + (sh > 0.15 ? sh / 1.6 : 0), pri: 1 }); // les yeux sur la chose, du premier pas à la fin du geste
  return true;
}

playGesture.at = (s, it, pm, stop) => { const h = getNpc(s, s.playerIdx, N); return abordAt(s, it.x, it.y, h.gridX, h.gridY, pm.position.x, pm.position.z, Math.max(0.35, Math.min(0.9, stop - 0.45))); };

const cellOf = (s, m) => { const n = getNpc(s, m.userData.entityId - 1, N); return n.gridX * 8192 + n.gridY + 1; };
// Un habitant fait le geste du héros (npc_act) : il va au bord de la chose, s'y tourne, et le geste part quand il y est, la main dessus.
function npcGesture(app, s, e, m) {
  const g = m && !(m.userData.tkT > 0) && actGesture(e.kind, e.o, e.sub, false); if (!g) return; const u = m.userData, R = flowOf(m), x = e.x * CM, z = e.y * CM, n = getNpc(s, e.idx, N), F = R && R.flow;
  if (!R || u.seat || u.tote || u.hold || u.offU || e.sub === 'well' || (e.x === n.gridX && e.y === n.gridY)) { faceToward(m, x, z); act(m, g[0], g[2] ? { for: g[2] } : null); return; } // sur place : porté, assis, à la manivelle (work_more.js)
  if (u.duo || Q.some((q) => q.m === m)) return;
  if (g[2] && F.stance && F.stance.D && F.stance.D.name === g[0]) { R.play(m, g[0], undefined, { for: g[2] + 0.6 }); return; } // déjà à l'ouvrage : il continue, sans tout reprendre
  const sp = u.spot, on = sp && sp.tx === n.gridX * CM && sp.tz === n.gridY * CM, P = on || s.combat || Math.max(Math.abs(e.x - n.gridX), Math.abs(e.y - n.gridY)) > 1 ? null : abordAt(s, e.x, e.y, n.gridX, n.gridY, m.position.x, m.position.z);
  if (P) u.spot = { x: P.x, z: P.z }; else if (!on && !s.combat && g[3] < 2) { const dx = x - n.gridX * CM, dz = z - n.gridY * CM, d = Math.hypot(dx, dz), k = Math.min(0.95, d - g[3]); if (d < 3 && k > 0.15) u.spot = { x: n.gridX * CM + dx / d * k, z: n.gridY * CM + dz / d * k }; }
  Q.push({ m, g, x: P ? P.hx : x, y: m.position.y, z: P ? P.hz : z, t: 3, tm: null, o: e.o, at: !!P, npc: cellOf(s, m) });
}

function start(q) { // le héros est en place : le geste part, la main ira sur la cible à l'instant du contact
  const m = q.m, g = q.g, u = m.userData, sp = u.spot; if (sp && sp.tx !== undefined && q.at) { const v = u.mv || {}; sp.x = m.position.x - (v.cx || 0); sp.z = m.position.z - (v.cz || 0); v.vx = v.vz = 0; } // empêché d'aller jusqu'au bout : il agit d'où il est, tourné vers la chose
  const e = act(m, g[0], g[2] ? { for: g[2] } : null);
  if (u.onTouch) { u.onTouch('grab', m); u.onTouch = null; } // un geste chasse l'autre : ce qu'il tenait est pris
  if (!e) { if (q.legacy) playAction(m, q.legacy); if (q.touch) q.touch(); return; }
  if (q.touch) u.onTouch = q.touch; // rendu par l'événement « grab » du clip (anim_touch.js)
  if (q.keep) KEEP.push({ m, n: g[0], keep: q.keep, x: m.position.x, z: m.position.z });
  faceToward(m, q.x, q.z);
  const I = libInfo(e.D.name), ev = I && I.ev.length ? I.ev[0][0] : 0.5, tm = q.tm, tu = tm ? tm.userData : null;
  if (g[1] >= 0) {
    const near = Math.hypot(q.x - m.position.x, q.z - m.position.z) < 0.3, fx = near ? Math.sin(m.rotation.y) * 0.4 : 0, fz = near ? Math.cos(m.rotation.y) * 0.4 : 0; // sous ses pieds : il la prend devant lui
    reachFor(m, (tm ? tm.position.x : q.x) + fx, (tm ? tm.position.y : q.y) + g[1] * (tm ? tm.scale.y || 1 : 1), (tm ? tm.position.z : q.z) + fz, { in: Math.max(0.2, ev / e.rate), hold: 0.18, out: 0.4 });
  }
  if (tu && tu.beast && tu.rig && tu.rig.has) { // la bête répond : elle tend le museau, mange dans la main, recule
    const r = q.o === 'pet' ? 'pet' : q.o === 'feed' ? 'feed' : q.o === 'tame' || q.o === 'lure' ? 'feed' : null;
    if (r && tu.rig.has(r)) { face(tm, m); playAction(tm, r); }
  }
  if (g[0] === 'scoop') u.drankAt = 1; // ses bêtes boivent avec lui (stepAnimLive)
}

// Événements du cœur, lus avant que fx_router ne joue « attack », « hit », « parry », « die ».
export function feedAnimFx(app, ev, hooks) {
  const s = app.state, M = app.ctx.entityMeshes, get = (i) => (i >= 0 ? M.get(i + 1) : undefined);
  if (hooks && hooks.sound && !TOUCH.play) TOUCH.play = (k, m) => hooks.sound(k, m);
  let put = -1; const duo = feedSimAnim(app, ev);
  for (const e of ev) {
    if (duo && duo.has(e)) continue; const t = e.t; // déjà joué à deux (duo_fx.js)
    if (t === 'hit') {
      const m = get(e.d), a = get(e.a); if (!m) continue;
      const u = m.userData, dir = a ? rel(m, a.position.x, a.position.z) : undefined;
      u.shield = /^shield/.test(((s.ext[e.d] || {}).gear || {}).off || '');
      if (flowOf(a) && flowOf(m) && /^(lie_hurt|knock_down|ground_guard)$/.test(u.rig.fu || '') && !/^finish_/.test(a.userData.strike || '')) a.userData.strike = 'finish_down'; // il achève un homme à terre (fight_more : un geste par arme)
      if (!e.dmg) { if (!fightLate(app, e, () => joltBody(m, dir, 0.35))) joltBody(m, dir, 0.35); continue; }
      u.hitK = hitForce(e.dmg, getNpc(s, e.d, N).maxHp, e.crit); u.hitZone = hitZone(e.part);
      const k = 0.6 + u.hitK * 0.45, hk = u.hitK, go = (late) => { joltBody(m, dir, late ? k + (u.hitK | 0) * 0.2 : k); takeHit(s, e, m, a, fightLate.blow(e), Math.max(hk, late ? u.hitK | 0 : 0), dir); };
      if (!fightLate(app, e, () => go(1))) go(0); // le buste encaisse quand le coup arrive (fight_fx.js), la zone touchée aussi (hit_body.js)
    } else if (t === 'miss') {
      const m = get(e.d), a = get(e.a); if (!m || !a || getNpc(s, e.d, N).bitFlags & FL.ASLEEP || fightLate.def(e)) continue; // défense déjà choisie selon le coup (fight_fx.js)
      if (flowOf(m)) over(m, 'dodge', null, rel(m, a.position.x, a.position.z));
      else if (m.userData.beast && m.userData.rig && m.userData.rig.has('startle')) playAction(m, 'startle');
    } else if (t === 'shove') {
      const m = get(e.d), a = get(e.a); if (a && !e.sp) { face(a, m); over(a, 'push'); } if (!m) continue;
      if (e.ok) { m.userData.hitK = 1; joltBody(m, a ? rel(m, a.position.x, a.position.z) : 0, 1); playAction(m, 'hit', a); stagger.from(m, a, 1); }
      else if (a) over(m, 'dodge', null, rel(m, a.position.x, a.position.z));
    } else if (t === 'throw' || t === 'lob') { const a = get(e.a); if (e.x !== undefined && a) faceToward(a, e.x * CM, e.y * CM); else face(a, get(e.d)); over(a, 'throw'); }
    else if (t === 'bash') { const a = get(e.a); if (a && e.x !== undefined) faceToward(a, e.x * CM, e.y * CM); over(a, 'kick'); }
    else if (t === 'stagger') { const m = get(e.idx); if (over(m, 'stagger_back')) stagger.from(m, null, 1); }
    else if (t === 'care' || t === 'revive') { const a = get(t === 'care' ? e.a : e.by), d = get(t === 'care' ? e.d : e.idx); face(a, d); if (a && !over(a, 'heal_ally')) over(a, 'use'); }
    else if (t === 'daze') act(get(e.idx), 'daze', { for: 2.5 });
    else if (t === 'disarm') over(get(e.idx), 'disarm');
    else if (t === 'pain') { if (e.why === 'poison') over(get(e.idx), (e.dmg | 0) > 1 ? 'retch' : 'hold_wound', { for: 1.4 }); else if (e.why !== 'bleed' && e.why !== 'fall') over(get(e.idx), 'burn', { for: 1.4 }); } // le poison tord le ventre
    else if (t === 'use') { const m = get(e.idx), g = useGesture(e.key); if (g === 'eat') act(m, 'eat', { for: 2.2 }); else if (m) over(m, g); }
    else if (t === 'pickup') { const m = e.idx !== s.playerIdx && get(e.idx); if (m && over(m, 'pickup')) reachFor(m, e.x * CM, m.position.y + 0.06, e.y * CM, { in: 0.6, hold: 0.15, out: 0.4 }); }
    else if (t === 'put_down') { const m = e.idx !== put && !s.combat && get(e.idx); put = e.idx; if (m) over(m, 'place'); } // il se baisse et pose (inventory.dropItem) ; « tout poser » : un seul geste
    else if (t === 'npc_act') npcGesture(app, s, e, get(e.idx)); // un habitant fait le geste du héros (mind_verbs.js)
    else if (t === 'douse') { const m = get(e.idx); if (m) { faceToward(m, e.x * CM, e.y * CM); act(m, 'bucket_throw'); } }
    else if (t === 'placed' && e.x !== undefined && e.kind !== 'harvest' && e.kind !== 'regrow') {
      const m = get(s.playerIdx); if (m && Math.hypot(e.x * CM - m.position.x, e.y * CM - m.position.z) < 5) { faceToward(m, e.x * CM, e.y * CM); act(m, 'place'); }
    } else if (t === 'wedding') { const a = get(e.a), b = get(e.b); face(a, b); face(b, a); over(a, 'bow'); over(b, 'bow'); }
    else if (t === 'death' && e.late) over(get(e.idx), 'still'); // il gisait déjà : il ne bouge plus
    else if (t === 'combat_start' && s.combat) {
      over(get(s.playerIdx), 'draw'); let k = 0;
      for (const i of s.combat.slots || []) { const m = i >= 0 && i !== s.playerIdx && getNpc(s, i, N).bitFlags & FL.HOSTILE ? get(i) : null; if (m && flowOf(m) && k < 2) over(m, k++ ? 'taunt' : 'war_cry'); }
      for (const i of (s.combat.pre && s.combat.pre.sur) || []) { const m = get(i); if (flowOf(m)) over(m, 'stagger_back'); else if (m && m.userData.rig && m.userData.rig.has && m.userData.rig.has('startle')) playAction(m, 'startle'); } // pris au dépourvu (initiative.js)
    } else if (t === 'yield' && fightLate.own && fightLate.own(e)) continue; // la reddition jouée pas à pas (fight_end.js)
    else if (t === 'talk' || t === 'yield' || t === 'enrage' || t === 'spurn' || t === 'shaken' || t === 'nomercy' || t === 'hunt') { const i = t === 'talk' ? e.a : e.idx, m = get(i), g = talkGesture(s, e); if (g && flowOf(m)) { if (t === 'talk' || t === 'nomercy') face(m, get(e.d)); over(m, g); } } // retenue au combat (restraint_fx.js)
    else if (t === 'standoff') { const m = get(e.idx); if (flowOf(m) && !s.combat) { face(m, get(s.playerIdx)); over(m, e.k === 'pass' ? 'nod' : e.idx & 1 ? 'taunt' : 'arms_crossed'); } } // il tient tête, ou il laisse passer (threat.js)
  }
}

function idle(m, u, R, dt, hr, h0, role, mood, ill) { // debout sans rien faire : un petit geste de temps en temps
  if (!(u.spd < 0.12) || R.busy > 0 || u.anim !== 'idle' || R.flow.stance) return;
  if ((u.fgT = (u.fgT ?? 5 + (h0 % 9)) - dt) > 0) return;
  const h = hash2D(h0, Math.floor(u.t * 7), u.entityId | 0) >>> 0, g = fidgetFor(hr, mood, role, h >>> 3, ill);
  u.fgT = 9 + (h % 12); if (g && R.has(g)) R.play(m, g);
}

// Chaque image, après la routine des PNJ (npc_life.updateNpcLife) : L.near y liste les êtres visibles à moins de 30 m du héros.
export function stepAnimLive(ctx, s, p, dt) {
  const L = ctx.npcLife, pm = ctx.entityMeshes.get(p.entityId), hr = s.minute / 60, A = ctx.animLive || (ctx.animLive = { t: 0, st: 6 });
  A.t += dt;
  for (let k = Q.length - 1; k >= 0; k--) { // gestes du héros en attente : il arrive devant la chose
    const q = Q[k], sp = q.m.userData.spot, mv = q.m.userData.mv;
    if (q.npc && (q.m.userData.duo || q.m.userData.tkT > 0 || q.npc !== cellOf(s, q.m))) { Q.splice(k, 1); continue; } // un habitant reparti, ou pris par quelqu'un
    if ((q.t -= dt) > 0 && q.npc && !sp && q.m.userData.spd > 0.2) continue;
    if (q.t > 0 && sp && (Math.hypot(sp.x - q.m.position.x + ((mv && mv.cx) || 0), sp.z - q.m.position.z + ((mv && mv.cz) || 0)) > 0.12 || q.m.userData.spd > 0.2)) continue; // arrêté, puis tourné vers elle : loco.js finit le pas d'aplomb dans le sens de la marche
    if (q.m !== pm) { if (!q.fd) { q.fd = 1; faceToward(q.m, q.x, q.z); } if (q.m.parent && !faceToward.ready(q.m, q, dt)) continue; } // un habitant se tourne vers la chose, puis agit
    Q.splice(k, 1); if (q.m.parent) start(q);
  }
  for (let k = KEEP.length - 1; k >= 0; k--) { // tenue gardée tant que sa raison dure (fenêtre de fouille ouverte) ; il se relève ensuite de lui-même
    const h = KEEP[k], R = h.m.parent && flowOf(h.m);
    if (R && !s.combat && Math.hypot(h.m.position.x - h.x, h.m.position.z - h.z) < 0.5 && h.keep()) R.play(h.m, h.n, undefined, { for: 0.5 }); else KEEP.splice(k, 1);
  }
  const pu = pm ? pm.userData : null, PR = flowOf(pm);
  if (pu) { pu.fight = !!s.combat && !!(p.bitFlags & FL.ALIVE); if (s.combat && pu.spot) pu.spot = null; }
  if (pu && !(pu.brT > A.t)) { pu.bear = bearingOf(s, s.playerIdx, '', pu.bear || {}); pu.brT = A.t + 20; } // le héros aussi a son port
  if (PR && p.bitFlags & FL.ALIVE && !s.combat) {
    idle(pm, pu, PR, dt, hr, s.playerIdx + 97, 'wanderer', '', (p.disease & 63) > 0);
    if ((A.st -= dt) <= 0 && !PR.flow.stance && PR.busy === 0) { A.st = 7; if (p.cold > 150) over(pm, 'shiver', { for: 3.5 }); else if (p.hp < p.maxHp * 0.3) over(pm, 'hold_wound', { for: 4 }); } // le corps du héros se lit comme celui des autres
  }
  stepSimAnim(ctx, s, dt); if (!L) return; stepHandItem.sweep();
  for (const it of L.near) {
    const m = it.mesh, u = m.userData, R = u.rig; if (!R) continue;
    const n = getNpc(s, it.i, N), f = n.bitFlags, alive = f & FL.ALIVE;
    u.fight = !!(alive && f & FL.COMBAT);
    if (u.beast) {
      if (!R.has || !alive || f & FL.COMBAT) continue;
      if (u.mood === 'growl' && u.mdP !== 'growl' && R.has('threat')) { face(m, pm); playAction(m, 'threat'); } // elle prévient avant de mordre
      else if (pu && pu.drankAt && it.d2 < 64 && (s.ext[it.i] || {}).tamed && R.has('drink')) playAction(m, 'drink');
      u.mdP = u.mood; continue;
    }
    if (R.flow && !(u.brT > A.t)) { u.bear = bearingOf(s, it.i, u.role, u.bear || {}); u.brT = A.t + 20 + (it.i % 9); } // son port : âge, métier, richesse, tempérament (bearing.js)
    const calm = !!alive && !(f & (FL.ASLEEP | FL.COMBAT)) && !s.combat; stepHandItem(s, it.i, m, R, it.a, calm && !m.userData.offU, it.d2, dt); if (!R.flow || !calm) { u.wkN = u.wkB = null; continue; }
    const close = it.d2 < 12.5, asleep = it.a && it.a.act === 'sleep', late = close && !u.grN && R.busy > 0.35 && (u.grW = (u.grW || 0) + dt) < 2.5; // sa phrase d'accueil a déjà un geste : le salut attend qu'il finisse
    if (close && !u.grN && !late && !u.duo && !(f & FL.HOSTILE) && !asleep && !(u.grAt > A.t - 45) && !/^(fear|engage|mourn|alert)$/.test(u.mood || '')) { // le héros arrive à portée de voix : on le salue
      const h = hash2D(it.i, s.day * 31 + (u.grC = (u.grC | 0) + 1), s.seed) >>> 0, busy = !!(it.a && it.a.arrived && /^(work|eat)$/.test(it.a.act)), walk = u.spd > 0.3, tone = toneFor(s, it.i, toneOf(opinionOf(s, it.i))), hp = presenceOf(s, s.playerIdx); // une autre graine à chaque rencontre
      const g = greetFor(u.role, tone, h, busy, { walk, last: u.grG, high: !!hp && hp.status >= 0.7, both: handsOf(u.act) === 2 }), f = g ? fitGesture(g, holdsOf.now(u), walk, fitGesture.held(u)) : null, c = greetFor.cold(tone, h); // en marchant, à l'ouvrage, assis : de la main qui reste, sans s'arrêter
      if (f && R.has(f.g)) { const e = R.play(m, f.g, undefined, f.nolo ? NOLO : undefined); if (e) e.keep = 1; u.grG = g; u.grAt = A.t; u.fgT = 7; } // keep : sa phrase d'accueil ne coupe pas son salut (body_focus.chatLook.say)
      else if (c && pm) { u.grAt = A.t; if (c.look === 'stare') holdLook(m, { m: pm, sec: 3, pri: 1 }); else lookAway(m, pm.position.x, pm.position.z, 3); if (c.g && !walk) R.play(m, c.g, undefined, NOLO); } // froid ou craintif : il fixe, ou se détourne
    }
    u.grN = close && !late; if (!late) u.grW = 0;
    stepWorkLive(L, it, pm, dt, calm); if (!u.act || CALM.test(u.act)) idle(m, u, R, dt, hr, it.i, u.role, u.mood, (n.disease & 63) > 0);
  }
  if (!s.combat) stepPeers(s, L, A, dt); // ceux qui se connaissent se saluent en se croisant (greet_fx.js)
  if (pu) pu.drankAt = 0;
}

TOUCH.sound = (name, mesh, clip) => { // instant du clip où l'outil frappe
  const k = name === 'impact' || name === 'cut' ? SND[clip] : null;
  if (k && TOUCH.play && mesh.userData.lodNear !== false) TOUCH.play(k, mesh);
};
