// www/src/ui_rest.js — Reprise d'une partie : trois mots posés sur le groupe endormi, rien d'autre. Reprendre, Recommencer une partie,
// Réglages. Sous les fenêtres du jeu (z 40) : les Réglages s'ouvrent par-dessus et le rendent en se fermant.
//   restMenu({ resume(), online(), again(), settings() }) -> { el, close() }
const CSS = `#rest{position:fixed;z-index:35;left:calc(26px + var(--sal));bottom:calc(22px + var(--sab));display:flex;flex-direction:column;align-items:flex-start;gap:2px;opacity:0;animation:rest-in 1.2s .5s forwards}
@keyframes rest-in{to{opacity:1}}#rest button{border:0;border-image:none;background:none;box-shadow:none;padding:4px 6px;min-height:44px;font-size:17px;letter-spacing:.1em;color:#b9ab8c;text-shadow:0 0 10px #000,0 1px 3px #000,0 0 2px #000}
#rest button:first-child{font-size:22px;color:#f0d9a8}#rest button:active{color:#fff}`;

export function restMenu(o) {
  if (!document.getElementById('rest-css')) { const st = document.createElement('style'); st.id = 'rest-css'; st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div'); el.id = 'rest'; const close = () => el.remove();
  for (const [id, txt, fn] of [['rest-go', 'Reprendre', () => { close(); o.resume(); }], ...(o.online ? [['rest-net', 'Jouer en ligne', () => { close(); o.online(); }]] : []), ['rest-new', 'Recommencer une partie', () => o.again()], ['rest-set', 'Réglages', () => o.settings()]]) {
    const b = document.createElement('button'); b.id = id; b.textContent = txt; b.onclick = fn; el.appendChild(b);
  }
  document.body.appendChild(el); return { el, close };
}
