// www/src/ui_seal.js — Le Sceau : le menu d'Enchantia tient dans un cachet de cire, toujours au même coin (haut-droit), en jeu
// comme dans les fenêtres. Glisser le pouce depuis le Sceau déplie un éventail de pétales et relâcher ouvre ce qui est visé :
// sans regarder, un geste appris suffit (gauche = Carte, diagonale = Sac, bas = Atelier ; plus loin = Livre, Proches, Système,
// Photo). Toucher sans glisser laisse l'éventail ouvert pour choisir du doigt. Chaque pétale montre une ligne vivante (charge,
// quêtes, lieu proche) calculée à l'ouverture, jamais à l'image. Vibration et cliquetis à chaque pétale franchi.
import { FAN, fanLayout, flickPick } from './ui_flick.js';
import { playUi } from './audio.js';
import { hapticTap } from './native_bridge.js';
import { getNpc } from './state.js'; import { surfX } from './under.js'; import { getPhysique } from './ecology.js'; import { nearestTown } from './hero_start.js'; import { weaveGrain } from './ui_grain.js';

// [clé (ui_menus ALIAS ou fenêtre), libellé, icône ./ui/*.webp, touche] ; couronne intérieure = usuel, extérieure = rare.
export const PETALS = Object.freeze([
  [['map', 'Carte', 'icon_map_v3', 'KeyM'], ['quests', 'Quêtes', 'ui_quest_journal', 'KeyJ'], ['inv', 'Sac', 'icon_bag', 'KeyI'], ['sheet', 'Fiche', 'portrait_01', 'KeyC'], ['craft', 'Atelier', 'icon_craft', 'KeyK']],
  [['book', 'Livre', 'icon_book', 'KeyB'], ['kin', 'Proches', 'ui_faction_party', 'KeyP'], ['sys', 'Système', 'icon_craft_v2', 'KeyO'], ['photo', 'Photo', 'ui_icon_photo', '']]
]);
const RINGS = PETALS.map((r) => r.length), FLAT = PETALS.flat(), N = {};
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };

// Ligne vivante d'un pétale (état du monde -> texte court) ; '' si rien d'utile.
export function petalInfo(s, key) {
  if (!s || s.playerIdx == null || s.playerIdx < 0) return '';
  const n = getNpc(s, s.playerIdx, N);
  switch (key) {
    case 'sheet': return `${n.hp | 0} / ${n.maxHp | 0} PV`;
    case 'inv': { const cap = getPhysique(n).carryKg | 0, kg = Math.round((n.carryGrams | 0) / 1000); return cap ? `${kg} / ${cap} kg` : ''; }
    case 'quests': { const q = (s.quests || []).filter((x) => x && !x.done && !x.failed).length; return q ? q + ' en cours' : ''; } // rien en cours : le pétale se tait
    case 'map': { const t = nearestTown(surfX(n.gridX), n.gridY); return !t ? '' : t.d < 16 ? t.name : `${t.name}, ${t.d * 2} m ${t.dir}`; }
    case 'kin': { let k = 0; for (const i in s.ext) if (s.ext[i] && s.ext[i].follow) k++; return k ? k + (k > 1 ? ' compagnons' : ' compagnon') : ''; }
    case 'book': return 'Jour ' + (s.day | 0);
    default: return '';
  }
}

