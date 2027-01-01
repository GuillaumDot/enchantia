// www/src/said_fx.js — Les phrases que les gens se disent (rendu), une par une : la bulle, les corps et les mains. File du cœur : npc_meet
// .takeSaid (phrases annotées par npc_halt.stepHalt : to, g ; entre habitants, show : ce que le héros en saisit, listen.js) et npc_halt.haltPair.mute (hors de portée d'oreille : le geste sans la bulle).
// Celui qui parle attend que les deux corps soient arrêtés, 1,2 s au plus ; puis chatLook les tourne l'un vers l'autre, le geste vient avec la
// phrase. Le héros, lui, n'est ni déplacé ni tourné par une phrase (sauf la rencontre : npc_meet). Hélé de loin : un geste de la main.
import { takeSaid } from './npc_meet.js';
import { haltPair } from './npc_halt.js';
import { bondOf } from './npc_bonds.js';
import { showBark } from './npc_barks.js'; import { lendEar } from './listen.js';
import { chatLook, holdLook } from './body_focus.js';

export const SAID = Object.freeze({ wait: 1.2, near: 3.2, far: 6.5, still: 0.35, talk: 2.4 }); // s d'attente au plus ; m entre deux arrêtés ; m au-delà : la bulle seule ; m/s ; s de parole
const dist = (a, b) => Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);

// Où le héros regarde et s'il court, pour savoir qui il écoute (listen.js) : le centre de l'écran, et son corps. Rend son corps.
function ear(ctx, s) {
  const m = ctx.entityMeshes.get(s.dv.getUint32(s.playerIdx * 64, true)), u = m && m.userData, e = ctx.camera && ctx.camera.matrixWorld.elements; if (!u || !e) return null;
  const y = u.mv ? u.mv.yaw : m.rotation.y, d = Math.hypot(e[8], e[10]) || 1; lendEar(s, -e[8] / d, -e[10] / d, Math.sin(y), Math.cos(y), u.spd > 3, ctx.talkBody ? ctx.talkBody.idx : -1); return m;
}

// Une image (npc_life.updateNpcLife). L : ctx.npcLife (b : bulles, near : PNJ proches, said : phrases en attente d'être dites).
export function saidFx(ctx, L, s, dt) {
  const W = L.said || (L.said = []), of = (i) => (i >= 0 && i < s.npcCount ? ctx.entityMeshes.get(s.dv.getUint32(i * 64, true)) : null);
  const me = ear(ctx, s); for (const q of takeSaid(s)) W.push({ q, t: 0 });
  for (const q of haltPair.mute(s)) W.push({ q, t: 0 });
  for (let k = 0; k < W.length; k++) {
    const w = W[k], q = w.q, m = of(q.i), o = of(q.to), hero = q.to === s.playerIdx, pair = m && o && m.visible && o.visible && !s.combat && !q.call && q.i !== s.playerIdx && (!hero || q.meet);
    if (pair && (w.t += dt) < SAID.wait && (m.userData.spd > SAID.still || (!hero && o.userData.spd > SAID.still) || dist(m, o) > SAID.near)) continue; // il finit son pas
    W.splice(k--, 1); if (m && q.text && (m.visible || (q.to === s.playerIdx && showBark.there(m)))) say(ctx, L, s, q, m, o && o.visible ? o : null, me);
  }
}

function say(ctx, L, s, q, m, o, me) {
  const u = m.userData, hero = q.i === s.playerIdx || q.to === s.playerIdx, h = q.i * 31 + q.text.length, H = L.b && L.b.hush;
  if (H && H[3] && !hero && Math.hypot(m.position.x - H[0], m.position.z - H[1]) < H[2]) return; // devant qui parle, une causerie entre habitants se tait aussi (moot_fx.js) ; autour du seul pilori, on cause
  const two = q.show !== undefined, t = two ? q.show : q.text; // entre habitants : tout, des bribes, ou rien (un murmure et des gestes)
  if (!q.mute && t) showBark(L.b, m, t, false, 0, two ? showBark.HEARD : q.to ?? -1, two && t !== q.text); if (two && t && me) holdLook(me, { m, sec: SAID.talk, pri: 0, h: 1.6 }); // le héros tourne la tête vers qui il écoute
  u.talkT = SAID.talk; if (!(u.fgT > 4)) u.fgT = 4; // pas de petit geste d'attente par-dessus la phrase
  if (!o || s.combat || dist(m, o) > (q.call ? 99 : SAID.far)) { if (!s.combat) chatLook.say(m, q.text, '', h); return; }
  if (hero && !q.meet) { // la main de celui qui parle, les yeux sur l'autre ; le héros reste où il est, tourné où il veut
    const R = u.rig; if (q.i === s.playerIdx) return;
    holdLook(m, { m: o, sec: 3, pri: q.call ? 1 : 2, face: !q.call }); chatLook.say(m, q.text, '', h, q.g); if (q.g && q.call && R && ctx.animLive) u.grAt = ctx.animLive.t; // hélé : il l'a déjà salué de loin
    return;
  }
  const bd = hero ? '' : bondOf(s, q.i, q.to); chatLook(L, m, o, q.text, h, q.tone || (q.g || bd === 'rival' ? 'cold' : bd === 'kin' || bd === 'friend' ? 'warm' : ''), q.g);
}
