// www/src/vfx_text.js — Textes flottants & signaux diégétiques : pool fixe de 24 slots DOM, styles combat_text_styles.json, icônes 32x32, masqués en Mode Photo.
import * as THREE from '../vendor/three.module.min.js';

const SLOTS = 24;
const DEF_STYLES = {
  damage: { color: '#e8dcc4', size: 18 }, crit: { color: '#ffb347', size: 26, icon: 'crit' }, heal: { color: '#8fd18a', size: 18, icon: 'heal' },
  miss: { color: '#9a9080', size: 15 }, bleed: { color: '#c23a2a', size: 16, icon: 'bleed' }, sever: { color: '#ff4a3a', size: 22, icon: 'sever' },
  block: { color: '#9ab4d0', size: 16, icon: 'block' }, xp: { color: '#d0b060', size: 14 }, signal: { color: '#f0d090', size: 16, icon: 'alert' },
  combo: { color: '#f2c45a', size: 19 }, finisher: { color: '#ff7a3a', size: 27, icon: 'crit' } // enchaînements (hit_mark.js)
};
const _v = new THREE.Vector3();

export function createFloatingTexts(ctx, hudRoot) {
  if (typeof document === 'undefined') return null;
  const layer = document.createElement('div');
  layer.className = 'enc-float';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:3';
  (hudRoot && hudRoot.parentNode ? hudRoot.parentNode : document.body).appendChild(layer);
  const slots = [];
  for (let i = 0; i < SLOTS; i++) {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;font:bold 18px Georgia,serif;text-shadow:0 2px 4px #000,0 0 2px #000;display:none;will-change:transform,opacity';
    const img = document.createElement('img'); img.style.cssText = 'width:16px;height:16px;vertical-align:-2px;margin-right:3px;display:none';
    img.onerror = () => { img.dataset.bad = '1'; img.style.display = 'none'; };
    const t = document.createElement('span'); d.append(img, t); layer.appendChild(d);
    slots.push({ d, img, t, wx: 0, wy: 0, wz: 0, life: 0, max: 1, dx: 0 });
  }
  const ft = { ctx, layer, slots, cur: 0, styles: { ...DEF_STYLES }, hud: hudRoot };
  ctx.floatText = ft;
  if (typeof fetch !== 'undefined') fetch('./assets/combat_text_styles.json').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j) for (const k in j) if (!k.startsWith('xray_')) ft.styles[k] = { ...(ft.styles[k] || {}), ...j[k] }; }).catch(() => {});
  return ft;
}

export function spawnFloatingText(ft, kind, text, wx, wy, wz, pop = 0) { // pop : le chiffre claque (taille de départ, coup fort)
  if (!ft) return -1;
  const i = ft.cur++ % SLOTS, s = ft.slots[i], st = ft.styles[kind] || ft.styles.damage;
  s.t.textContent = text; s.d.style.color = st.color || '#fff'; s.d.style.fontSize = (st.size || 18) + 'px';
  if (st.icon && s.img.dataset.icon !== st.icon) { s.img.dataset.icon = st.icon; s.img.dataset.bad = ''; s.img.src = `./ui/float_${st.icon}.webp`; }
  s.img.style.display = st.icon && !s.img.dataset.bad ? 'inline-block' : 'none';
  s.wx = wx; s.wy = wy; s.wz = wz; s.pop = pop; s.max = s.life = kind === 'crit' || pop > 1.6 ? 1.3 : 1; s.dx = ((ft.cur * 0.618) % 1 - 0.5) * 30;
  s.d.style.display = 'block';
  return i;
}

export function stepFloatingTexts(ft, dt) {
  if (!ft) return;
  const photo = ft.hud && ft.hud.classList.contains('photo'); // Mode Photo : rien d'affiché
  ft.layer.style.display = photo ? 'none' : 'block';
  const cam = ft.ctx.camera, w = (ft.ctx.vw || ft.ctx.canvas.clientWidth), h = (ft.ctx.vh || ft.ctx.canvas.clientHeight);
  for (let i = 0; i < SLOTS; i++) {
    const s = ft.slots[i]; if (s.life <= 0) continue;
    s.life -= dt;
    if (s.life <= 0) { s.d.style.display = 'none'; continue; }
    const k = 1 - s.life / s.max;
    _v.set(s.wx, s.wy + 0.6 + k * 1.2, s.wz).project(cam);
    const x = (_v.x * 0.5 + 0.5) * w + s.dx * k, y = (-_v.y * 0.5 + 0.5) * h, sc = s.pop ? (k < 0.1 ? s.pop + (1.15 - s.pop) * k * 10 : 1.15 - k * 0.15) : k < 0.15 ? 0.6 + k * 4 : 1.2 - k * 0.2;
    s.d.style.transform = `translate3d(${x | 0}px,${y | 0}px,0) translate(-50%,-50%) scale(${sc.toFixed(2)})`;
    s.d.style.opacity = (k > 0.7 ? (1 - k) / 0.3 : 1).toFixed(2);
  }
}
