// www/src/ui_inv_doll.js — Le personnage, façon Diablo : héros en 3D au milieu (petit rendu dédié, tourne au doigt), ce qu'il porte autour de lui
// (tête, corps, habit, cape, sac, ceinture), ses trois jeux d'armes dessous (gear_sets.js), puis l'essentiel en chiffres et la charge.
// Le rendu n'existe que pendant que la fenêtre est ouverte (boucle stoppée dès que le canvas quitte le DOM). Repli : silhouette CSS.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { getPhysique } from './ecology.js';
import { buildEntityMesh } from './anim3d.js';
import { upgradeHuman } from './human_anim.js'; import { freeBody } from './body_reap.js';
import { iconSvg } from './ui_icons.js';
import { itemInfo, itemRarity, gearStats, beltState } from './inventory.js';
import { setsOf } from './gear_sets.js'; import { bagOf } from './bag_fit.js'; import { wornOf } from './textile.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
export const SLOT_FR = { weapon: 'Main droite', off: 'Main gauche', head: 'Tête', armor: 'Corps', bag: 'Dos' };
const TAG = { head: 'Tête', armor: 'Armure', over: 'Habit', cape: 'Cape', bag: 'Sac', weapon: 'Arme', off: 'Bouclier' }, NUM = ['I', 'II', 'III'];
const GHOST = { head: 'helm', armor: 'gambeson', over: 'cl_tunic', cape: 'cl_cloak', bag: 'pack', weapon: 'fists', off: 'shield' };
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
  upgradeHuman(m).then((ok) => { m.traverse((o) => { for (const q of o.isMesh ? [].concat(o.material) : []) { if (q.userData.skinK) q.userData.skinK.value = 0; if (q.alphaToCoverage) { q.alphaToCoverage = false; q.needsUpdate = true; } } }); if (ok && m.userData.rig) m.userData.rig.play(m, 'idle'); }).catch(() => {}); // petit rendu sans étalonnage : la peau y garde sa pleine lumière (gfx_cloth SKIN)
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

// Un emplacement : icône peinte, bord = rareté ; vide, la silhouette de ce qui y va. at : où il range ('slot:head', 'cloth:over', 'belt:0', 'set:1:off').
function cell(parent, cls, at, what, key, view, n) {
  const info = key && itemInfo(key), on = info && view.sel && view.sel.from === at, b = h('button', 'dv-s ' + cls + (info ? ' full' : '') + (on ? ' sel' : ''), parent);
  b.dataset.drop = at; b.setAttribute('aria-label', (TAG[what] || 'Ceinture') + (info ? ' : ' + info.label : ' (vide)'));
  if (info) { b.dataset.drag = key; b.dataset.from = at; b.style.setProperty('--rar', itemRarity(info).color); }
  const ic = info || GHOST[what]; if (ic) h('span', 'inv-ico' + (info ? '' : ' ghost'), b).innerHTML = iconSvg(info ? info.icon : ic, info && info.mat);
  if (!info || n === undefined) h('span', 'dv-t', b, TAG[what] || 'Vide'); if (info && n !== undefined) { h('em', 'inv-n', b, '×' + n); if (!n) b.classList.add('out'); }
  return b;
}

export function renderDoll(box, app, view) {
  const s = app.state, i = s.playerIdx, e = s.ext[i], g = e.gear, W = wornOf(e, true), d = h('div', 'dv-doll', box), L = h('div', 'dv-col', d); heroView(d, app); const R = h('div', 'dv-col', d);
  cell(L, '', 'slot:head', 'head', g.head, view); cell(L, '', 'slot:armor', 'armor', g.armor, view); cell(L, '', 'cloth:over', 'over', W.over && W.over.g.key, view); cell(L, '', 'cloth:cape', 'cape', W.cape && W.cape.g.key, view); if (W.head) cell(L, '', 'cloth:head', 'head', W.head.g.key, view); // un bonnet se porte sous le casque
  cell(R, 'bag', 'slot:bag', 'bag', bagOf(s, i), view); h('span', 'dv-bl', R, 'Ceinture'); beltState(s, i).forEach((it, j) => cell(R, 'belt', 'belt:' + j, '', it && it.key, view, it ? it.n : undefined));
  sets(h('div', 'dv-sets', box), s, i, view); stats(box, gearStats(s, i), getNpc(s, i));
  return d;
}

// Trois jeux d'armes : celui en main, puis ce qui pend à la ceinture ou au dos. « Prendre » les échange.
function sets(box, s, i, view) {
  const { L, a } = setsOf.all(s, i);
  L.forEach(([w, off], j) => {
    const on = j === a, c = h('div', 'dv-set' + (on ? ' on' : ''), box), b = h('button', 'dv-take', c); b.dataset.set = j; b.disabled = on; h('b', '', b, NUM[j]); h('span', '', b, on ? 'En main' : w || off ? 'Prendre' : 'Vide');
    const r = h('div', 'dv-hands', c); cell(r, 'hand', on ? 'slot:weapon' : `set:${j}:weapon`, 'weapon', w, view); cell(r, 'hand', on ? 'slot:off' : `set:${j}:off`, 'off', off, view);
  });
}

function stats(box, st, n) { // l'essentiel : attaque, défense, bourse, et la charge (ambre au-delà de la capacité, rouge si surchargé)
  const t = h('div', 'dv-nums', box), kg = st.grams / 1000, cap = getPhysique(n).carryKg, k = kg / cap;
  for (const [ico, key, v] of [['sword', 'Attaque', st.dmg], ['shield', 'Défense', st.dt], ['coin', 'Cuivres', n.copper | 0]]) { const c = h('span', '', t); c.title = key; h('i', 'inv-ico', c).innerHTML = iconSvg(ico); h('b', '', c, String(v)); h('small', '', c, key); }
  const w = h('div', 'inv-load' + (k > 1.5 ? ' over' : k > 1 ? ' heavy' : ''), box); h('span', 'inv-ico', w).innerHTML = iconSvg('weight');
  h('b', '', h('i', 'inv-bar', w)).style.width = Math.min(100, k * 66.7).toFixed(1) + '%'; // 100 % de la jauge = seuil « Surchargé » (1,5 x)
  h('span', '', w, `${kg.toFixed(1).replace('.', ',')} / ${cap} kg` + (k > 1.5 ? ' · surchargé' : k > 1 ? ' · chargé' : ''));
}
