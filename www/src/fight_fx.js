// www/src/fight_fx.js — Le combat joué au bon instant : le coup part selon le style et la zone visée, l'impact tombe quand la lame
// ou le poing arrive (pas avant), la défense part juste assez tôt pour être en place, le corps encaisse selon la force du coup.
//  - feedFight (anim_sim.feedSimAnim, en tête) : choisit le coup de l'attaquant (fight_style.strikeOf -> u.strike, lu par
//    anim_graph) et la défense de la cible (defendOf), calcule l'instant du contact (évènement « hit » du clip, vitesse du geste) ;
//  - fightLate(app, e, fn) : fx_router et anim_live y passent ce qui doit attendre le contact (sang, étincelles, sursaut, chiffres) ;
//    fightLate.def(e) : la défense est déjà jouée (pas d'esquive ni de parade par défaut) ;
//  - stepFight (anim_sim.stepSimAnim) : fait partir ce qui attend, et pose la garde de chacun selon son arme (u.guard, anim_flow).
// Coup lourd (combat_blow : « blow ») : sursaut fort, glissade en arrière si le coup repousse, chute au contact s'il renverse.
// Assommé (« ko ») : il s'effondre au contact ; réveillé (« ko_wake ») : il se relève. Empoisonné : il a un haut-le-cœur.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { libInfo } from './anim_lib.js';
import { flowPlay } from './anim_flow.js';
import { playAction } from './anim3d.js';
import { faceToward } from './loco.js';
import { armOf } from './combat_body.js';
import { guardOf } from './combat_guard.js';
import { spawnSparks } from './vfx_weather.js';
import { TOUCH } from './anim_touch.js';
import { strikeOf, defendOf, guardOf as stanceOf, LEAD, metalOf, famOf } from './fight_style.js';
import { guarding } from './combat_env.js'; import { guardUp } from './guard_up.js';
import { partsOf, zoneOf } from './arm_parts.js'; import { zoneAt } from './gfx_grip_heft.js';
import { strikeAt, halt } from './strike_fx.js'; import { guardDir, guardClip, cutOf, HEAVY } from './fight_read.js';
import { SPECIES } from './beast_gait.js'; import { contactOf, reachZ, BSTRIKE, MOBP } from './mob_pose.js'; import { packCue, feedMob } from './mob_fx.js';
import { deflect, stepHitBody } from './hit_body.js'; import { stagger, stepStagger } from './stagger_fx.js'; import { tireAdd, stepTire } from './fight_tire.js'; import { upOf } from './hit_read.js';

const FL = MATH_CAPS.FLAGS, N = {}, N2 = {}, Q = [], DL = new WeakMap(), DEF = new WeakSet(), LAST = new Map(); // LAST : délai du dernier coup reçu par chacun, ce lot-ci
export const FIGHTFX = { on: 1, ev: 0.36, max: 1.4, min: 0.04, every: 0.4, lunge: 1.5, foot: 1 }; // contact par défaut (clip sans « hit »), délai au plus, garde revue toutes les 0,4 s
const S = { app: null, t: 0, g: 0 };
const human = (m) => !!(m && m.parent !== null && m.userData.rig && m.userData.rig.flow && !m.userData.beast);
const meshOf = (app, i) => (i >= 0 ? app.ctx.entityMeshes.get(i + 1) : null);
const rel = (m, o) => { const a = Math.atan2(o.position.x - m.position.x, o.position.z - m.position.z) - m.rotation.y; return Math.atan2(Math.sin(a), Math.cos(a)); };
const shieldOf = (s, i) => !!guardOf(s, i).shield; // bouclier porté, ou vu sur lui (combat_guard)
const later = (t, fn) => { Q.push({ t, fn }); };
const heftK = (u) => Math.max(0, Math.min(1, (1 - (u.hvRate || 1)) / 0.28)); // arme lourde pour ce bras (gfx_grip_heft : u.hvRate)
const PARRY = /^(parry|block)/, EVADE = /^(dodge|duck|slip|hop)/, BACK = { back: 1, n: 2 }, FINISHER = /^finish_/;
function foeNear(s, i) { // un ennemi au contact (relevé urgent)
  const a = getNpc(s, i, N2), h = !!(a.bitFlags & FL.HOSTILE), x = a.gridX, y = a.gridY;
  for (const j of s.combat.slots || []) { if (j < 0 || j === i) continue; const b = getNpc(s, j, N); if (b.bitFlags & FL.ALIVE && !!(b.bitFlags & FL.HOSTILE) !== h && Math.max(Math.abs(b.gridX - x), Math.abs(b.gridY - y)) <= 1) return true; }
  return false;
}
const upKey = (s, i, u, urgent) => { const n = getNpc(s, i, N2); return upOf(n.hp, n.maxHp, ((n.injuryFlags | 0) | (u.injury | 0)) & 15, n.fatigue, urgent); }; // se relever : blessé, vite, lent (hit_read)

