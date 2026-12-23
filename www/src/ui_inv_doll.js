// www/src/ui_inv_doll.js — Poupée du Sac : héros en 3D (petit rendu dédié, tourne au doigt), 4 emplacements reliés au corps, ceinture, stats, jauge de charge.
// Le rendu n'existe que pendant que la fenêtre est ouverte (boucle stoppée dès que le canvas quitte le DOM). Repli : silhouette CSS.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { getPhysique } from './ecology.js';
import { buildEntityMesh } from './anim3d.js';
import { upgradeHuman } from './human_anim.js'; import { freeBody } from './body_reap.js';
import { iconSvg } from './ui_icons.js';
import { ITEM_SLOTS, itemInfo, itemRarity, gearStats, beltState } from './inventory.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
export const SLOT_FR = { weapon: 'Main droite', off: 'Main gauche', head: 'Tête', armor: 'Corps' };
const SLOT_TAG = { weapon: 'Arme', off: 'Bouclier', head: 'Tête', armor: 'Corps' };
const SLOT_ICO = { weapon: 'fists', off: 'shield', head: 'helm', armor: 'gambeson' };
const SIDE = { head: 'l', armor: 'l', weapon: 'r', off: 'r' };
let P = null; // { renderer, scene, cam, pivot, mesh, sig, raf, last, yaw, spin }

function rig() { // renderer unique, réutilisé à chaque ouverture
  if (P) return P.fail ? null : P;
  try {
    const canvas = document.createElement('canvas'); canvas.className = 'inv-3d';
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setClearColor(0, 0);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 0.7, 0.1, 30), pivot = new THREE.Group();
    const key = new THREE.DirectionalLight(0xffd9a8, 3.2); key.position.set(-2, 3, 4);
    const rim = new THREE.DirectionalLight(0x9fb8ff, 1.6); rim.position.set(2.5, 2, -3);
    scene.add(new THREE.HemisphereLight(0xfff0d8, 0x2a2018, 1.3), key, rim, pivot);
    P = { renderer, scene, cam, pivot, mesh: null, sig: '', raf: 0, last: 0, yaw: -0.35, spin: 0 };
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); P.drag = e.clientX; });
    canvas.addEventListener('pointermove', (e) => { if (P.drag == null) return; P.yaw += (e.clientX - P.drag) * 0.015; P.drag = e.clientX; });
    const up = () => { P.drag = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    return P;
  } catch (e) { P = { fail: true }; return null; }
}

function setHero(app) { // reconstruit le héros si l'équipement a changé (même look que le mesh en jeu)
  const s = app.state, idx = s.playerIdx, ext = s.ext[idx] || {}, sig = idx + JSON.stringify(ext.gear || {}) + JSON.stringify(ext.hg || 0);
  if (sig === P.sig && P.mesh) return;
  P.sig = sig; if (P.mesh) freeBody(P.mesh);
  const m = buildEntityMesh(getNpc(s, idx), { beast: false, ext, day: s.day, s }); m.userData.auto = false; P.mesh = m; P.pivot.add(m);
  upgradeHuman(m).then((ok) => { m.traverse((o) => { for (const q of o.isMesh ? [].concat(o.material) : []) if (q.userData.skinK) q.userData.skinK.value = 0; }); if (ok && m.userData.rig) m.userData.rig.play(m, 'idle'); }).catch(() => {}); // petit rendu sans étalonnage : la peau y garde sa pleine lumière (gfx_cloth SKIN)
}

function loop(t) {
  const c = P.renderer.domElement; if (!c.isConnected) { P.raf = 0; return; }
  const dt = Math.min(0.05, P.last ? (t - P.last) / 1000 : 0.016); P.last = t;
  const w = c.clientWidth | 0, ht = c.clientHeight | 0;
  if (w > 0 && ht > 0 && (c.width !== Math.round(w * P.renderer.getPixelRatio()) || c.height !== Math.round(ht * P.renderer.getPixelRatio()))) { P.renderer.setSize(w, ht, false); P.cam.aspect = w / ht; P.cam.updateProjectionMatrix(); }
  const H = (P.mesh && P.mesh.userData.look && P.mesh.userData.look.height) || 1;
  P.cam.position.set(0, 1.05 * H, 4.5 * H); P.cam.lookAt(0, 0.92 * H, 0);
  if (P.drag == null) P.yaw += (Math.sin(t / 2600) * 0.35 - 0.35 - P.yaw) * Math.min(1, dt * 0.6); // revient doucement de trois quarts
  P.pivot.rotation.y = P.yaw;
  if (P.mesh) try { const u = P.mesh.userData; if (u.tick) u.tick(dt, P.mesh); P.mesh.position.set(0, 0, 0); } catch (e) { /* pose figée */ }
  P.renderer.render(P.scene, P.cam);
  P.raf = requestAnimationFrame(loop);
}

