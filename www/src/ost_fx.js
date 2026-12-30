// www/src/ost_fx.js — La guerre qu'on entend et qu'on ressent (rendu) : cors des départs et des assauts, tocsin d'un bourg serré, bélier contre le bois, porte qui
// éclate, plan court sur la brèche. Aucun état de jeu : tout vient des événements 'ost' du cœur (ost_tick.js).
import { getNpc } from './state.js';
import { playAt } from './audio.js';
import { spawnParticles } from './vfx3d.js';
import { spawnDebris } from './vfx_physics.js';
import { SETTLEMENTS } from './settlement.js';
import { hapticTap } from './native_bridge.js';

const C = 2, P = {}, HEAR = 70; // cases
const SND = { // [clé, volume, hauteur, retard (s)]
  raise: [['syn_toll', 0.8, 1, 0], ['syn_toll', 0.7, 1, 1.4]], depart: [['syn_horn', 1, 1, 0]], siege: [['syn_horn', 1, 0.85, 0], ['syn_toll', 0.9, 1, 1.6]], battle: [['syn_horn', 0.9, 1.1, 0]], storm: [['syn_horn', 1, 1.05, 0], ['syn_horn', 0.9, 1.25, 1.1]],
  sortie: [['syn_horn', 0.9, 1.3, 0]], betrayed: [['syn_toll', 1, 1.2, 0], ['syn_toll', 1, 1.2, 0.7]], rise: [['syn_toll', 1, 1.15, 0], ['syn_toll', 1, 1.15, 0.7], ['syn_toll', 1, 1.15, 1.4]], ram_hit: [['syn_thud', 1, 0.8, 0], ['wood_break', 0.45, 0.75, 0.05]], breach: [['wood_shatter', 1, 0.7, 0], ['wood_break', 1, 0.7, 0.12], ['syn_thud', 1, 0.7, 0.3]],
  repelled: [['syn_horn', 0.8, 0.8, 0]], lift: [['syn_horn', 0.8, 0.8, 0]], freedtown: [['syn_toll', 0.9, 1.3, 0], ['syn_toll', 0.9, 1.3, 0.9]], back: [['syn_horn', 0.7, 1, 0]]
};
const atHome = /^(raise|depart|back)$/, later = (f, t) => (t ? setTimeout(f, t * 1000) : f());
// Où l'entendre : le lieu du fait, sinon le bourg qu'il touche.
const placeOf = (e) => { if (e.x !== undefined) return [e.x, e.y]; const T = SETTLEMENTS[atHome.test(e.k) ? e.town : e.to]; return T ? [T.x, T.y] : null; };

export function feedOstFx(app, ev) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !(s.playerIdx >= 0) || typeof document === 'undefined') return 0; let k = 0;
  for (const e of ev) {
    if (e.t !== 'ost') continue; const L = SND[e.k], at = L && placeOf(e); if (!at) continue; getNpc(s, s.playerIdx, P); const d = Math.max(Math.abs(P.gridX - at[0]), Math.abs(P.gridY - at[1])); if (d > HEAR) continue; k++;
    for (const [key, v, pr, t] of L) later(() => playAt(key, at[0] * C, 3, at[1] * C, v, pr), t);
    if (e.k !== 'ram_hit' && e.k !== 'breach') continue; const q = (ctx.gateProps || []).find((g) => g.g && Math.abs(g.g.x - e.x) < 2 && Math.abs(g.g.y - e.y) < 2); if (q && q.dr) q.dr.sh = e.k === 'breach' ? 2 : 1; if (ctx.osts) for (const r of ctx.osts.ram.values()) r.userData.hit = 1;
    if (d > 26) continue; if (ctx.vfx && q) spawnParticles(ctx.vfx, e.k === 'breach' ? 'dust' : 'wood_chips', e.x * C, q.a ? q.a.position.y + 1.2 : 1.2, e.y * C, e.k === 'breach' ? 26 : 8); if (e.k === 'breach' && ctx.phys) spawnDebris(ctx.phys, e.x * C, q && q.a ? q.a.position.y + 1 : 1, e.y * C, 14, 4.5, 0x3d2b1c); app.shake = Math.max(app.shake || 0, d < 10 ? (e.k === 'breach' ? 0.55 : 0.22) : 0.1); if (e.k === 'breach') { hapticTap('heavy'); if (!s.combat) s.events.push({ t: 'cine_focus', x: e.x, y: e.y, k: 2, sec: 2.6, tick: s.tick }); }
  }
  return k;
}
