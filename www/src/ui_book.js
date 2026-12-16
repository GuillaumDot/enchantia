// www/src/ui_book.js — Le Grimoire : une fenêtre se lit comme un livre. Glisser le doigt de droite à gauche tourne la page
// (pages d'un onglet, puis onglet suivant), de gauche à droite revient ; au bout du livre la page rebondit. Le monde, en pause
// derrière, se fige en gravure (sépia, encre) tant que le livre est ouvert. Échap referme. Le Sceau (ui_seal.js) tient le coin.
import { swipeOf } from './ui_flick.js';
import { playUi } from './audio.js';
import { hapticTap } from './native_bridge.js';

// Là où un glisser horizontal a déjà un sens : carte (déplacer), filtres défilants, objets à prendre (Sac), réglages.
const NOSWIPE = '.map-body, .inv-filters, .win-pages, .cr-vars, [data-drag], [data-noswipe], input, select, textarea';

// Branche le glisser sur le corps de la fenêtre w. turn(dir) -> true si une page a tourné ; close() referme le livre.
export function bindBook(w, turn, close) {
  let g = null;
  w.body.addEventListener('pointerdown', (e) => {
    g = !e.isPrimary || (e.target.closest && e.target.closest(NOSWIPE)) ? null : { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  });
  w.body.addEventListener('pointerup', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const d = swipeOf(e.clientX - g.x, e.clientY - g.y, performance.now() - g.t); g = null;
    if (d && !turn(d)) leaf(w, d, true); // bout du livre : la page rebondit
  });
  w.body.addEventListener('pointercancel', () => { g = null; }); // le navigateur a pris le geste (défilement vertical)
  if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && !w.root.classList.contains('hidden') && !w.root.classList.contains('sealing')) close(); });
  return w;
}

// Animation d'une page tournée (dir 1 = suivante) ou d'un rebond, sur la page si l'onglet en a plusieurs, sinon sur le corps ;
// v = changement de signet (autre fenêtre) : tout le corps glisse vers le haut ou le bas.
export function leaf(w, dir, bump = false, v = false) {
  const el = (!v && w.body.querySelector(':scope > .win-page')) || w.body;
  el.classList.remove('leaf-n', 'leaf-p', 'leaf-bump', 'leaf-u', 'leaf-d');
  void el.offsetWidth; // relance l'animation
  el.classList.add(bump ? 'leaf-bump' : v ? (dir > 0 ? 'leaf-u' : 'leaf-d') : dir > 0 ? 'leaf-n' : 'leaf-p');
  playUi('ui_parchment', bump ? 0.4 : 0.8, bump ? 0.8 : 1); hapticTap(bump ? 'medium' : 'light');
  return el;
}

// Fermeture : le livre (déjà vidé) se rescelle dans le cachet, puis disparaît ; rouvrir entre-temps annule.
leaf.seal = (w) => {
  clearTimeout(w.sealT); w.root.classList.add('sealing');
  w.sealT = setTimeout(() => { w.root.classList.add('hidden'); w.root.classList.remove('sealing'); }, 240);
};
leaf.unseal = (w) => { clearTimeout(w.sealT); w.root.classList.remove('sealing'); };

// Le monde figé en gravure derrière le livre (CSS : body.enc-fige #game).
export function engrave(on) {
  if (typeof document !== 'undefined') document.body.classList.toggle('enc-fige', !!on);
  return !!on;
}
