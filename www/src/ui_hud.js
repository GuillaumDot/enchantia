// www/src/ui_hud.js — HUD v3 « RPG mobile » : équipe en haut à gauche, mini-carte en haut à droite, grappe d'actions sous le pouce droit.
// Coin bas-gauche laissé libre pour le joystick virtuel. Tap1/Tap2 + réticule décalé (+36 pt) conservés.
import { getNpc } from './state.js'; import { topLevel } from './disciplines.js';
import { renderCharcoalMap } from './ui_views.js';
import { initCompass, updateCompass, drawMiniOverlay } from './ui_compass.js';

const el = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const ORDERS = ['Suivre', 'Tenir', 'Attaquer', 'Repli'], ORDER_ICON = ['flank', 'guard', 'attack', 'retreat'];
const POSTURES = ['Debout', 'Accroupi', 'Couché'], POSTURE_ICON = ['icon_wait_v2', 'icon_wait_v3', 'ui_status_prone'];
const PARTS = ['Torse', 'Tête', 'Bras G', 'Bras D', 'Jambe G', 'Jambe D'], PART_ICON = ['torso', 'head', 'arm', 'arm', 'leg', 'leg'];
const MENU = [['map', 'Carte', 'icon_map_v3'], ['craft', 'Atelier', 'icon_craft'], ['book', 'Livre', 'icon_book']]; // tiroir « Menu » ; Sac reste visible
const NEEDS = [['hunger', 'Faim'], ['thirst', 'Soif'], ['cold', 'Froid'], ['fatigue', 'Fatigue']]; // icônes ui_need_<clé>.webp
const ico = (name) => `url(./ui/${name}.webp)`, HERO = {};
const iconBtn = (parent, cls, icon, label) => { const b = el('button', 'hud-ib ' + cls, parent); b.style.setProperty('--ico', ico(icon)); if (label) el('span', 'hud-ib-l', b, label); b.setAttribute('aria-label', label || cls); return b; };