function contact(u, n) { // temps jusqu'à l'instant où le coup porte : marque « hit » du clip lue à travers anticipation et frappe (strike_fx), vitesse selon la maîtrise (flowPlay.rate)
  const I = libInfo(n), ev = I && I.ev.length ? I.ev[0][0] : FIGHTFX.ev, r = (flowPlay.rate ? flowPlay.rate(u, n) : 1) * ((I && I.src && I.src.rate) || 1);
  return Math.min(FIGHTFX.max, strikeAt(u, n, ev) / Math.max(0.5, r) + strikeAt.wait(u)); // un coup lourd qui finit sa course retarde le suivant
}
const gin = (m) => m.userData.gin || (m.userData.gin = { t: -9, part: 0, cut: 0, rel: 0 }); // dernière menace vue (garde tournée vers elle, fight_read.guardDir)

function defend(m, a, d, metal, dk) { // la défense part ; au contact : les deux lames reculent (hit_body.deflect), étincelles et bruit du fer si c'est fer contre fer
  const R = m.userData.rig; faceToward(m, a.position.x, a.position.z);
  if (fightLate.onDef) d = fightLate.onDef(m, a, d) || d; // parade retenue pour la riposte, esquive qui déplace le corps ou roulade (fight_more.js)
  if (!R.play(m, R.has(d) ? d : 'dodge', rel(m, a))) return;
  if (metal || PARRY.test(d)) later(LEAD[d] || 0.14, () => iron(m, a, d, metal, dk));
}
function iron(m, a, d, metal, dk) { // lames qui reculent, étincelles
  if (m.parent === null) return; if (PARRY.test(d)) deflect(m, a, dk || undefined); if (!metal) return; const x = m.position.x + (a.position.x - m.position.x) * 0.35, z = m.position.z + (a.position.z - m.position.z) * 0.35;
  spawnSparks(S.app.ctx, x, m.position.y + 1.25, z); if (TOUCH.play) TOUCH.play('parry', m);
}

// Sans geste de série : un coup du style qui montre la zone ordinaire de l'arme (l'épée taille, la dague pique), celle que le cœur a comptée.
function pick(au, base, key, part) {
  const P = partsOf(key); let n = '';
  for (let k = 0; k < 4; k++) { n = strikeOf(base, part, (au.combo = (au.combo | 0) + 1)); if (!P || zoneOf(P, n) === P.z[0]) break; }
  return n;
}
// Une bête frappe : le contact tombe au milieu du temps actif de son geste (mob_pose), elle bondit jusqu'à portée de crocs ou de patte,
// arrêt sur l'impact pour les deux corps (de près seulement) ; l'homme visé esquive juste avant ; le loup suivant de la meute s'apprête.
function beastBlow(app, s, e, a, m, blow) {
  const u = a.userData, R = u.rig, S = SPECIES[u.kind], st = S ? S.atk : /^(wyrm|eel)$/.test(u.kind) ? 'wyrm' : 'bite', H = fightLate.held ? fightLate.held(e, a) : null, t = H ? H.t : contactOf(st); if (!m || !R) return;
  DL.set(e, { t, k: blow ? (blow.f >= 1.2 ? 1 : 0) : 0, back: blow && blow.back, fin: e.fin, limb: e.limb, blow }); LAST.set(e.d, t);
  const hd = R.P && R.P.head && R.rest ? R.rest.get(R.P.head) : null, fz = hd ? (hd.z + (R.info.muz ? R.info.muz[1] : 0.2)) * (a.scale.x || 1) : 0.8; // le bout du museau
  if (!H) lunge(a, m, 'beast', '', t, fz + reachZ(st) - 0.6);
  if (e.t === 'hit') later(t, () => { halt(m, 0); if (u.lodNear && a.parent !== null) R.hs = MOBP.stop; const v = m.userData; if (v.beast && v.lodNear && v.rig) v.rig.hs = MOBP.stop; });
  else if (human(m) && fightLate.pre && fightLate.pre(e.d)) DEF.add(e); else if (human(m) && !(getNpc(s, e.d, N).bitFlags & FL.ASLEEP)) { DEF.add(e); later(Math.max(0, t - 0.14), () => { if (m.parent !== null) defend(m, a, 'dodge', false, null); }); }
  packCue(app, s, e.a, e.d, t + BSTRIKE[st][1] * 0.5); // le suivant s'apprête quand le premier récupère
}

