// www/src/ui_inv_drag.js — Glisser-déposer tactile du Sac (pointer events) + tap / double-tap.
// Doigt : appui long (~220 ms) ou geste horizontal = prise de l'objet ; glissé vertical immédiat = défilement de la grille.
// Les éléments [data-drag] se prennent, les [data-drop] reçoivent ; accept(key, from, drop) dit où l'objet peut aller.
const LONG = 220, DOUBLE = 320;
let last = { key: null, t: 0 };

export function bindDrag(root, { accept, onDrop, onTap, onDouble, onHover }) {
  let cur = null; // { key, from, src, x0, y0, timer, ghost, drag, hot, id }
  const targets = () => [...root.querySelectorAll('[data-drop]')];
  const start = () => {
    if (!cur || cur.drag) return;
    cur.drag = true; clearTimeout(cur.timer);
    const g = cur.src.querySelector('.inv-ico'), ghost = document.createElement('div'); ghost.className = 'inv-ghost';
    ghost.innerHTML = g ? g.innerHTML : ''; document.body.appendChild(ghost); cur.ghost = ghost;
    cur.src.classList.add('lift'); root.classList.add('dragging');
    for (const t of targets()) if (accept(cur.key, cur.from, t.dataset.drop)) t.classList.add('can');
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) { /* iOS */ }
    move(cur.x, cur.y);
  };
  const move = (x, y) => {
    cur.x = x; cur.y = y; if (!cur.drag) return;
    cur.ghost.style.transform = `translate(${x - 30}px, ${y - 46}px) scale(1.15)`;
    const el = document.elementFromPoint(x, y), t = el && el.closest('[data-drop].can');
    if (t !== cur.hot) { if (cur.hot) cur.hot.classList.remove('hot'); cur.hot = t; if (t) t.classList.add('hot'); }
    if (onHover) onHover(t, x, y, cur.src); // l'ombre de l'objet sur les cases visées
  };
  const end = (ok) => {
    if (!cur) return; const c = cur; cur = null; clearTimeout(c.timer);
    if (c.drag) {
      c.ghost.remove(); c.src.classList.remove('lift'); root.classList.remove('dragging');
      for (const t of targets()) t.classList.remove('can', 'hot');
      if (ok && c.hot) onDrop(c.key, c.from, c.hot.dataset.drop, { x: c.x, y: c.y, hot: c.hot, src: c.src });
      return;
    }
    if (!ok) return;
    const now = performance.now();
    if (last.key === c.key && now - last.t < DOUBLE) { last = { key: null, t: 0 }; onDouble(c.key, c.from, c.src); }
    else { last = { key: c.key, t: now }; onTap(c.key, c.from, c.src); }
  };
  root.addEventListener('pointerdown', (e) => {
    const src = e.target.closest('[data-drag]'); if (!src || !root.contains(src) || e.button > 0) return;
    cur = { key: src.dataset.drag, from: src.dataset.from || 'bag', src, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, id: e.pointerId, mouse: e.pointerType === 'mouse' };
    cur.timer = setTimeout(start, LONG);
  });
  root.addEventListener('pointermove', (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    const dx = e.clientX - cur.x0, dy = e.clientY - cur.y0;
    if (!cur.drag) {
      if (cur.mouse ? dx * dx + dy * dy > 36 : Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { cur.x = e.clientX; cur.y = e.clientY; start(); }
      else if (Math.abs(dy) > 10) { clearTimeout(cur.timer); cur = null; return; } // défilement
    }
    if (cur) move(e.clientX, e.clientY);
  });
  root.addEventListener('pointerup', (e) => { if (cur && e.pointerId === cur.id) end(true); });
  root.addEventListener('pointercancel', () => end(false));
  root.addEventListener('touchmove', (e) => { if (cur && cur.drag) e.preventDefault(); }, { passive: false }); // bloque le défilement pendant la prise
  root.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-drag]')) e.preventDefault(); }); // appui long iOS/Android
}