export function initHud(root, h = {}) {
  const hud = { root, h, last: {}, offset: 36, photo: false, pending: null, reticle: null, wheel: null, posture: 0, mapT: 0 };
  root.classList.add('hud-v3');
  // Haut-gauche : héros (portrait, niveau, PV, endurance, besoins) + compagnons.
  const party = el('div', 'hud-party', root);
  hud.portraits = [];
  for (let i = 0; i < 4; i++) {
    const p = el('button', i ? 'hud-portrait hud-mate' : 'hud-portrait hud-hero', party);
    el('i', 'pp-face', p).style.backgroundImage = `${ico('portrait_' + String(i + 1).padStart(2, '0'))}, radial-gradient(circle at 50% 35%, #6a5440, #1a1410)`;
    const info = el('span', 'pp-info', p);
    el('span', 'pp-name', info, '—');
    const bar = el('span', 'pp-hp', info); el('b', '', bar); el('em', '', bar);
    p.onclick = () => (h.onSelectMember ? h.onSelectMember(i) : !i && h.onMenu && h.onMenu()); // héros sans sélection = fiche
    hud.portraits.push(p);
  }
  const hero = hud.portraits[0];
  hud.level = el('span', 'pp-lvl', hero, '1');
  const st = el('span', 'pp-st', hero.children[1]); hud.stamina = el('b', '', st);
  hud.needs = el('span', 'pp-needs', hero.children[1]);
  hud.needIcons = NEEDS.map(([k, label]) => { const n = el('i', '', hud.needs); n.style.setProperty('--img', ico('ui_need_' + k)); n.title = label; return n; });
  // Haut-centre : bandeau boussole, bruit, horloge ; indice dessous.
  const top = el('div', 'hud-top', root);
  hud.cmp = initCompass(top); hud.compass = hud.cmp.box; // bandeau : cap caméra + objectif + lieux proches
  hud.noise = el('div', 'hud-noise', top);
  for (let i = 0; i < 5; i++) el('i', '', hud.noise);
  hud.clock = el('div', 'hud-clock', top, '');
  hud.hint = el('div', 'hud-hint', root, '');
  // Haut-droite : Sac + Menu (tiroir Carte/Atelier/Livre/Photo) + mini-carte ronde. Moins d'icônes à l'écran.
  const tr = el('div', 'hud-tr', root);
  const menu = el('div', 'hud-menu-bar', tr);
  iconBtn(menu, 'hud-mb', 'icon_bag', 'Sac').onclick = () => h.onAction && h.onAction('inv');
  const more = el('button', 'hud-mb hud-more', menu, '☰'); more.setAttribute('aria-label', 'Menu');
  hud.drawer = el('div', 'hud-drawer', tr); hud.drawer.hidden = true;
  const closeDrawer = () => { hud.drawer.hidden = true; more.classList.remove('on'); };
  more.onclick = () => { hud.drawer.hidden = !hud.drawer.hidden; more.classList.toggle('on', !hud.drawer.hidden); if (!hud.drawer.hidden && h.onDrawer) h.onDrawer(); }; // un seul panneau ouvert
  if (typeof document !== 'undefined') document.addEventListener('pointerdown', (e) => { if (!hud.drawer.hidden && !hud.photo && !tr.contains(e.target)) closeDrawer(); }, true); // toucher ailleurs = refermer
  hud.menuBtns = MENU.map(([key, label, icon]) => {
    const b = el('button', 'hud-dr', hud.drawer, label); b.style.setProperty('--ico', ico(icon));
    b.onclick = () => { closeDrawer(); if (h.onAction) h.onAction(key); };
    return b;
  });
  hud.menuBtn = hud.portraits[0]; // fiche personnage = toucher le portrait du héros
  hud.photoBtn = el('button', 'hud-dr hud-photo', hud.drawer, 'Photo'); hud.photoBtn.style.setProperty('--ico', ico('ui_icon_photo'));
  hud.photoBtn.onclick = () => { if (!hud.photo) closeDrawer(); togglePhotoMode(hud); };
  const mm = el('button', 'hud-minimap', tr);
  hud.minimap = el('canvas', '', mm); hud.minimap.width = hud.minimap.height = 96;
  hud.mmDir = el('i', 'mm-dir', mm, '▲');
  mm.onclick = () => h.onAction && h.onAction('map');
  // Bas-droite (zone du pouce) : AP + grappe d'actions autour du gros bouton.
  const right = el('div', 'hud-right', root);
  hud.ap = el('div', 'hud-ap', right);
  hud.apPips = [];
  for (let i = 0; i < 10; i++) hud.apPips.push(el('i', '', hud.ap));
  const cluster = el('div', 'hud-cluster', right);
  hud.actions = el('div', 'hud-actions', cluster);
  hud.actionBtns = [];
  for (let i = 0; i < 8; i++) {
    const b = el('button', 'hud-act', hud.actions);
    el('span', 'act-l', b); el('span', 'act-ap', b);
    b.onclick = () => { const a = hud.actionList && hud.actionList[i]; if (a) pressAct(hud, a, b); };
    hud.actionBtns.push(b);
  }
  hud.orderBtn = iconBtn(cluster, 'hud-sat hud-order', 'ui_order_flank', 'Ordres');
  hud.orderBtn.onclick = () => (h.onOrders ? h.onOrders() : showOrderWheel(hud, (o) => h.onOrder && h.onOrder(o)));
  hud.undoBtn = iconBtn(cluster, 'hud-sat hud-undo', 'ui_undo_move', 'Annuler');
  hud.undoBtn.onclick = () => h.onUndo && h.onUndo();
  hud.postureBtn = iconBtn(cluster, 'hud-sat hud-posture', POSTURE_ICON[0], POSTURES[0]);
  hud.postureBtn.onclick = () => {
    hud.posture = (hud.posture + 1) % 3;
    hud.postureBtn.lastChild.textContent = POSTURES[hud.posture]; hud.postureBtn.style.setProperty('--ico', ico(POSTURE_ICON[hud.posture]));
    if (h.onPosture) h.onPosture(hud.posture);
  };
  hud.endBtn = iconBtn(cluster, 'hud-main hud-end', 'icon_wait', 'Fin tour');
  hud.endBtn.onclick = () => h.onEndTurn && h.onEndTurn();
  hud.toast = el('div', 'hud-toast', root, '');
  hud.reticle = el('div', 'hud-reticle', root);
  hud.reticle.style.display = 'none';
  setTouchOffset(hud, 36);
  return hud;
}