function strike(app, s, e, blow) { // un coup (touché, paré ou manqué) d'un humain sur un autre
  const a = meshOf(app, e.a), m = meshOf(app, e.d); if (e.env) return;
  if (a && a.userData.beast && a.parent !== null) { beastBlow(app, s, e, a, m, blow); return; }
  if (!human(a)) return;
  const au = a.userData, w = armOf(s, e.a), base = w.base, key = partsOf.key(w); let n = e.clip && au.rig.has(e.clip) ? e.clip : pick(au, base, key, e.part); // le geste de la série (combo.js)
  const H = fightLate.held ? fightLate.held(e, a) : null, P = H ? H.n : fightLate.pick ? fightLate.pick(s, e, a, m, base, n) : null; if (P) n = P; // H : le geste retenu pendant la lecture est déjà parti (sf_body.js) // achever un homme à terre, riposter après une parade (fight_more.js)
  if (au.rig.has(n)) au.strike = n; au.stkM = (e.fin ? 1 : 0) | (e.t === 'miss' ? 2 : 0) | (au.ripK ? 4 : 0); // coup final, coup dans le vide, riposte (strike_fx)
  const c = au.strike || n, t = H ? H.t : contact(au, c), k = blow ? (blow.f >= 2.2 ? 2 : blow.f >= 1.2 ? 1 : 0) : 0, hk = Math.max(k, e.fin || HEAVY.test(c) ? 1 : 0, FINISHER.test(c) ? 2 : 0);
  DL.set(e, { t, k: Math.max(k, e.fin ? 1 : 0), back: blow && blow.back, fin: e.fin, limb: e.limb, blow }); LAST.set(e.d, H ? Math.max(t, LAST.get(e.d) || 0) : t); if (m && !H) lunge(a, m, famOf(base), n, t, zoneAt.reach(key, n));
  if (m && fightLate.onBlow) fightLate.onBlow(a, m, c, t, e); // corps à corps : la main saisit la nuque (fight_ring.js)
  if (e.t === 'hit' && m) { const go = () => { halt(a, hk); halt(m, hk); }; if (t > FIGHTFX.min) later(t, go); else go(); } // hit-stop des deux corps au contact (fight_read.stopOf)
  if (m && human(m)) { const g = gin(m); g.t = S.t; g.part = e.part | 0; g.cut = cutOf(c) | 16; g.rel = rel(m, a); }
  tireAdd(a, hk ? 'heavy' : 'blow', heftK(au)); if (e.t === 'hit' && e.dmg) tireAdd(m, 'hit'); // l'échange use (fight_tire)
  if (!m || !human(m) || getNpc(s, e.d, N).bitFlags & FL.ASLEEP || (e.t === 'hit' && e.dmg)) return;
  const gk = guarding(s, e.d) ? guardUp(s, e.d).k : ''; // en Parade : le geste dit ce que dit le journal (guard_up.js) : la lame pare, le bouclier bloque
  const d = defendOf(n, e.part, armOf(s, e.d).base, shieldOf(s, e.d) || gk === 'shield', e.t === 'hit' || gk === 'blade', hash2D(e.d, s.tick >>> 4) >>> 0);
  const cc = cutOf(c), mu = m.userData, dk = { k, shield: /^block/.test(d), dl: (mu.hvRate || 1) > (au.hvRate || 1), s: (cc & 2 ? -1 : 1) * (cc & 8 ? -1 : 1), lefty: !!(au.bear && au.bear.hand === 'l') };
  const pre = fightLate.pre ? fightLate.pre(e.d) : ''; if (pre) { DEF.add(e); if (pre !== 'busy') later(t, () => iron(m, a, pre, e.t === 'miss' && metalOf(n, pre), dk)); return; } // il avait déjà levé sa garde ou quitté sa place
  tireAdd(m, EVADE.test(d) ? 'dodge' : 'parry');
  DEF.add(e); later(Math.max(0, t - (LEAD[d] || 0.14)), () => { if (m.parent !== null) defend(m, a, d, e.t === 'miss' && metalOf(n, d), dk); });
}

