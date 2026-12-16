// www/src/ui_anatomy.js — Viser un endroit du corps, au pouce : appui long sur un ennemi (ou sur le bouton Attaquer) = une silhouette
// de cinq zones larges (tête, bras gauche, torse, bras droit, jambes) posée près de la cible, jamais sous le doigt ni hors de l'écran.
// Chaque zone dit ses chances, ses dégâts et surtout ce que le coup fait : sonner, trancher (désarme, à terre), briser (boiterie, plus de
// bouclier), saigner, avec le seuil de dégâts à atteindre. Un tap choisit, un tap à côté referme. Même silhouette en petit pour choisir
// quoi lancer (pierre, huile, torche, eau). Lecture seule du cœur ; styles dans ui.css (.anat).
import { getNpc } from './state.js';
import { previewAction, enterCombat } from './combat.js';
import { woundNeed } from './combat_body.js';
import { combatDo, combatApproach, myTurn } from './combat_flow.js';
import { aggress } from './relations.js';
import { hapticTap } from './native_bridge.js'; import { limbsOf, LIMB, LIMB_FR } from './combo.js';

const N = {}, P = {}, HOLD = 420, SLOP = 14, FAR = { min: 0, max: 1e9 };
const ZONES = [['head', 1, 'Tête'], ['arml', 2, 'Bras gauche'], ['torso', 0, 'Torse'], ['armr', 3, 'Bras droit'], ['legs', 4, 'Jambes']];
const BEAST_FR = { arml: 'Patte avant g.', armr: 'Patte avant d.', legs: 'Pattes arrière' };
const WHY = { range: 'trop loin', sight: 'obstacle', ap: 'PA insuffisants', target: 'hors d\'atteinte', protected: 'protégé' };
const el = (tag, cls, parent, txt) => { const e = document.createElement(tag); e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const toast = (app, msg) => { const t = app.hud && app.hud.toast; if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(app.anatT); app.anatT = setTimeout(() => t.classList.remove('on'), 2400); };

// Ce que le coup ferait à cet endroit, en quelques mots (seuils de combat_body.woundNeed comparés aux dégâts possibles).
export function woundHint(s, me, t, part, pv) {
  const nd = woundNeed(s, me, t, part), can = (need) => need > 0 && pv.max >= need, from = (need) => (pv.min >= need ? '' : ` dès ${need}`);
  if (part === 1) return (can(nd.daze) ? `Sonne${from(nd.daze)} : −3 PA` : 'Coup difficile') + (nd.head && pv.max >= nd.head ? ' · fatal : décapite' : '');
  if (part === 0) return nd.gash ? 'Le plus sûr · critique : saigne' : 'Le plus sûr';
  const cut = can(nd.cut), need = cut ? nd.cut : nd.bone, verb = cut ? 'Tranche' : 'Brise';
  if (!cut && !can(nd.bone)) return nd.cut || nd.bone ? `Trop léger : il faut ${Math.min(nd.cut || 1e9, nd.bone || 1e9)}` : 'Déjà hors d\'usage';
  return `${verb}${from(need)} : ${part === 3 ? (cut ? 'désarme' : 'arme à deux mains perdue') : part === 2 ? 'plus de bouclier' : 'à terre, puis boiteux'}`;
}

function close(app) { const A = app.anat; if (A && A.root) { A.root.remove(); A.root = null; } }

function place(app, root, w, h, sx, sy) { // près de la cible, entier dans l'écran, hors de la grappe du pouce droit
  const W = window.innerWidth, H = window.innerHeight, left = sx > W * 0.55;
  const x = Math.max(8, Math.min(W - w - 8, left ? sx - w - 46 : sx + 46)), y = Math.max(8, Math.min(H - h - 8, sy - h / 2));
  root.style.transform = `translate(${x | 0}px,${y | 0}px)`;
}

// Ouvre la silhouette sur target. true si ouverte (false : ce n'est pas le moment).
export function openAnatomy(app, target, sx, sy) {
  const s = app.state, me = s.playerIdx; if (typeof document === 'undefined' || !app.hud || target < 0) return false;
  const t = getNpc(s, target, N), f = t.injuryFlags | 0, bone = (s.ext[target] && s.ext[target].bone) | 0, beast = !!(t.bitFlags & 256);
  if (!(t.bitFlags & 1) || (t.ageLife & 7) < 2) return false;
  if (!myTurn(app)) { toast(app, 'Attendez votre tour'); return false; }
  const base = previewAction(s, me, { kind: 'attack', targetIdx: target, part: 0 }), far = base.reason === 'range' || base.reason === 'sight'; // trop loin : on choisit quand même, le héros ira au contact puis frappera là
  close(app); const A = app.anat || (app.anat = {}), root = (A.root = el('div', 'anat', app.hud.root)), box = el('div', 'anat-box' + (beast ? ' beast' : ''), root);
  root.onpointerdown = (e) => { if (e.target === root) { e.stopPropagation(); close(app); } };
  for (const [cls, p0, label] of ZONES) {
    const part = cls === 'legs' && (f & 4 || bone & 4) && !(f & 8) ? 5 : p0, pv = previewAction(s, me, { kind: 'attack', targetIdx: target, part }), gone = part >= 2 && (f >> (part - 2)) & 1, ok = !gone && (far || pv.ok);
    const b = el('button', 'anat-z z-' + cls + (ok ? '' : ' off'), box), act = { kind: 'attack', targetIdx: target, part };
    el('b', '', b, (beast && BEAST_FR[cls]) || label); el('span', '', b, gone ? 'Déjà perdu' : far ? 'au contact, puis' : pv.ok ? `${pv.hit}% · ${pv.min}–${pv.max}` : WHY[pv.reason] || '—');
    el('small', '', b, ok ? woundHint(s, me, target, part, far ? FAR : pv) : '');
    b.onclick = (e) => { e.stopPropagation(); if (!ok) { hapticTap('light'); return; } close(app); hapticTap('medium'); if (far) combatApproach(app, target, act); else combatDo(app, act); };
  }
  const has = limbsOf(s, me), slot = { l1: has.includes('elbow') && 'elbow', l2: has.includes('pommel') ? 'pommel' : has.includes('knee') && 'knee', l3: has.includes('kick') && 'kick', l4: has.includes('bash') ? 'bash' : has.includes('pommel') && has.includes('knee') && 'knee' };
  for (const z in slot) { const k = slot[z]; if (!k) continue; const act = { kind: 'attack', targetIdx: target, part: LIMB[k].zone === 'h' ? 1 : 0, limb: k }, pv = previewAction(s, me, act), ok = far || pv.ok; // le corps entier, pas que l'arme
    const b = el('button', 'anat-z anat-l z-' + z + (ok ? '' : ' off'), box); el('b', '', b, LIMB_FR[k]); el('span', '', b, far ? '' : pv.ok ? `${pv.hit}% · ${pv.min}–${pv.max}` : WHY[pv.reason] || '—');
    b.onclick = (e) => { e.stopPropagation(); if (!ok) { hapticTap('light'); return; } close(app); hapticTap('medium'); if (far) combatApproach(app, target, act); else combatDo(app, act); }; }
  el('i', 'anat-ap', box, far ? 'trop loin' : `${base.ap} PA`);
  const c = app.ctx && app.ctx.canvas, m = app.ctx && app.ctx.entityMeshes.get(t.entityId);
  if (sx == null && m && c) { const v = m.position.clone(); v.y += 1; v.project(app.ctx.camera); sx = (v.x * 0.5 + 0.5) * c.clientWidth; sy = (-v.y * 0.5 + 0.5) * c.clientHeight; }
  place(app, box, 318, 232, sx ?? window.innerWidth / 2, sy ?? window.innerHeight / 2);
  return true;
}

// Petit choix sous le pouce : quoi lancer. items = [{ key, label }].
export function openLob(app, items, onPick) {
  if (typeof document === 'undefined' || !app.hud) return false;
  close(app); const A = app.anat || (app.anat = {}), root = (A.root = el('div', 'anat', app.hud.root)), box = el('div', 'anat-box lob', root);
  root.onpointerdown = (e) => { if (e.target === root) { e.stopPropagation(); close(app); } };
  for (const it of items) { const b = el('button', 'anat-z z-' + it.key, box); el('b', '', b, it.label); b.onclick = (e) => { e.stopPropagation(); close(app); onPick(it.key); }; }
  const w = items.length * 84 + 12; place(app, box, w, 76, window.innerWidth - 150 - w, window.innerHeight - 150);
  return true;
}

// Appui long sur le canvas : silhouette sur l'ennemi pressé. pick(x, y) = tap_pick.pickAt. Le tap qui suit le relâchement est avalé.
export function initAnatomyPress(app, pick) {
  const c = app.ctx && app.ctx.canvas; if (!c || app.anatPress) return false;
  const L = (app.anatPress = { id: -1, x: 0, y: 0, timer: 0 }), stop = () => { clearTimeout(L.timer); L.id = -1; };
  c.addEventListener('pointerdown', (e) => {
    stop(); L.id = e.pointerId; L.x = e.clientX; L.y = e.clientY;
    L.timer = setTimeout(() => {
      const s = app.state, pk = L.id >= 0 ? pick(app, L.x, L.y) : null; L.id = -1; if (!pk || pk.kind !== 'npc' || !s) return;
      const n = getNpc(s, pk.idx, P), e2 = s.ext[pk.idx] || {}, hostile = !e2.follow && !e2.tamed && (n.faction >= 2 || (n.bitFlags & (4096 | 256)) !== 0);
      if (!hostile || (n.ageLife & 7) < 2) return; // jamais un passant, jamais un enfant
      app.pressAt = performance.now(); hapticTap('medium');
      if (!s.combat) { aggress(s, pk.idx); enterCombat(s, s.playerIdx); }
      if (app.cflow) app.cflow.aim = pk.idx;
      openAnatomy(app, pk.idx, L.x, L.y);
    }, HOLD);
  });
  c.addEventListener('pointermove', (e) => { if (e.pointerId === L.id && Math.hypot(e.clientX - L.x, e.clientY - L.y) > SLOP) stop(); });
  c.addEventListener('pointerup', stop); c.addEventListener('pointercancel', stop);
  return true;
}
