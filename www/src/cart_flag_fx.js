// www/src/cart_flag_fx.js — Une charrette qu'on arrête, vue et entendue (côté rendu et interface). feedFlagFx (world_fx.js) : chacun dit sa
// phrase dans sa bulle (cart_flag.js : l'appel, la réponse, l'affaire faite ; cart_off : le voyageur descend), le fouet claque quand un roulier
// force le passage. seatLift (gfx_world.js, chaque image, après seatDriver) : les voyageurs à bord, le premier sur le banc à côté du
// meneur, le second au hayon, les jambes dehors ; un blessé ou un dormeur est couché dans la caisse ; roues prises, chacun pousse la sienne.
// Il monte d'un élan : du sol à sa place en RISE secondes. État du corps : u.liftS = { id, t, x, y, z }.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { playAt } from './audio.js';
import { lifeToast } from './life_fx.js';
import { showBark } from './npc_barks.js';
import { seatDriver } from './cart_fx.js';
import { FLAG } from './cart_flag.js';
import { OFF, flagLine } from './cart_flag_lines.js';
import { stake } from './stake.js';

const FL = MATH_CAPS.FLAGS, N = {}, RISE = 0.7;

function rise(m, u, c, dt) { // de la route à sa place, sans saut
  const S = u.liftS && u.liftS.id === c.id ? u.liftS : (u.liftS = { id: c.id, t: 0, x: m.position.x, y: m.position.y, z: m.position.z }), p = u.seat; if (S.t >= 1) return 1;
  if (Math.hypot(p.x - S.x, p.z - S.z) > 5) { S.t = 1; return 1; } // il était déjà à bord quand le héros l'a vu
  S.t = Math.min(1, S.t + dt / RISE); const k = S.t * S.t * (3 - 2 * S.t); p.x = S.x + (p.x - S.x) * k; p.z = S.z + (p.z - S.z) * k; p.y = S.y + (p.y - S.y) * k + Math.sin(Math.PI * k) * 0.2; return S.t;
}
// Une image : les voyageurs de la charrette c (maillage o). Retourne leur nombre à l'écran.
export function seatLift(ctx, s, o, c, G, dt = 0.016) {
  if (!c.ps || c.st >= 2) return 0; const B = seatDriver.bench(o); let k = 0;
  for (let j = 0; j < c.ps.length; j++) {
    const i = c.ps[j], e = s.ext[i], m = seatDriver.meshOf(ctx, s, i); if (!m || !m.visible || !e || !e.lift || e.lift[0] !== c.id) continue;
    const n = getNpc(s, i, N), f = n.bitFlags, u = m.userData; if (!(f & FL.ALIVE) || f & (FL.COMBAT | FL.FLEE) || n.gridX !== c.cx || n.gridY !== c.cy) continue;
    const down = f & FL.ASLEEP || n.hp < n.maxHp * FLAG.hurt, sg = ((c.id + j) & 1) * -2 + 1; // le meneur pousse à l'autre roue (seatDriver)
    if (c.bog > 0 && !(f & FL.ASLEEP)) { seatDriver.put(u, o, (B.side - 0.15) * sg, 0, B.back, -sg * Math.PI / 2); u.act = (ctx.time + i) % 2.4 < 1.8 ? 'push' : 'idle_breath'; }
    else {
      if (down) { seatDriver.put(u, o, 0, B.bed, B.back + j * 0.5, Math.PI / 2); u.act = 'sleep_curled'; }
      else if (j === 0) { seatDriver.put(u, o, seatDriver.SIDE, B.seat - 0.45, B.z, 0); u.act = 'sit_tavern'; }
      else { seatDriver.put(u, o, 0, B.bed - 0.28, B.tail, Math.PI); u.act = 'sit_tavern'; }
      rise(m, u, c, dt);
    }
    u.faceT = undefined; G.drv.add(m); G.held.add(m); k++;
  }
  return k;
}

// Un événement (world_fx.feedWorldFx). Retourne 1 si une ligne a été annoncée.
export function feedFlagFx(app, e, near) {
  if (!near || (e.t !== 'cart_flag' && e.t !== 'cart_off' && e.t !== 'cart_dash')) return 0;
  const s = app.state, ctx = app.ctx, B = ctx && ctx.npcLife && ctx.npcLife.b, who = e.t === 'cart_flag' ? e.a : e.idx, dash = e.t === 'cart_dash' || e.k === 'rush';
  const line = e.t === 'cart_flag' ? e.line : e.t === 'cart_off' ? flagLine(OFF[e.how], (e.tick | 0) + e.idx) : '';
  if (B && line && who >= 0 && !(getNpc(s, who, N).bitFlags & FL.ASLEEP)) showBark(B, seatDriver.meshOf(ctx, s, who), line, e.k === 'call' && e.w === 'check');
  if (dash) playAt('syn_hoof', e.x * 2, 1, e.y * 2, 0.8); else if (e.k === 'yes' || e.t === 'cart_off') playAt('fol_creak', e.x * 2, 1, e.y * 2, 0.35);
  const say = e.t === 'cart_dash' ? 'Un roulier fouette sa bête et sème les brigands.' : e.k === 'rush' ? 'Un roulier force le contrôle : le guet le cherchera.' : '';
  return say && stake(s, e) && lifeToast(app, say) ? 1 : 0;
}