// Branche le geste sur un bouton. o = { onPick(key), onTap() -> true si le toucher est consommé, info(key), onOpen() }.
// Renvoie { open, close, pick(key), el } ; l'éventail vit dans <body> (au-dessus du HUD et des fenêtres).
export function attachSeal(btn, o = {}) {
  btn.classList.add('seal'); btn.setAttribute('aria-haspopup', 'menu'); weaveGrain(); // matières de l'interface, au premier moment libre
  const F = { open: false, mode: '', sel: -1, g: null, el: null, btn };
  let fan, capB, capS, petals; // l'éventail se construit au premier usage (rien dans la page tant qu'on n'a pas touché le Sceau)
  const build = () => {
    fan = F.el = h('div', 'seal-fan', document.body); fan.hidden = true; fan.setAttribute('role', 'menu');
    h('i', 'seal-halo', fan); const cap = h('div', 'seal-cap', fan); capB = h('b', '', cap); capS = h('small', '', cap); // cartouche : le pétale visé, en grand
    const pos = fanLayout(RINGS);
    petals = FLAT.map(([key, label, icon], k) => {
      const b = h('button', 'petal' + (pos[k].ring ? ' far' : ''), fan); b.dataset.k = key; b.setAttribute('role', 'menuitem');
      b.style.left = pos[k].x + 'px'; b.style.top = pos[k].y + 'px'; b.style.setProperty('--ico', `url(./ui/${icon}.webp)`); b.style.setProperty('--d', k * 18 + 'ms');
      h('b', '', b, label); const i = h('small', '', b);
      b.onclick = (e) => { e.stopPropagation(); choose(key); };
      return { b, i, key };
    });
  };
  const center = () => { const r = btn.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const mark = (k) => {
    if (k === F.sel) return;
    if (F.sel >= 0) petals[F.sel].b.classList.remove('on');
    F.sel = k; capB.textContent = k < 0 ? 'Où aller ?' : FLAT[k][1]; capS.textContent = k < 0 ? (F.mode === 'tap' ? 'glisser depuis le sceau va plus vite' : 'relâchez sur un pétale') : petals[k].i.textContent;
    if (k < 0) return;
    petals[k].b.classList.add('on'); playUi('ui_iron_click', 0.35); hapticTap('light');
  };
  const show = (mode) => {
    if (!fan) build();
    const [x, y] = center(); fan.style.left = x + 'px'; fan.style.top = y + 'px';
    for (const p of petals) { p.i.textContent = o.info ? o.info(p.key) || '' : ''; const u = o.icon && o.icon(p.key); if (u && p.u !== u) { p.u = u; p.b.style.setProperty('--ico', `url(${u})`); } } // la Fiche montre la tête du héros (gfx_portrait.js)
    F.open = true; F.mode = mode; F.sel = -2; mark(-1); fan.hidden = false; fan.classList.toggle('drag', mode === 'drag');
    btn.classList.add('open'); document.body.classList.add('seal-open');
    playUi('syn_ui_slide', 0.7); if (o.onOpen) o.onOpen();
  };
  const hide = () => { if (!F.open) return; F.open = false; mark(-1); fan.hidden = true; btn.classList.remove('open'); document.body.classList.remove('seal-open'); };
  const choose = (key) => { hide(); if (o.onPick) o.onPick(key); };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    const was = F.open && F.mode === 'tap';
    F.g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false, was };
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* pointeur déjà relâché */ }
    clearTimeout(F.hold); F.hold = setTimeout(() => { if (F.g && !F.open) show('drag'); }, 220); // appui tenu : l'éventail apparaît sous le pouce
  });
  btn.addEventListener('pointermove', (e) => {
    const g = F.g; if (!g || e.pointerId !== g.id) return;
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 10) { g.moved = true; if (!F.open || F.mode !== 'drag') show('drag'); }
    if (!F.open || F.mode !== 'drag') return;
    const [x, y] = center(), p = flickPick(e.clientX - x, e.clientY - y, RINGS);
    mark(p ? (p.ring ? RINGS[0] : 0) + p.i : -1);
  });
  const up = (e) => {
    const g = F.g; if (!g || e.pointerId !== g.id) return;
    F.g = null; clearTimeout(F.hold);
    if (e.type === 'pointercancel') return hide();
    const quick = !g.moved && performance.now() - g.t < 400;
    if (F.sel >= 0) return choose(petals[F.sel].key);
    if (!quick) return hide();
    if (g.was) return hide(); // deuxième toucher : on referme
    if (o.onTap && o.onTap()) return hide(); // le toucher a son propre sens (fermer une fenêtre, quitter la photo)
    show('tap');
  };
  btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
  btn.addEventListener('click', (e) => { if (e.detail) return; if (F.open) hide(); else if (!(o.onTap && o.onTap())) show('tap'); }); // clavier (Entrée) ou clic programmé : comme un toucher
  document.addEventListener('pointerdown', (e) => { if (F.open && fan && !fan.contains(e.target) && !btn.contains(e.target)) hide(); }, true); // toucher ailleurs = refermer
  F.close = hide; F.pick = (key) => (o.onPick ? o.onPick(key) : null); F.show = show;
  attachSeal.keys(F);
  return F;
}

// Clavier (ordinateur) : Tab déplie / replie l'éventail du Sceau visible, Échap le referme, M J I C K B P O ouvrent directement.
// Un seul écouteur pour tous les Sceaux : le dernier visible (celui d'une fenêtre ouverte passe devant celui du HUD) répond.
attachSeal.keys = (F) => {
  const L = attachSeal.list || (attachSeal.list = []);
  L.push(F);
  if (L.length > 1 || typeof window === 'undefined') return;
  window.addEventListener('keydown', (e) => {
    const t = e.target; if (e.repeat || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const S = [...L].reverse().find((x) => x.btn.isConnected && x.btn.offsetParent !== null) || L[0];
    if (e.code === 'Escape' && S.open) { S.close(); e.stopImmediatePropagation(); return; }
    if (e.code === 'Tab') { e.preventDefault(); return S.open ? S.close() : S.show('tap'); }
    const p = FLAT.find((x) => x[3] && x[3] === e.code); if (p && !document.querySelector('.dlg:not([hidden])')) { S.close(); S.pick(p[0]); }
  });
};
