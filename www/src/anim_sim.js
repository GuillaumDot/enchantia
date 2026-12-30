// www/src/anim_sim.js — Les gestes que réclame la simulation, joués sur les corps présents à l'écran. Trois branchements :
//  - feedSimAnim (anim_live.feedAnimFx, avant tout le reste) : chaque événement du cœur passe par gest_events.simGestures, qui dit
//    qui fait quel geste, vers qui il se tourne, et qui doit se rattraper au mur ou à l'épaule d'un voisin (env_touch.braceFor) ;
//  - la vitesse d'un geste suit la maîtrise de celui qui le fait (anim_flow : flowPlay.rate) : un novice frappe et travaille plus
//    lentement, un génie plus vite et fait tournoyer sa lame après un coup qui tue. Le rang vient du fil Rangs (knack.rankOf, lu par
//    anim_links.js) : tant qu'il n'est pas là, tout le monde a la cadence d'un manieur ;
//  - stepSimAnim (anim_live.stepAnimLive, chaque image) : gestes retardés (la recrue hoche la tête après l'ordre), puis le contact
//    du corps avec le décor (env_touch.stepEnvTouch : s'adosser, s'accouder, flatter une bête, se frôler, s'asseoir pour attendre).
// Importe anim_inert.js, qui pose l'inertialisation (human_anim : crochets rigFirst / rigLast).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { faceToward } from './loco.js';
import { flowPlay } from './anim_flow.js'; import { playAction } from './anim3d.js'; import { stagger } from './stagger_fx.js';
import { simGestures } from './gest_events.js';
import { rankKey, rankStyle } from './gest_more.js';
import { askAnim, loadAnimLinks } from './anim_links.js';
import { braceFor, doorTouch, stepEnvTouch } from './env_touch.js'; import { stepHandNear } from './hand_near.js';
import { feedWaitFx, stepHeroWait } from './wait_anim.js';
import { feedMateFx } from './mate_fx.js'; // ce que disent et montrent les compagnons
import { stepGait } from './gait_feed.js';
import { feedFight, stepFight } from './fight_fx.js'; import { stepHitMarks } from './hit_mark.js';
import './anim_inert.js';
import { feedDuo, stepDuo } from './duo_fx.js'; // poignée de main, don, soin, leçon : à portée de main, les deux gestes calés
import { holdLook } from './body_focus.js'; // les yeux sur celui ou ce vers quoi le geste se tourne
import { heftRate } from './gfx_grip_heft.js';
import { workRate } from './work_fx.js'; import { feedP2 } from './talk_more.js'; // l'effort du métier, le sursaut, le contrapposto, la marche qui montre le corps (chaîne des retouches)
import { stepBeastEnv, feedBeast } from './beast_groom.js'; // pluie, vent, petits qui jouent, soumission (bêtes P2)
import { stepHeed } from './heed_fx.js'; // regard qui s'arrête sur ce qui bouge, curiosité, bouche (PNJ P3)
import { feedBrag, stepBrag } from './brag_fx.js'; // intimider, l'arme lourde qui pèse en garde (combat P3)
import { feedCling, stepClingFx } from './cling_fx.js'; // accroché au cou de la wyrm (grimpe P3)
import { stepMobEnv, feedMob2 } from './mob_life_fx.js'; import { MOB2 } from './mob_life.js'; // retraite, curée gardée ; fantômes au ralenti (mobs P2)
import { stepMore } from './fight_more.js'; import { stepRing } from './fight_ring.js'; import { feedEnd, stepEnd } from './fight_end.js'; // feinte, riposte, esquive, achever ; encerclé, à terre, corps à corps ; désarmé, reddition, fuite (combat P2)

import { stepBodies } from './sf_body.js'; import { feedStage, stepStage } from './sf_stage.js'; import { feedSpells, stepSpellFx } from './spell_fx.js'; // Le Souffle : le geste armé, retenu, lâché

const CM = MATH_CAPS.CELL_M, FL = MATH_CAPS.FLAGS, N = {}, LATE = [];
const S = { app: null, t: 0, ld: 0 }, SUDDEN = /^(gasp|startle|stumble|raise_blade|cover_head)/, PAIR = /^(handshake|give|take)/; // PAIR : ils se font face tous les deux
export const SIMANIM = { on: 1, rank: 1, late: 8 }; // réglages (late : gestes retardés gardés au plus)
const ok = (i) => typeof i === 'number' && i >= 0;
const meshOf = (app, i) => (ok(i) ? app.ctx.entityMeshes.get(i + 1) : null);
const human = (m) => !!(m && m.parent !== null && m.userData.rig && m.userData.rig.flow && !m.userData.beast);

