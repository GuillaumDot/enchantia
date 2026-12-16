// www/src/hit_mark.js — Marques de coup : on voit et on sent où ça porte. Au point d'impact, un éclair bref (blanc chaud, orangé si
// le coup est critique ou final, bleuté s'il est paré) dont la taille dit la force ; un anneau de choc pour un coup qui renverse, un
// coup final ou un coup mortel ; une gerbe qui part dans le sens du coup. Pour le héros : la marque en croix à l'écran quand il touche
// (rouge quand il tue), le bord de l'écran qui rougit quand il encaisse, et un ralenti bref sur le coup final ou mortel.
// La matière qui frappe se voit (événement « blow » : mat, kind, ar) : le bois claque mat et sec, plus petit, avec ses éclats ; le fer
// qui écrase ouvre un anneau plus large ; fer contre maille ou plate : étincelles. Rien de translucide qui traîne : des éclats brefs.
// Enchaînements (combo.js, événement « combo ») : « ×3 », « Coup final », le membre (« Coup de pied ») au-dessus de l'attaquant.
// Appelé par fx_router.landHit (au contact : fight_fx.fightLate) ; stepHitMarks par anim_sim.stepSimAnim ; feedHitMarks par fx_router.
import * as THREE from '../vendor/three.module.min.js';
import { spawnFloatingText } from './vfx_text.js';
import { spawnParticles } from './vfx3d.js';
import { LIMB_FR } from './combo.js';
import { MATTER } from './arm_parts.js';
import { spawnSparks } from './vfx_weather.js';

export const HITMARK = { on: 1, n: 10, life: 0.2, ring: 0.34, slow: 0.32, dom: 0.42, vig: 0.45 };
const COL = { hit: 0xfff0d8, crit: 0xffa040, fin: 0xff7a2a, kill: 0xff4a30, block: 0x9ac8ff, wood: 0xd8c49a };
const M = { sp: null, cur: 0, app: null, dom: [], dc: 0, vig: null, vt: 0, vk: 0 };
const _v = new THREE.Vector3();

