// www/src/gfx_drain_life.js — La petite faune de l'égout autour du héros (rendu seul, un appel de dessin : gfx_small_kit.js). Ce que portent les niches
// de drain_biome.js devient visible : cafards qui courent par à-coups autour des détritus et filent se cacher quand on approche ; cloportes lents au
// pied des murs moussus ; crapauds au bord du bassin, qui sautent à l'eau ; chauves-souris pendues en haut des murs, qui s'envolent et tournent quand
// on passe dessous ; anguilles sous la surface de la citerne ; papillons de nuit autour des lanternes ; araignées au bout de leur fil, qui remontent ;
// moucherons au-dessus de l'ordure. Qui est là dépend de l'heure, de la saison, de la crue et de l'encrassement (lifeRate) : rien n'est gardé.
//   stepDrainLife(ctx, s, D, p, dt) -> ce qui vit à l'écran, par espèce (tableau réutilisé) ; D null : le héros est remonté
import { hash2D } from './state.js';
import { surfX } from './under.js';
import { drainPlan } from './drain_plan.js';
import { DWATER, drainDepth } from './drain_water.js';
import { LIFE, nicheAt, nearAt, lifeRate } from './drain_biome.js';
import { herd } from './gfx_small_kit.js';

export const DRAIN_GFX = Object.freeze({ N: 72, R: 9, flee: Object.freeze({ roach: 1.8, toad: 1.6, bat: 3.2, eel: 1.6, spider: 2 }), size: Object.freeze([1.4, 1.3, 1.3, 1.5, 1.3, 1.6, 1.5, 1.5]) });
const K = drainPlan.K, SP = LIFE, Z = DRAIN_GFX, NO = Z.flee, FLOOR = 4, PI = Math.PI, u = (a, b, c) => (hash2D(a, b, c) >>> 0) / 4294967296, cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));

function kinds() { // un peu plus gros que nature : on les voit de la caméra du jeu
  const { drop, limb, wings } = herd, leg = (sx, z, zz) => limb(0x1c1814, 0.0025, [sx * 0.008, 0.012, z], [sx * 0.045, 0.002, zz]);
  const roach = [drop(0x4a2c16, 0, 0.012, 0, 0.017, 0.009, 0.032), drop(0x2a180c, 0, 0.012, 0.034, 0.011, 0.008, 0.011), limb(0x2a180c, 0.0015, [0.006, 0.014, 0.04], [0.03, 0.02, 0.075]), limb(0x2a180c, 0.0015, [-0.006, 0.014, 0.04], [-0.03, 0.02, 0.075])];
  const louse = [drop(0x6a6a70, 0, 0.011, 0, 0.016, 0.011, 0.025), drop(0x4c4c52, 0, 0.012, 0.012, 0.013, 0.009, 0.012)];
  const toad = [drop(0x6a5a34, 0, 0.04, -0.005, 0.046, 0.032, 0.06, -0.35), drop(0x76663c, 0, 0.056, 0.05, 0.036, 0.024, 0.034), drop(0xd8b84a, 0.02, 0.079, 0.052, 0.011, 0.011, 0.011), drop(0xd8b84a, -0.02, 0.079, 0.052, 0.011, 0.011, 0.011), drop(0x5a4a2a, 0.046, 0.02, -0.03, 0.02, 0.018, 0.042), drop(0x5a4a2a, -0.046, 0.02, -0.03, 0.02, 0.018, 0.042)];
  const bat = [drop(0x2c2420, 0, 0, 0, 0.03, 0.03, 0.05), drop(0x2c2420, 0, 0.006, 0.05, 0.022, 0.02, 0.022), drop(0x3a2e28, 0.012, 0.03, 0.05, 0.006, 0.014, 0.006), drop(0x3a2e28, -0.012, 0.03, 0.05, 0.006, 0.014, 0.006), wings(0x241c18, 0x30261f, 0.028, 0, 0, 0.19, 0.13, 0.3)];
  const eel = [drop(0x2c3626, 0, 0, -0.24, 0.03, 0.026, 0.15), drop(0x2c3626, 0, 0, 0, 0.036, 0.03, 0.16), drop(0x34402c, 0, 0, 0.22, 0.032, 0.028, 0.11), drop(0x8a9070, 0, -0.012, 0.1, 0.024, 0.012, 0.2)];
  const moth = [drop(0x8a7a60, 0, 0, 0, 0.008, 0.008, 0.02), wings(0xc0b090, 0x9a8a6a, 0.006, 0, 0, 0.034, 0.04, 0.2)];
  const spider = [drop(0x1e1a16, 0, 0.014, -0.012, 0.016, 0.013, 0.02), drop(0x2a221c, 0, 0.012, 0.012, 0.01, 0.008, 0.011), ...[-1, 1].flatMap((sx) => [leg(sx, 0.016, 0.05), leg(sx, 0.008, 0.02), leg(sx, 0, -0.015), leg(sx, -0.006, -0.05)])];
  const gnat = [0, 1, 2, 3, 4, 5].map((i) => drop(0x9a9a8c, (u(i, 1, 7) - 0.5) * 0.24, (u(i, 2, 7) - 0.5) * 0.2, (u(i, 3, 7) - 0.5) * 0.24, 0.008, 0.008, 0.008));
  return [roach, louse, toad, bat, eel, moth, spider, gnat];
}
function build(ctx) { const M = herd(ctx, 'drainLife', kinds(), Z.N); M.userData.below = true; M.material.emissive.setHex(0x0e0e0e); return (ctx.drainLife = { M, live: new Map(), cache: new Map(), stamp: -1, rev: -1, time: 0, shown: false, out: [0, 0, 0, 0, 0, 0, 0, 0] }); }