// Cadence selon la maîtrise : gardée 2 s par être et par clé d'outil (rankOf n'est pas rappelé à chaque geste).
flowPlay.rate = (u, n) => rankRate(u, n) * ((u && u.bear && u.bear.rate) || 1) * heftRate(u, n) * workRate(u, n) * (u && u.ghost ? MOB2.ghost.rate : 1); // un mort apparu : tout au ralenti ; et selon le port : le vieux plus lent, l'enfant plus vif (bearing.js) ; et selon le poids de l'arme pour ce bras (arm_heft.js)
function rankRate(u, n) {
  const s = S.app && S.app.state; if (!SIMANIM.rank || !s || !u || !u.entityId) return 1;
  const k = rankKey(n); if (k === null) return 1;
  const c = u.rkC; if (c && c.k === k && c.t > S.t) return c.v;
  const r = askAnim('rankOf', s, u.entityId - 1, k || undefined), v = r === null ? 1 : rankStyle(r).rate;
  u.rkC = { k, t: S.t + 2, v }; return v;
}

function brace(app, s, q, m) { // d'où vient la poussée : de celui qui frappe, sinon droit devant (il glisse, il trébuche)
  const a = meshOf(app, q.by); let dx, dz;
  if (a && a !== m) { dx = m.position.x - a.position.x; dz = m.position.z - a.position.z; } else { dx = Math.sin(m.rotation.y); dz = Math.cos(m.rotation.y); }
  const l = Math.hypot(dx, dz) || 1; return braceFor(app, m, dx / l, dz / l, q.brace);
}

function gest(app, s, q, m, go) { // go : il a fini de se tourner
  const u = m.userData, R = u.rig, names = q.c.split('|'), c = names.find((n) => R.has(n)) || names[names.length - 1], cd = u.gcd || (u.gcd = {});
  if (q.cd && (cd[c] || 0) > S.t) return null;
  const o = q.f >= 0 ? meshOf(app, q.f) : null;
  if (o && o !== m) { faceToward(m, o.position.x, o.position.z); holdLook(m, { m: o, sec: 1.8, pri: 1 }); } else if (q.fc) { faceToward(m, q.fc[0] * CM, q.fc[1] * CM); holdLook(m, { x: q.fc[0] * CM, z: q.fc[1] * CM, h: 0.9, sec: 1.8, pri: 1 }); }
  if (!go && ((o && o !== m) || q.fc) && !SUDDEN.test(c) && LATE.length < 2 * SIMANIM.late) { // geste adressé : il se tourne d'abord, le geste part ensuite (0,8 s au plus)
    const w = {}, p = o && o !== m && PAIR.test(c) ? o : null; if (!faceToward.ready(m, w, 0, p)) { LATE.push({ q, i: u.entityId - 1, m, t: 0, w, o: p }); return null; }
  }
  if (q.cd) cd[c] = S.t + q.cd;
  const e = R.play(m, c, undefined, q.o || undefined);
  if (e && q.act) { u.anim = c; u.t = 0; u.actOn = null; } // geste qui occupe : la marche automatique attend sa fin (anim3d.js)
  return e;
}

function busyFighting(s, i) { return !!s.combat && !!(getNpc(s, i, N).bitFlags & FL.COMBAT); }

// Joue un ordre sur un être (indice i, mesh m). Rend vrai s'il est parti.
function run(app, s, q, i, m, go) {
  if (!human(m) || !simGestures.able(s, i)) return false;
  if (q.brace) return brace(app, s, q, m);
  if (q.stg !== undefined) return !!(q.d[0] || q.d[1] ? stagger(m, q.d[0], q.d[1], q.stg) : stagger.from(m, null, q.stg));
  if (q.pa) { m.userData.koV = 0; playAction(m, q.pa); return true; }
  if (busyFighting(s, i) && !/^(stumble|land_\w+|fall_air|vault)$/.test(q.c)) return false; // en plein combat : seuls les gestes du corps qui tombe
  return !!gest(app, s, q, m, go);
}