function heroView(box, app) {
  const st = h('div', 'inv-stage', box); h('i', 'inv-body', st); h('i', 'inv-floor', st);
  const p = rig(); if (!p) return st;
  st.classList.add('live'); st.appendChild(p.renderer.domElement); setHero(app);
  if (!p.raf) { p.last = 0; p.raf = requestAnimationFrame(loop); }
  if ((heroView.n = (heroView.n | 0) + 1) <= 2) h('span', 'inv-turn', st, '⟲ glisser pour tourner'); // appris en deux fois
  return st;
}

function slotBtn(parent, slot, key, view) { // emplacement : étiquette gravée, icône peinte, bord = rareté ; glissable vers le sac
  const info = key && itemInfo(key), r = info && itemRarity(info);
  const b = h('button', 'inv-slot s-' + slot + (info ? ' full' : '') + (info && view.sel === key ? ' sel' : ''), parent);
  b.dataset.drop = 'slot:' + slot; b.setAttribute('aria-label', SLOT_FR[slot] + (info ? ' : ' + info.label : ' (vide)'));
  if (info) { b.dataset.drag = key; b.dataset.from = 'slot:' + slot; b.style.setProperty('--rar', r.color); }
  const ic = h('span', 'inv-ico' + (info ? '' : ' ghost'), b); ic.innerHTML = iconSvg(info ? info.icon : SLOT_ICO[slot], info && info.mat);
  h('span', 'inv-sl', b, SLOT_TAG[slot]);
  return b;
}

export function renderDoll(box, app, view) {
  const s = app.state, idx = s.playerIdx, g = s.ext[idx].gear, d = h('div', 'inv-doll', box);
  const L = h('div', 'inv-col', d); heroView(d, app); const R = h('div', 'inv-col', d);
  for (const slot of ITEM_SLOTS) slotBtn(SIDE[slot] === 'l' ? L : R, slot, g[slot] && g[slot] !== 'fists' ? g[slot] : null, view);
  const belt = h('div', 'inv-belt', box); h('span', 'inv-bl', belt, 'Ceinture');
  beltState(s, idx).forEach((it, i) => {
    const b = h('button', 'inv-bslot' + (it ? ' full' : '') + (it && !it.n ? ' out' : ''), belt); b.dataset.drop = 'belt:' + i;
    if (it) { b.dataset.drag = it.key; b.dataset.from = 'belt:' + i; h('span', 'inv-ico', b).innerHTML = iconSvg(it.icon, it.mat); h('em', 'inv-n', b, '×' + it.n); }
    else h('span', 'inv-sl', b, 'Vide');
  });
  stats(box, gearStats(s, idx), getNpc(s, idx));
  return d;
}

function stats(box, st, n) { // 3 gros chiffres + jauge de charge (ambre au-delà de la capacité, rouge si surchargé)
  const t = h('div', 'inv-stats', box), kg = st.grams / 1000, cap = getPhysique(n).carryKg, k = kg / cap;
  for (const [ico, key, v] of [['sword', 'Attaque', st.dmg], ['shield', 'Défense', st.dt], ['coin', 'Cuivre', n.copper | 0]]) {
    const c = h('div', 'inv-stat', t); h('span', 'inv-ico', c).innerHTML = iconSvg(ico); h('b', '', c, String(v)); h('span', 'muted', c, key);
  }
  const w = h('div', 'inv-load' + (k > 1.5 ? ' over' : k > 1 ? ' heavy' : ''), box); h('span', 'inv-ico', w).innerHTML = iconSvg('weight');
  const bar = h('i', 'inv-bar', w); h('b', '', bar).style.width = Math.min(100, k * 66.7).toFixed(1) + '%'; // 100 % de la jauge = seuil « Surchargé » (1,5 x)
  h('span', '', w, `${kg.toFixed(1)} / ${cap} kg` + (k > 1.5 ? ' · surchargé' : ''));
  h('div', 'inv-sub muted', box, [`Précision ${st.acc}`, `Portée ${st.range}`, st.dr > 0.004 && `Réduction ${Math.round(st.dr * 100)} %`, st.cover > 0 && `Couverture ${st.cover} %`].filter(Boolean).join(' · ')); // les zéros se taisent
}