// Événements du cœur (anim_sim.feedSimAnim, avant anim_live et fx_router).
export function feedFight(app, ev) {
  S.app = app; if (!FIGHTFX.on) return;
  const s = app.state; let B = null; LAST.clear(); feedMob(app, ev); // fausse charge d'une bête, appel de la meute (mob_fx)
  for (const e of ev) if (e.t === 'blow') (B || (B = new Map())).set(e.a * 4096 + e.d, e);
  for (const e of ev) if ((e.t === 'hit' || e.t === 'miss') && e.a >= 0) strike(app, s, e, B && B.get(e.a * 4096 + e.d)); // les coups d'abord : leur instant de contact
  for (const e of ev) {
    const t = e.t;
    if (t === 'fall' && ev.some((x) => x.t === 'climb_fall' && x.idx === e.idx)) continue; // tombé d'une paroi, jambe brisée : à terre au contact du sol, pas en l'air (climb_drop.js)
    if (t === 'fall' || t === 'ko') { const m = meshOf(app, e.idx); if (!human(m)) continue; // il tombe quand le coup arrive, pas avant
      if (t === 'ko') m.userData.koV = 1; // assommé : il tombe sans un réflexe (clips_fall.knock_out)
      const go = () => { m.userData.lateFall = 0; if (m.parent !== null) playAction(m, 'down'); };
      m.userData.lateFall = 1; if (!fightLate.at(e.idx, go, 0.05)) go(); }
    else if (t === 'ko_wake') { const m = meshOf(app, e.idx); if (human(m)) { const u = m.userData; u.koV = 0; u.upK = upKey(s, e.idx, u, !!s.combat && (e.idx === s.playerIdx || foeNear(s, e.idx))); later(0.4, () => playAction(m, 'wake')); } }
    else if (t === 'poisoned') { const m = meshOf(app, e.idx); if (human(m)) later(0.6, () => m.userData.rig.play(m, 'retch')); }
    else if (t === 'intent_ai' && e.kind === 'attack') { const m = meshOf(app, e.d), a = meshOf(app, e.a); if (human(m) && a) { const g = gin(m); g.t = S.t; g.part = 0; g.cut = 0; g.rel = rel(m, a); } } // annoncé : la garde se tourne vers lui
    else if (t === 'coat') { const m = meshOf(app, e.idx); if (human(m)) m.userData.rig.play(m, 'sharpen', undefined, { for: 1.6 }); } // il enduit la lame
  }
}

// Ce qui doit attendre le contact : rend vrai s'il est mis en attente (fn sera appelée au contact), faux s'il faut le faire tout de suite.
export function fightLate(app, e, fn) {
  const d = DL.get(e); if (!d || d.t <= FIGHTFX.min) return false;
  later(d.t, () => { const m = meshOf(app, e.d); if (m && d.k) { m.userData.hitK = Math.max(m.userData.hitK | 0, d.k); if (d.back && !stagger.from(m, meshOf(app, e.a), d.k, BACK)) m.userData.push = 0.45; } fn(); }); // repoussé : il recule à pas comptés (stagger_fx)
  return true;
}
fightLate.def = (e) => DEF.has(e); fightLate.time = contact; fightLate.iron = iron; fightLate.lunge = (...a) => lunge(...a); fightLate.defend = (m, a, d) => defend(m, a, d, false, null); fightLate.arm = (w, n) => zoneAt.reach(partsOf.key(w), n); // Le Souffle (sf_body.js)
fightLate.blow = (e) => { const d = DL.get(e); return (d && d.blow) || null; }; // l'événement « blow » de ce coup : zone, matière, force (hit_mark)
fightLate.at = (i, fn, plus = 0) => { const t = LAST.get(i); if (!(t > FIGHTFX.min)) return false; later(t + plus, fn); return true; }; // ce qui suit le dernier coup reçu par i (chute, mort)

