// www/src/ui_credits.js — Onglet Système > Crédits : qui a fait quoi, sous quelle licence. Les sons tirés d'œuvres CC-BY-SA 3.0
// (0 A.D., Flare) et CC-BY 3.0 exigent auteur, source, licence et mention des modifications, dans le jeu même. Une seule source :
// docs/CREDITS_AUDIO.md -> tools/credits.mjs -> www/credits.html (page à part) et credits_text.js (ce module, sans réseau).
import { CREDITS_HTML } from './credits_text.js';

// Pose les crédits dans el. Les liens vers l'extérieur s'ouvrent à part (le jeu reste ouvert).
export function renderCredits(el) {
  el.replaceChildren();
  const box = document.createElement('div'); box.className = 'credits-tab'; el.appendChild(box);
  const d = new DOMParser().parseFromString(`<main>${CREDITS_HTML}</main>`, 'text/html');
  box.replaceChildren(...[...d.querySelector('main').childNodes].map((n) => document.importNode(n, true)));
  for (const a of box.querySelectorAll('a')) { a.target = '_blank'; a.rel = 'noopener'; } // hors du jeu : le jeu reste ouvert
  return el;
}
