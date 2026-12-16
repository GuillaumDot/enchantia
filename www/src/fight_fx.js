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
import { strikeOf, defendOf, guardOf as stanceOf, LEAD, metalOf } from './fight_style.js';
import { guarding } from './combat_env.js'; import { guardUp } from './guard_up.js';

const FL = MATH_CAPS.FLAGS, N = {}, Q = [], DL = new WeakMap(), DEF = new WeakSet(), LAST = new Map(); // LAST : délai du dernier coup reçu par chacun, ce lot-ci
export const FIGHTFX = { on: 1, ev: 0.36, max: 0.7, min: 0.04, every: 0.4 }; // contact par défaut (clip sans « hit »), délai au plus, garde revue toutes les 0,4 s
const S = { app: null, t: 0, g: 0 };
const human = (m) => !!(m && m.parent !== null && m.userData.rig && m.userData.rig.flow && !m.userData.beast);
const meshOf = (app, i) => (i >= 0 ? app.ctx.entityMeshes.get(i + 1) : null);
const rel = (m, o) => { const a = Math.atan2(o.position.x - m.position.x, o.position.z - m.position.z) - m.rotation.y; return Math.atan2(Math.sin(a), Math.cos(a)); };
const shieldOf = (s, i) => !!guardOf(s, i).shield; // bouclier porté, ou vu sur lui (combat_guard)
const later = (t, fn) => { Q.push({ t, fn }); };

function contact(u, n) { // temps jusqu'à l'instant où le coup porte : marque « hit » du clip, vitesse selon la maîtrise (flowPlay.rate)
  const I = libInfo(n), ev = I && I.ev.length ? I.ev[0][0] : FIGHTFX.ev, r = (flowPlay.rate ? flowPlay.rate(u, n) : 1) * ((I && I.src && I.src.rate) || 1);
  return Math.min(FIGHTFX.max, ev / Math.max(0.5, r));
}

function defend(m, a, d, metal) { // la défense part ; au contact : étincelles et bruit du fer si c'est fer contre fer
  const R = m.userData.rig; faceToward(m, a.position.x, a.position.z);
  if (!R.play(m, R.has(d) ? d : 'dodge', rel(m, a))) return;
  if (metal) later(LEAD[d] || 0.14, () => { if (m.parent === null) return; const x = m.position.x + (a.position.x - m.position.x) * 0.35, z = m.position.z + (a.position.z - m.position.z) * 0.35;
    spawnSparks(S.app.ctx, x, m.position.y + 1.25, z); if (TOUCH.play) TOUCH.play('parry', m); });
}

function strike(app, s, e, blow) { // un coup (touché, paré ou manqué) d'un humain sur un autre
  const a = meshOf(app, e.a), m = meshOf(app, e.d); if (!human(a) || e.env) return;
  const au = a.userData, base = armOf(s, e.a).base, n = strikeOf(base, e.part, (au.combo = (au.combo | 0) + 1));
  if (au.rig.has(n)) au.strike = n;
  const t = contact(au, au.strike || n), k = blow ? (blow.f >= 2.2 ? 2 : blow.f >= 1.2 ? 1 : 0) : 0;
  DL.set(e, { t, k, back: blow && blow.back }); LAST.set(e.d, t);
  if (!m || !human(m) || getNpc(s, e.d, N).bitFlags & FL.ASLEEP || (e.t === 'hit' && e.dmg)) return;
  const gk = guarding(s, e.d) ? guardUp(s, e.d).k : ''; // en Parade : le geste dit ce que dit le journal (guard_up.js) : la lame pare, le bouclier bloque
  const d = defendOf(n, e.part, armOf(s, e.d).base, shieldOf(s, e.d) || gk === 'shield', e.t === 'hit' || gk === 'blade', hash2D(e.d, s.tick >>> 4) >>> 0);
  DEF.add(e); later(Math.max(0, t - (LEAD[d] || 0.14)), () => { if (m.parent !== null) defend(m, a, d, e.t === 'miss' && metalOf(n, d)); });
}

// Événements du cœur (anim_sim.feedSimAnim, avant anim_live et fx_router).
export function feedFight(app, ev) {
  S.app = app; if (!FIGHTFX.on) return;
  const s = app.state; let B = null; LAST.clear();
  for (const e of ev) if (e.t === 'blow') (B || (B = new Map())).set(e.a * 4096 + e.d, e);
  for (const e of ev) if ((e.t === 'hit' || e.t === 'miss') && e.a >= 0) strike(app, s, e, B && B.get(e.a * 4096 + e.d)); // les coups d'abord : leur instant de contact
  for (const e of ev) {
    const t = e.t;
    if (t === 'fall' || t === 'ko') { const m = meshOf(app, e.idx); if (!human(m)) continue; // il tombe quand le coup arrive, pas avant
      const go = () => { m.userData.lateFall = 0; if (m.parent !== null) playAction(m, 'down'); };
      m.userData.lateFall = 1; if (!fightLate.at(e.idx, go, 0.05)) go(); }
    else if (t === 'ko_wake') { const m = meshOf(app, e.idx); if (human(m)) later(0.4, () => playAction(m, 'wake')); }
    else if (t === 'poisoned') { const m = meshOf(app, e.idx); if (human(m)) later(0.6, () => m.userData.rig.play(m, 'retch')); }
    else if (t === 'coat') { const m = meshOf(app, e.idx); if (human(m)) m.userData.rig.play(m, 'sharpen', undefined, { for: 1.6 }); } // il enduit la lame
  }
}

// Ce qui doit attendre le contact : rend vrai s'il est mis en attente (fn sera appelée au contact), faux s'il faut le faire tout de suite.
export function fightLate(app, e, fn) {
  const d = DL.get(e); if (!d || d.t <= FIGHTFX.min) return false;
  later(d.t, () => { const m = meshOf(app, e.d); if (m && d.k) { m.userData.hitK = Math.max(m.userData.hitK | 0, d.k); if (d.back) m.userData.push = 0.45; } fn(); });
  return true;
}
fightLate.def = (e) => DEF.has(e);
fightLate.at = (i, fn, plus = 0) => { const t = LAST.get(i); if (!(t > FIGHTFX.min)) return false; later(t + plus, fn); return true; }; // ce qui suit le dernier coup reçu par i (chute, mort)

// Chaque image (anim_sim.stepSimAnim).
export function stepFight(ctx, s, dt) {
  S.t += dt;
  for (let k = Q.length - 1; k >= 0; k--) if ((Q[k].t -= dt) <= 0) { const q = Q[k]; Q.splice(k, 1); q.fn(); }
  if (!s.combat || (S.g -= dt) > 0) return; S.g = FIGHTFX.every;
  for (const i of s.combat.slots || []) { const m = i >= 0 ? ctx.entityMeshes.get(i + 1) : null; if (human(m)) m.userData.guard = stanceOf(armOf(s, i).base); } // chacun sa garde
}