// Fente : l'attaquant franchit l'écart jusqu'à porter (allonge du bras, de l'arme ou de la jambe), tient, puis revient sur sa case.
const REACH = { fists: 0.55, dagger: 0.75, blade: 1.2, heavy: 1.25, pole: 1.9, staff: 1.6, ranged: 0.55 }, LREACH = { kick: 1, kick_round: 1, kick_low: 0.9, knee_strike: 0.45, elbow_strike: 0.45, pommel_strike: 0.6, shield_bash: 0.55, staff_butt: 1 };
const LG = new Set(), sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
function lunge(a, m, fam, clip, t, zr) { // zr : distance de la main à la zone de l'arme qui frappe (c'est le fil ou la pointe qui arrive, pas la garde)
  const dx = m.position.x - a.position.x, dz = m.position.z - a.position.z, L = Math.hypot(dx, dz), r = LREACH[clip] || (zr > 0 ? 0.6 + zr : REACH[fam]) || 0.6;
  if (L > 4.5 || clip === 'attack_bow') return; const d = Math.min(FIGHTFX.lunge, Math.max(0, L - 0.55 - r)); if (d < 0.08) return;
  a.userData.lgo = { x: dx / L, z: dz / L, d, t: 0, ta: Math.max(0.12, t * 0.9), tb: t + 0.12 }; LG.add(a);
}
function stepLunge(dt) {
  for (const a of LG) { const g = a.userData.lgo, u = a.userData; g.t += dt;
    const f = g.t < g.tb ? sm(g.t / g.ta) : 1 - sm((g.t - g.tb) / 0.5); if (a.parent === null || (f <= 0 && g.t > g.tb)) { u.lng = null; u.lgo = null; LG.delete(a); continue; }
    const o = u.lng || (u.lng = [0, 0]); o[0] = g.x * g.d * f; o[1] = g.z * g.d * f; }
}
// Jeu de jambes entre deux coups : on tourne autour, on plonge sous la garde, on feinte, on avance d'un pas puis on revient.
const FOOT = { fists: ['bob_weave', 'circle_l', 'circle_r', 'step_in', 'feint', 'step_back'], heavy: ['circle_l', 'circle_r', 'step_back'], ranged: ['step_back', 'circle_l', 'circle_r'] }, FOOT0 = ['circle_l', 'circle_r', 'step_in', 'feint', 'step_back'];
const FW = new WeakMap();
function footwork(s, m, i, fam) {
  const u = m.userData, F = u.rig.flow, nx = FW.get(m) || 0; if (S.t < nx || (F && F.busy > 0) || (u.spd || 0) > 0.3 || u.lgo || u.lateFall) return;
  const h = hash2D(i, (S.t * 4) | 0) >>> 0, L = FOOT[fam] || FOOT0; FW.set(m, S.t + 1.3 + (h % 170) / 100);
  const c = L[(h >>> 8) % L.length]; if (nx && !(getNpc(s, i, N).bitFlags & FL.ASLEEP) && !(fightLate.onFoot && fightLate.onFoot(m, i, c))) u.rig.play(m, c); // la feinte : l'arme part pour de bon (fight_more.js)
}

// Chaque image (anim_sim.stepSimAnim).
export function stepFight(ctx, s, dt) {
  S.t += dt;
  let due = null; for (let k = 0; k < Q.length; k++) if ((Q[k].t -= dt) <= 0) (due || (due = [])).push(Q.splice(k--, 1)[0]);
  if (due) for (const q of due.sort((a, b) => a.t - b.t)) q.fn(); // dans l'ordre où cela arrive : le sursaut du coup, puis la mort (à l'envers, une bête tuée se relevait)
  if (LG.size) stepLunge(dt);
  stepStagger(dt); stepHitBody(dt); stepTire(ctx, s, dt);
  if (!s.combat) return; const fw = (S.g -= dt) <= 0; if (fw) S.g = FIGHTFX.every;
  for (const i of s.combat.slots || []) { const m = i >= 0 ? ctx.entityMeshes.get(i + 1) : null; if (!human(m)) continue; const b = armOf(s, i).base, u = m.userData;
    if (fw) { const f = famOf(b), sh = shieldOf(s, i), g = guardClip(f, sh, guardDir(u.gin, S.t)); u.guard = g && u.rig.has(g) ? g : stanceOf(b); u.guardT = guardClip.T(f, sh); u.upK = upKey(s, i, u, i === s.playerIdx || foeNear(s, i)); } // garde de son arme, tournée vers ce qui menace (haut, gauche, droite)
    if (FIGHTFX.foot) footwork(s, m, i, famOf(b)); } // chacun son jeu de jambes
}