// Diorama (hud.compact) : 1er toucher = aperçu gravé (coût en PA, chance), 2e = exécution ; « Plus » déplie les gestes indisponibles
// ou rares. Guidé : un toucher suffit, comme avant.
const MORE = { key: 'more', label: 'Plus', ap: 0, css: 'none' };
function pressAct(hud, a, b) {
  const off = () => { hud.armed = null; clearTimeout(hud.armTo); for (const x of hud.actionBtns) x.classList.remove('armed'); hud.toast.classList.remove('on'); };
  if (a.key === 'more') { off(); hud.all = !hud.all; hud.allT = performance.now(); hud.last.actions = null; return; }
  if (hud.compact && !a.off && hud.armed !== a.key) {
    off(); hud.armed = a.key; b.classList.add('armed'); hud.toast.textContent = a.label + (a.ap ? ' · ' + a.ap + ' PA' : '') + (a.tip ? ' · ' + a.tip : ''); hud.toast.classList.add('on');
    hud.armTo = setTimeout(off, 3200); return;
  }
  off(); hud.all = false; if (hud.h.onAction) hud.h.onAction(a.key);
}

function setText(hud, key, node, txt) { if (hud.last[key] !== txt) { hud.last[key] = txt; node.textContent = txt; } }
function setFlag(hud, key, node, cls, on) { if (hud.last[key] !== on) { hud.last[key] = on; node.classList.toggle(cls, on); } }

export function updateHud(hud, v) {
  updateCompass(hud.cmp, v); hud.bearing = v.bearing || 0;
  const ck = v.day * 1440 + v.minute; if (hud.ck !== ck || hud.wx !== v.weather) { hud.ck = ck; hud.wx = v.weather; hud.clock.textContent = `J${v.day} ${String((v.minute / 60) | 0).padStart(2, '0')}:${String(v.minute % 60).padStart(2, '0')} ${v.weather || ''}`; } // texte refait à la minute, pas à l'image
  const noise = Math.min(5, v.noise | 0);
  if (hud.last.noise !== noise) { hud.last.noise = noise; hud.noise.classList.toggle('on', noise > 0); [...hud.noise.children].forEach((c, i) => c.classList.toggle('on', i < noise)); }
  (v.party || []).forEach((m, i) => {
    const p = hud.portraits[i]; if (!p) return;
    const info = p.children[1];
    setText(hud, 'pn' + i, info.children[0], m.name);
    const w = Math.round(100 * m.hp / Math.max(1, m.maxHp)) + '%';
    if (hud.last['ph' + i] !== w) { hud.last['ph' + i] = w; info.children[1].firstChild.style.width = w; setFlag(hud, 'pl' + i, p, 'low', parseInt(w, 10) < 30); }
    setFlag(hud, 'ps' + i, p, 'sel', !!m.selected);
    if (hud.last['pv' + i] !== !!m.name) { hud.last['pv' + i] = !!m.name; p.style.display = m.name ? '' : 'none'; }
  });
  if (v.s) heroStats(hud, v.s);
  const ap = v.ap ?? 10;
  if (hud.last.ap !== ap) { hud.last.ap = ap; hud.apPips.forEach((pip, i) => pip.classList.toggle('on', i < ap)); }
  const fight = !!v.inCombat;
  let list = fight ? (v.actions || []) : []; // hors combat, les menus sont en haut à droite
  if (hud.all && performance.now() - hud.allT > 7000) hud.all = false;
  if (hud.compact && !hud.all && list.length) { const on = list.filter((a) => !a.off); if (on.length < list.length || on.length > 5) list = on.slice(0, 4).concat(MORE); } // 5 boutons au plus sous le pouce
  const me = v.party && v.party[0]; setFlag(hud, 'calm', hud.root, 'calm', !fight && !!me && me.hp >= me.maxHp); // indemne et au calme : le portrait s'efface (Diorama)
  const key = list.length ? list.map((a) => a.key + a.ap + a.label + (a.off ? 0 : 1)).join() : '';
  if (hud.last.actions !== key) {
    hud.last.actions = key; hud.actionList = list;
    hud.actionBtns.forEach((b, i) => {
      const a = list[i]; b.style.display = a ? '' : 'none'; if (!a) return;
      b.children[0].textContent = a.label; b.children[1].textContent = a.ap ? a.ap + ' PA' : '';
      const g = i < 4 ? 0 : 1, n = g ? list.length - 4 : Math.min(4, list.length); b.classList.toggle('off', !!a.off); // 2 rangs : 4 gestes courants, puis les autres
      b.style.setProperty('--ico', a.css || ico(a.icon || 'icon_' + a.key)); b.style.setProperty('--i', g ? i - 4 : i); b.style.setProperty('--n', n); b.style.setProperty('--g', g);
    });
  }
  setFlag(hud, 'fight', hud.root, 'in-combat', fight);
  if (fight && hud.drawer && !hud.drawer.hidden && !hud.photo) hud.drawer.hidden = true;
  setText(hud, 'hint', hud.hint, v.hint || '');
}