// Qui est à portée : une fois par case franchie et par minute de jeu. Les niches d'une case sont lues une fois (cache), l'état d'une bête suit sa niche.
function scan(ctx, s, D, G, cx, cy, off) {
  const R = Z.R, rate = new Map(); if (G.cache.size > 3000) G.cache.clear();
  for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
    const k = K(x, y); if (!D.at.has(k)) continue; let c = G.cache.get(k); if (!c) { c = { L: nicheAt(D.at, x, y, s.seed, nearAt(D, x, y), []), id: nearAt.id }; G.cache.set(k, c); }
    c.L.forEach((q, i) => {
      const key = k * 16 + i, rk = c.id + ':' + q[0]; let r = rate.get(rk); if (r === undefined) { r = lifeRate(s, c.id, q[0]); rate.set(rk, r); } const on = q[3] < r; let b = G.live.get(key); if (!b && (!on || G.live.size >= Z.N)) return;
      if (!b) { const sp = q[0], v = q[3], dx = q[4], dy = q[5], X = (x + off) * 2, W = y * 2, j = u(x * 16 + i, y, 0x9f) - 0.5, e = sp === SP.roach || sp === SP.gnat ? 0 : sp === SP.toad ? 0.6 : sp === SP.bat ? 0.86 : sp === SP.eel || sp === SP.moth ? 0 : 0.68, hx = X + dx * e + (e ? 0 : j * 1.3), hz = W + dy * e + (e ? 0 : (u(x, y * 16 + i, 0x9f) - 0.5) * 1.3), g = herd.ground(ctx, s, hx, hz);
        b = { sp, v, dx, dy, cx: x, cy: y, ux: x + off, hx, hz, g, x: hx, z: hz, y: g, yaw: sp === SP.bat || sp === SP.toad ? Math.atan2(sp === SP.bat ? -dx : dx, sp === SP.bat ? -dy : dy) : v * 6.28, st: 0, t: v * 3, sc: 0, on, tx: hx, tz: hz, a: v * 6.28 }; if (sp === SP.spider) b.y = g + 1.4; G.live.set(key, b); }
      b.on = on;
    });
  }
  for (const [key, b] of G.live) if (cheb(b.cx, b.cy, cx, cy) > R + 3) G.live.delete(key);
}
const go = (b, tx, tz, v, dt) => { const ex = tx - b.x, ez = tz - b.z, l = Math.hypot(ex, ez); if (l < 0.03) return true; const m = Math.min(l, v * dt) / l; b.x += ex * m; b.z += ez * m; b.yaw = Math.atan2(ex, ez); return false; };

