// www/src/ui_hud.js — IUiAdapter HUD tactile paysage (pouces gauche/droit, Tap1/Tap2, réticule +36 pt).
const el = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const ORDERS = ['Suivre', 'Tenir', 'Attaquer', 'Repli'], ORDER_ICON = ['flank', 'guard', 'attack', 'retreat'];
const POSTURES = ['Debout', 'Accroupi', 'Couché'];
const PARTS = ['Torse', 'Tête', 'Bras G', 'Bras D', 'Jambe G', 'Jambe D'], PART_ICON = ['torso', 'head', 'arm', 'arm', 'leg', 'leg'];

export function initHud(root, h = {}) {
  const hud = { root, h, last: {}, offset: 36, photo: false, pending: null, reticle: null, wheel: null, posture: 0 };
  const top = el('div', 'hud-top', root);
  hud.compass = el('div', 'hud-compass', top, 'N');
  hud.noise = el('div', 'hud-noise', top);
  for (let i = 0; i < 5; i++) el('i', '', hud.noise);
  hud.clock = el('div', 'hud-clock', top, '');
  hud.menuBtn = el('button', 'hud-btn hud-menu', top, '☰');
  hud.menuBtn.onclick = () => h.onMenu && h.onMenu();
  const left = el('div', 'hud-left', root);
  hud.portraits = [];
  for (let i = 0; i < 4; i++) {
    const p = el('button', 'hud-portrait', left);
    el('i', 'pp-face', p).style.backgroundImage = `url(./ui/portrait_${String(i + 1).padStart(2, '0')}.webp), radial-gradient(circle at 50% 35%, #6a5440, #1a1410)`; // portraits 01..12 (Grok)
    el('span', 'pp-name', p, '—'); const bar = el('span', 'pp-hp', p); el('b', '', bar);
    p.onclick = () => h.onSelectMember && h.onSelectMember(i);
    hud.portraits.push(p);
  }
  const lrow = el('div', 'hud-row', left);
  el('button', 'hud-btn', lrow, 'Ordres').onclick = () => showOrderWheel(hud, (o) => h.onOrder && h.onOrder(o));
  hud.postureBtn = el('button', 'hud-btn', lrow, POSTURES[0]);
  hud.postureBtn.onclick = () => { hud.posture = (hud.posture + 1) % 3; hud.postureBtn.textContent = POSTURES[hud.posture]; if (h.onPosture) h.onPosture(hud.posture); };
  const right = el('div', 'hud-right', root);
  hud.ap = el('div', 'hud-ap', right);
  hud.apPips = [];
  for (let i = 0; i < 10; i++) hud.apPips.push(el('i', '', hud.ap));
  hud.actions = el('div', 'hud-actions', right);
  hud.actionBtns = [];
  for (let i = 0; i < 5; i++) {
    const b = el('button', 'hud-act', hud.actions, '');
    b.onclick = () => { const a = hud.actionList && hud.actionList[i]; if (a && h.onAction) h.onAction(a.key); };
    hud.actionBtns.push(b);
  }
  const rrow = el('div', 'hud-row', right);
  hud.undoBtn = el('button', 'hud-btn hud-undo', rrow, '↶ Annuler');
  hud.undoBtn.onclick = () => h.onUndo && h.onUndo();
  hud.endBtn = el('button', 'hud-btn', rrow, 'Fin tour');
  hud.endBtn.onclick = () => h.onEndTurn && h.onEndTurn();
  hud.photoBtn = el('button', 'hud-btn hud-photo', top, '◎');
  hud.photoBtn.onclick = () => togglePhotoMode(hud);
  hud.hint = el('div', 'hud-hint', root, '');
  hud.toast = el('div', 'hud-toast', root, '');
  hud.reticle = el('div', 'hud-reticle', root);
  hud.reticle.style.display = 'none';
  setTouchOffset(hud, 36);
  return hud;
}

function setText(hud, key, node, txt) { if (hud.last[key] !== txt) { hud.last[key] = txt; node.textContent = txt; } }