function heroStats(hud, s) {
  if (s.playerIdx < 0) return;
  const n = getNpc(s, s.playerIdx, HERO);
  setText(hud, 'lvl', hud.level, String(topLevel(s, s.playerIdx) || 1)); // meilleure discipline (disciplines.js), comme sur la fiche
  const sta = Math.max(0, 100 - Math.round((n.fatigue | 0) / 2.55)) + '%';
  if (hud.last.sta !== sta) { hud.last.sta = sta; hud.stamina.style.width = sta; }
  NEEDS.forEach(([k], i) => { const lvl = (n[k] | 0) > 190 ? 2 : (n[k] | 0) > 128 ? 1 : 0; if (hud.last['nd' + i] !== lvl) { hud.last['nd' + i] = lvl; hud.needIcons[i].className = ['', 'warn', 'crit'][lvl]; } });
  const now = performance.now(); // mini-carte : 4 redessins / s (cône du regard caméra)
  if (now - hud.mapT > 250 && renderCharcoalMap.mini) { hud.mapT = now; let mate = false; for (const k in s.ext) if (s.ext[k] && s.ext[k].follow) { mate = true; break; } setFlag(hud, 'mates', hud.root, 'has-mates', mate); // Ordres : seulement avec des recrues
    drawMiniOverlay(renderCharcoalMap.mini(hud.minimap, s, n), s, n, hud.bearing); hud.mmDir.style.rotate = hud.bearing.toFixed(3) + 'rad'; }
}

function wheel(hud, items, onPick, cls) {
  if (hud.wheel) hud.wheel.remove();
  const w = el('div', 'hud-wheel ' + cls, hud.root);
  el('div', 'wheel-ring', w);
  items.forEach((it, i) => {
    const b = el('button', 'wheel-item', w, it.label);
    const a = (i / items.length) * Math.PI * 2 - Math.PI / 2;
    b.style.transform = `translate(${Math.cos(a) * 96}px, ${Math.sin(a) * 96}px)`;
    if (it.icon) b.style.setProperty('--ico', ico(it.icon)); // icônes Grok, absentes = texte seul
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
    return { label: p ? (p.ok ? `${label}\n${p.hit}% · ${p.min}-${p.max}` : `${label}\n${p.reason === 'range' ? 'trop loin' : p.reason === 'ap' ? `${p.ap} PA requis` : '—'}`) : label, value: i, icon: 'ui_anat_' + PART_ICON[i], disabled: p ? !p.ok : false };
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