export function stepDrainLife(ctx, s, D, p, dt) {
  if (!ctx.scene) return null; const G = ctx.drainLife || build(ctx), M = G.M, E = G.out; E.fill(0);
  if (!D) { if (G.shown) { herd.begin(M); herd.end(M); M.visible = false; G.shown = false; G.live.clear(); } return E; }
  const cx = surfX(p.gridX), cy = p.gridY, off = p.gridX - cx, stamp = (cx * 8191 + cy * 131 + (s.minute | 0)) | 0, px = p.gridX * 2, pz = cy * 2; G.time += dt; G.shown = true;
  if (stamp !== G.stamp || D.rev !== G.rev) { if (D.rev !== G.rev) G.cache.clear(); G.stamp = stamp; G.rev = D.rev; scan(ctx, s, D, G, cx, cy, off); }
  herd.begin(M); const t = G.time;
  for (const [key, b] of G.live) {
    const sp = b.sp, d = Math.hypot(b.x - px, b.z - pz), r = (i) => u(key % 65521, i + Math.floor(t * 0.5), 0xa1); let pitch = 0, flap = 0, fold = 0, fly = 0, hide = !b.on, y = b.g;
    if (sp === SP.roach) { // à-coups, puis la fuite vers l'ombre
      if (b.st === 0) { b.t -= dt; if (d < NO.roach) { const l = Math.hypot(b.hx - px, b.hz - pz) || 1; b.tx = b.hx + (b.hx - px) / l * 0.8; b.tz = b.hz + (b.hz - pz) / l * 0.8; b.st = 2; } else if (b.t <= 0) { b.tx = b.hx + (r(1) - 0.5) * 1.2; b.tz = b.hz + (r(2) - 0.5) * 1.2; b.st = 1; } }
      else if (b.st === 1) { if (go(b, b.tx, b.tz, 0.9, dt)) { b.st = 0; b.t = 0.8 + r(3) * 4; } if (d < NO.roach) b.st = 0; }
      else if (b.st === 2) { if (go(b, b.tx, b.tz, 2.2, dt)) { b.st = 3; b.t = 8 + b.v * 8; } }
      else { hide = true; b.t -= dt; if (b.t <= 0 && d > 3) { b.x = b.hx; b.z = b.hz; b.st = 0; b.t = 1; } }
    } else if (sp === SP.louse) { b.a += dt * 0.25; b.x = b.hx + Math.cos(b.a) * 0.22; b.z = b.hz + Math.sin(b.a * 0.7) * 0.22; b.yaw = b.a + 1.6; }
    else if (sp === SP.toad) { // au bord du bassin ; il saute à l'eau et revient quand on s'éloigne
      const wx = b.hx + b.dx * 1.1, wz = b.hz + b.dy * 1.1;
      if (b.st === 0) { if (d < NO.toad) { b.st = 1; b.t = 0; } } else if (b.st === 1 || b.st === 4) { b.t += dt / 0.45; const f = Math.min(1, b.t), a = b.st === 1 ? f : 1 - f; b.x = b.hx + (wx - b.hx) * a; b.z = b.hz + (wz - b.hz) * a; y = b.g + Math.sin(f * PI) * 0.35 - (b.st === 1 ? f : 1 - f) * 0.3; pitch = (b.st === 1 ? -1 : 1) * (0.5 - f); if (f >= 1) { b.st = b.st === 1 ? 3 : 0; b.t = 9 + b.v * 8; } }
      else { hide = true; b.t -= dt; if (b.t <= 0 && d > 3.2) { b.st = 4; b.t = 0; } }
    } else if (sp === SP.bat) { // pendue tête en bas ; dérangée, elle tourne dans la salle puis se rependra
      const ry = b.g + 1.9 + b.v * 0.3, ox = b.hx - b.dx * 1.7, oz = b.hz - b.dy * 1.7;
      if (b.st === 0) { y = ry; pitch = PI; if (d < NO.bat && b.on) { b.st = 1; b.t = 6 + b.v * 4; b.a = Math.atan2(b.hz - oz, b.hx - ox); b.y = ry; } }
      else { b.a += dt * 2.6; b.t -= dt; const back = b.t <= 0 && d > 2.4, tx = back ? b.hx : ox + Math.cos(b.a) * 1.7, tz = back ? b.hz : oz + Math.sin(b.a) * 1.3; go(b, tx, tz, 4.5, dt); b.y += ((back ? ry : b.g + 2.3 + Math.sin(b.a * 1.7) * 0.3) - b.y) * Math.min(1, dt * 3); y = b.y; fold = 1; fly = 1; flap = Math.sin(t * 38) * 0.9; if (back && Math.hypot(b.x - b.hx, b.z - b.hz) < 0.08) { b.st = 0; b.yaw = Math.atan2(-b.dx, -b.dy); } }
    } else if (sp === SP.eel) { // sous la surface de la citerne
      const dep = drainDepth(s, b.ux, b.cy), w = d < NO.eel ? 1.6 : 0.4; b.a += dt * w; b.x = b.hx + Math.cos(b.a) * 0.55; b.z = b.hz + Math.sin(b.a) * 0.55; b.yaw = -b.a + Math.sin(t * 5 + b.v * 9) * 0.25; y = FLOOR - DWATER.pool + dep - 0.05; if (dep < 0.25) hide = true;
    } else if (sp === SP.moth) { b.a += dt * (2.4 + b.v); const R = 0.3 + Math.sin(t * 0.9 + b.v * 9) * 0.14; b.x = b.hx + Math.cos(b.a) * R; b.z = b.hz + Math.sin(b.a) * R; b.yaw = -b.a; y = b.g + 2.28 + Math.sin(t * 2.3 + b.v * 5) * 0.12; fold = 1; fly = 1; flap = Math.sin(t * 50 + b.v * 7); }
    else if (sp === SP.spider) { const up = d < NO.spider; b.y += ((up ? b.g + 1.95 : b.g + 1.35 + Math.sin(t * 0.3 + b.v * 6) * 0.12) - b.y) * Math.min(1, dt * (up ? 3 : 0.6)); y = b.y; pitch = -PI / 2; }
    else { b.yaw += dt * 3; y = b.g + 0.75 + Math.sin(t * 1.3 + b.v * 9) * 0.1; }
    b.sc += ((hide ? 0 : 1) - b.sc) * Math.min(1, dt * 4); if (!b.on && b.sc < 0.02) { G.live.delete(key); continue; } if (b.sc < 0.02) continue;
    herd.put(M, sp, b.x, y, b.z, b.yaw, pitch, 0, b.sc * Z.size[sp], flap, fold, fly, 0xffffff); E[sp]++;
  }
  herd.end(M); return E;
}