export function updateHud(hud, v) {
  setText(hud, 'compass', hud.compass, DIRS[(v.facing | 0) & 7]);
  setText(hud, 'clock', hud.clock, `J${v.day} ${String((v.minute / 60) | 0).padStart(2, '0')}:${String(v.minute % 60).padStart(2, '0')} ${v.weather || ''}`);
  const noise = Math.min(5, v.noise | 0);
  if (hud.last.noise !== noise) { hud.last.noise = noise; [...hud.noise.children].forEach((c, i) => c.classList.toggle('on', i < noise)); }
  (v.party || []).forEach((m, i) => {
    const p = hud.portraits[i]; if (!p) return;
    setText(hud, 'pn' + i, p.children[1], m.name);
    const w = Math.round(100 * m.hp / Math.max(1, m.maxHp)) + '%';
    if (hud.last['ph' + i] !== w) { hud.last['ph' + i] = w; p.children[2].firstChild.style.width = w; }
    p.classList.toggle('sel', !!m.selected); p.style.display = m.name ? '' : 'none';
  });
  const ap = v.ap ?? 10;
  if (hud.last.ap !== ap) { hud.last.ap = ap; hud.apPips.forEach((pip, i) => pip.classList.toggle('on', i < ap)); }
  const key = (v.actions || []).map((a) => a.key + a.ap).join();
  if (hud.last.actions !== key) {
    hud.last.actions = key; hud.actionList = v.actions || [];
    hud.actionBtns.forEach((b, i) => { const a = hud.actionList[i]; b.style.visibility = a ? 'visible' : 'hidden'; if (a) { b.textContent = a.ap ? `${a.label} · ${a.ap} PA` : a.label; b.style.setProperty('--ico', `url(./ui/icon_${a.key}.webp)`); } });
  }
  hud.root.classList.toggle('in-combat', !!v.inCombat);
  setText(hud, 'hint', hud.hint, v.hint || '');
}

function wheel(hud, items, onPick, cls) {
  if (hud.wheel) hud.wheel.remove();
  const w = el('div', 'hud-wheel ' + cls, hud.root);
  items.forEach((it, i) => {
    const b = el('button', 'wheel-item', w, it.label);
    const a = (i / items.length) * Math.PI * 2 - Math.PI / 2;
    b.style.transform = `translate(${Math.cos(a) * 92}px, ${Math.sin(a) * 92}px)`;
    if (it.icon) b.style.backgroundImage = `url(./ui/${it.icon}.webp)`; // icônes Grok, absentes = texte seul
    if (it.disabled) b.disabled = true;
    b.onclick = (e) => { e.stopPropagation(); w.remove(); hud.wheel = null; onPick(it.value); };
  });
  el('button', 'wheel-close', w, '✕').onclick = () => { w.remove(); hud.wheel = null; };
  hud.wheel = w;
  return w;
}

export function showAnatomyWheel(hud, previews, onPick) {
  return wheel(hud, PARTS.map((label, i) => {
    const p = previews && previews[i];
    return { label: p ? `${label} ${p.hit}%` : label, value: i, icon: 'ui_anat_' + PART_ICON[i], disabled: p ? !p.ok : false };
  }), onPick, 'anatomy');
}

export function showOrderWheel(hud, onPick) {
  return wheel(hud, ORDERS.map((label, i) => ({ label, value: i, icon: 'ui_order_' + ORDER_ICON[i] })), onPick, 'orders');
}

export function setTouchOffset(hud, pt = 36) {
  hud.offset = Math.max(0, Math.min(96, pt | 0));
  hud.root.style.setProperty('--touch-offset', hud.offset + 'px');
  return hud.offset;
}

// Tap 1 = prévisualisation au réticule (décalé au-dessus du doigt), Tap 2 même case = confirmation.
function hudTap(hud, x, y, cellKey, onPreview, onConfirm) {
  const ty = y - hud.offset;
  if (hud.pending && hud.pending.key === cellKey) { hud.pending = null; hud.reticle.style.display = 'none'; onConfirm(); return 2; }
  hud.pending = { key: cellKey, x, y: ty };
  hud.reticle.style.display = 'block';
  hud.reticle.style.transform = `translate(${x - 18}px, ${ty - 18}px)`;
  onPreview();
  return 1;
}
initHud.tap = hudTap;

export function togglePhotoMode(hud, on) {
  hud.photo = on == null ? !hud.photo : !!on;
  hud.root.classList.toggle('photo', hud.photo);
  if (hud.h.onPhoto) hud.h.onPhoto(hud.photo);
  return hud.photo;
}