function tex(ring) { // étoile ou anneau peints une fois (canvas 64×64)
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (ring) { r.addColorStop(0.55, 'rgba(255,255,255,0)'); r.addColorStop(0.8, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  else { r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * 1.047 + 0.3, l = k & 1 ? 22 : 31; g.moveTo(32, 32); g.lineTo(32 + Math.cos(a) * l, 32 + Math.sin(a) * l); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function ensure(ctx) {
  if (M.sp || !ctx.scene || typeof document === 'undefined') return M.sp;
  const star = tex(false), ring = tex(true); M.sp = [];
  for (let k = 0; k < HITMARK.n; k++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: k & 1 ? ring : star, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, fog: false }));
    s.visible = false; s.renderOrder = 999; s.userData = { t: 0, life: 0, s0: 0, s1: 0, ring: !!(k & 1) }; ctx.scene.add(s); M.sp.push(s);
  }
  return M.sp;
}
function flash(ring, x, y, z, col, size, life) {
  const L = M.sp; let s = null; for (let k = 0; k < L.length && !s; k++) { const c = L[(M.cur + k) % L.length]; if (c.userData.ring === ring && !c.visible) s = c; }
  if (!s) for (const c of L) if (c.userData.ring === ring && (!s || c.userData.t / c.userData.life > s.userData.t / s.userData.life)) s = c; // le plus vieux
  M.cur++; s.position.set(x, y, z); s.material.color.setHex(col); s.material.opacity = 1; s.visible = true;
  Object.assign(s.userData, { t: 0, life, s0: size * (ring ? 0.3 : 0.55), s1: size * (ring ? 1.6 : 1) }); s.scale.setScalar(s.userData.s0);
}

// Croix à l'écran (héros) et bord rouge (héros touché) : couche des textes flottants, cachée en Mode Photo.
function domMark(ctx, x, y, z, col, big) {
  const ft = ctx.floatText; if (!ft || !ft.layer) return;
  if (!M.dom.length) for (let k = 0; k < 3; k++) { const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;display:none;pointer-events:none;filter:drop-shadow(0 0 2px #000)';
    d.innerHTML = '<svg viewBox="0 0 40 40" width="44" height="44"><path d="M7 7l8 8M33 7l-8 8M7 33l8-8M33 33l-8-8" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/></svg>'; ft.layer.appendChild(d); M.dom.push({ d, t: 0, x: 0, y: 0, z: 0, big: 1 }); }
  const o = M.dom[M.dc++ % M.dom.length]; o.t = HITMARK.dom; o.x = x; o.y = y; o.z = z; o.big = big; o.d.style.color = '#' + col.toString(16).padStart(6, '0'); o.d.style.display = 'block';
}
function vignette(ctx, k) {
  const ft = ctx.floatText; if (!ft || !ft.layer) return;
  if (!M.vig) { M.vig = document.createElement('div'); M.vig.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 52%,rgba(150,10,0,.75) 100%)'; ft.layer.appendChild(M.vig); }
  M.vk = M.vt > 0 ? Math.max(M.vk, Math.min(1, k)) : Math.min(1, k); M.vt = HITMARK.vig;
}

// Le coup porte (fx_router.landHit) : x, y, z = point d'impact ; how = 'hit' | 'crit' | 'fin' | 'kill' | 'block' ; b : son événement « blow ».
export function markHit(app, e, m, a, x, y, z, how, b) {
  const ctx = app.ctx, s = app.state; M.app = app; if (!HITMARK.on || !ensure(ctx)) return;
  const k = Math.min(1, (e.dmg | 0) / 40), mt = b && MATTER[b.mat], wood = !!(mt && mt.dust), crush = !!(mt && mt.metal && b.kind === 'blunt'), mk = wood ? 0.72 : crush ? 1.25 : 1;
  const col = wood && how === 'hit' ? COL.wood : COL[how] || COL.hit, heavy = (how !== 'hit' && how !== 'block') || !!(m && (m.userData.hitK | 0) >= 1) || (crush && b.f >= 1.2);
  flash(false, x, y, z, col, (0.55 + k * 0.9 + (how === 'fin' || how === 'kill' ? 0.4 : 0)) * mk, HITMARK.life + k * 0.08);
  if (heavy) flash(true, x, y, z, col, (1.2 + k) * mk, HITMARK.ring);
  if (wood && how !== 'block') spawnParticles(ctx.vfx, 'dust', x, y, z, 4, 0.3, 0.7); // éclats de bois
  if (mt && mt.spark && b.ar && how !== 'block') spawnSparks(ctx, x, y, z); // le fer mord la maille ou la plate
  if (a && how !== 'block') { const dx = m.position.x - a.position.x, dz = m.position.z - a.position.z, l = Math.hypot(dx, dz) || 1; spawnParticles(ctx.vfx, 'impact', x, y, z, heavy ? 9 : 4, 0.35, 0.9, { dir: [(dx / l) * 2.4, (dz / l) * 2.4] }); } // la gerbe suit le coup
  const me = s.playerIdx;
  if (e.a === me) domMark(ctx, x, y, z, how === 'kill' ? 0xff3a2a : how === 'block' ? 0x9ac8ff : how === 'hit' ? 0xffffff : 0xffa040, heavy ? 1.35 : 1);
  if (e.d === me && how !== 'block') vignette(ctx, 0.35 + k);
  if ((how === 'fin' || how === 'kill') && (e.a === me || e.d === me)) app.slow = Math.max(app.slow || 0, HITMARK.slow); // le temps ralentit sur le coup décisif
}

// Événements « combo » (combo.js) : le compte de la série et le membre au-dessus de l'attaquant.
export function feedHitMarks(app, ev) {
  const ft = app.ctx && app.ctx.floatText; if (!ft) return;
  for (const e of ev) {
    if (e.t !== 'combo') continue; const a = app.ctx.entityMeshes.get(e.a + 1); if (!a) continue;
    const word = e.fin ? 'Coup final !' : `×${e.n}` + (e.limb ? ' ' + (LIMB_FR[e.limb] || '') : '');
    spawnFloatingText(ft, e.fin ? 'finisher' : 'combo', word, a.position.x, a.position.y + 2.1, a.position.z, e.fin ? 2 : 1.5);
  }
}

// Chaque image (anim_sim.stepSimAnim).
export function stepHitMarks(ctx, dt) {
  if (M.sp) for (const s of M.sp) { if (!s.visible) continue; const u = s.userData; u.t += dt; const q = u.t / u.life;
    if (q >= 1) { s.visible = false; continue; } s.scale.setScalar(u.s0 + (u.s1 - u.s0) * Math.min(1, q * 3)); s.material.opacity = q < 0.3 ? 1 : 1 - (q - 0.3) / 0.7; }
  if (!M.dom.length && !M.vig) return; const cam = ctx.camera, c = ctx.canvas; if (!cam || !c) return;
  for (const o of M.dom) { if (o.t <= 0) continue; o.t -= dt; if (o.t <= 0) { o.d.style.display = 'none'; continue; }
    _v.set(o.x, o.y, o.z).project(cam); const q = 1 - o.t / HITMARK.dom, sc = (q < 0.15 ? 1.7 - q * 4 : 1.1) * o.big;
    o.d.style.transform = `translate3d(${((_v.x * 0.5 + 0.5) * c.clientWidth) | 0}px,${((-_v.y * 0.5 + 0.5) * c.clientHeight) | 0}px,0) scale(${sc.toFixed(2)})`; o.d.style.opacity = (q > 0.55 ? (1 - q) / 0.45 : 1).toFixed(2); }
  if (M.vig) { M.vt = Math.max(0, M.vt - dt); M.vig.style.opacity = (M.vk * (M.vt / HITMARK.vig)).toFixed(2); }
}
