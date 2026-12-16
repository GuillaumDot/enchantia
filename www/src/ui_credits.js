// www/src/ui_credits.js — Onglet Système > Crédits : qui a fait quoi, sous quelle licence. Les sons tirés d'œuvres CC-BY-SA 3.0
// (0 A.D., Flare) et CC-BY 3.0 exigent auteur, source, licence et mention des modifications, dans le jeu même. Une seule source :
// www/credits.html (écrite par tools/credits.mjs depuis docs/CREDITS_AUDIO.md, mise en cache par sw.js), lue ici et posée dans la page.
const CACHE = { html: null };

// Pose le contenu de credits.html dans el (sans le lien « Retour au jeu »). Rend la promesse de la lecture.
export function renderCredits(el) {
  el.replaceChildren();
  const box = document.createElement('div'); box.className = 'credits-tab'; box.textContent = 'Lecture des crédits…'; el.appendChild(box);
  const put = (t) => {
    const d = new DOMParser().parseFromString(t, 'text/html'), main = d.querySelector('main.credits');
    if (!main) { box.textContent = 'Crédits introuvables.'; return; }
    const h = main.querySelector('h1'); if (h) h.remove(); // la fenêtre porte déjà son titre
    box.replaceChildren(...[...main.childNodes].map((n) => document.importNode(n, true)));
    for (const a of box.querySelectorAll('a[href^="http"]')) { a.target = '_blank'; a.rel = 'noopener'; }
  };
  if (CACHE.html) { put(CACHE.html); return Promise.resolve(true); }
  return fetch('./credits.html').then((r) => r.text()).then((t) => { CACHE.html = t; put(t); return true; }, () => { box.textContent = 'Crédits : voir credits.html.'; return false; });
}