function around(app, s, x, y, r) { // les gens à r m de la case (x, y) : PNJ proches et héros, quatre au plus
  const L = app.ctx.npcLife, out = [], wx = x * CM, wz = y * CM, pm = meshOf(app, s.playerIdx);
  const all = (L ? L.near.map((it) => it.mesh) : []).concat(pm ? [pm] : []);
  for (const m of all) { if (out.length < 4 && human(m) && Math.hypot(m.position.x - wx, m.position.z - wz) <= r) out.push(m); }
  return out;
}

function put(app, s, q) {
  if (q.door) { doorTouch(app, q.door[0], q.door[1]); return; }
  if (q.at) { for (const m of around(app, s, q.at[0], q.at[1], q.at[2])) run(app, s, q, m.userData.entityId - 1, m); return; }
  const m = meshOf(app, q.i); if (!m) return;
  if (q.late) { if (LATE.length < SIMANIM.late) LATE.push({ q, i: q.i, m, t: q.late }); return; }
  run(app, s, q, q.i, m);
}

function flair(app, s, e) { // le génie qui vient de tuer fait tournoyer sa lame, une fois le coup fini
  if (!ok(e.by) || e.late || e.by === e.idx) return;
  const r = askAnim('rankOf', s, e.by); if (r === null || !rankStyle(r).flair) return;
  const m = meshOf(app, e.by); if (m && LATE.length < SIMANIM.late) LATE.push({ q: { c: 'flourish', f: -1, cd: 6 }, i: e.by, m, t: 0.7 });
}

// Événements du cœur (anim_live.feedAnimFx, en tête).
export function feedSimAnim(app, ev) {
  S.app = app; if (!SIMANIM.on) return;
  if (!S.ld) { S.ld = 1; loadAnimLinks(); }
  const s = app.state; feedFight(app, ev); feedStage(app, ev); feedSpells(app, ev); feedEnd(app, ev); feedBeast(app, ev); feedMob2(app, ev); feedP2(app, ev); feedBrag(app, ev); feedCling(app, ev); // coups selon le style et la zone, défense selon le coup, instant du contact (fight_fx.js) ; sidéré, puits, taverne, dispute (talk_more.js)
  const duo = feedDuo(app, ev);
  for (const e of ev) {
    if (duo.has(e)) continue; // joué à deux (duo_fx.js)
    if (e.t === 'death') { flair(app, s, e); continue; }
    if (feedWaitFx.reads.test(e.t)) { feedWaitFx(app, e); continue; } // ceux qui attendent le héros se plaignent, font du feu
    if (feedMateFx.reads.test(e.t)) { feedMateFx(app, e); continue; } // les compagnons parlent, montrent, se relaient (mate_fx.js)
    const L = simGestures(e, s); for (let k = 0; k < L.length; k++) put(app, s, L[k]);
  }
  return duo;
}

// Chaque image (anim_live.stepAnimLive, à la fin).
export function stepSimAnim(ctx, s, dt) {
  S.t += dt; if (!SIMANIM.on) return;
  for (let k = LATE.length - 1; k >= 0; k--) { const d = LATE[k]; if ((d.t -= dt) > 0 || (d.w && d.m.parent && !faceToward.ready(d.m, d.w, dt, d.o))) continue; LATE.splice(k, 1); if (S.app) run(S.app, s, d.q, d.i, d.m, !!d.w); }
  if (S.app) { stepBodies(S.app, dt); stepStage(S.app, dt); stepSpellFx(S.app, dt); } stepFight(ctx, s, dt); stepMore(ctx, s, dt); stepRing(ctx, s, dt); stepEnd(ctx, s, dt); stepBeastEnv(ctx, s, dt); stepMobEnv(ctx, s, dt); stepHeed(ctx, s, dt); stepBrag(ctx, s, dt); stepClingFx(ctx, s, dt); stepHitMarks(ctx, dt); stepEnvTouch(ctx, s, dt); stepHandNear(ctx, s, dt); if (ctx.animLive) stepGait(ctx, s, ctx.animLive, dt); // poids, armure, sac : la démarche de chacun (gait_feed.js)
  if (ctx.animLive) stepHeroWait(ctx, s, ctx.entityMeshes.get(s.playerIdx + 1), ctx.animLive); // le joueur a lâché les commandes
  stepDuo(ctx, s, dt); // en dernier : la place à deux passe devant celle de l'ouvrage, du mur, du banc
}
feedSimAnim.clock = () => S.t;
