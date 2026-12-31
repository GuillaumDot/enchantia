// www/src/ui_hud.js — HUD v3 « RPG mobile » : équipe en haut à gauche, mini-carte en haut à droite, grappe d'actions sous le pouce droit.
// Coin bas-gauche laissé libre pour le joystick virtuel. Tap1/Tap2 + réticule décalé (+36 pt) conservés.
import { getNpc } from './state.js'; import { topLevel } from './disciplines.js';
import { renderCharcoalMap } from './ui_views.js';
import { initCompass, updateCompass, drawMiniOverlay } from './ui_compass.js'; import { attachSeal, petalInfo } from './ui_seal.js';
import { drawAp } from './ui_ap.js'; import { initThumb, drawThumb, closeAll } from './ui_thumb.js';
import { clockOf, workLine, workMark } from './work_clock.js'; import { updateBars } from './ui_bars.js'; import { compassMarks } from './map_data.js';
import { dayGoal } from './job_quota.js'; import { hereOf } from './here.js';

const el = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const ORDERS = ['Suivre', 'Tenir', 'Attaquer', 'Repli'], ORDER_ICON = ['flank', 'guard', 'attack', 'retreat'];
const POSTURES = ['Debout', 'Accroupi', 'Couché'], POSTURE_ICON = ['icon_wait_v2', 'icon_wait_v3', 'ui_status_prone'];
const PARTS = ['Torse', 'Tête', 'Bras G', 'Bras D', 'Jambe G', 'Jambe D'], PART_ICON = ['torso', 'head', 'arm', 'arm', 'leg', 'leg'];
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
  hud.clock = el('div', 'hud-clock', top); hud.ckDay = el('small', 'ck-d', hud.clock); hud.ckT = el('b', 'ck-t', hud.clock); hud.ckSky = el('i', 'ck-g', hud.clock); hud.here = el('div', 'hud-here', top); // le lieu où il se tient, s'il le connaît (here.js)
  hud.ckWork = el('span', 'ck-w', hud.clock); hud.ckWork.hidden = true; compassMarks.more = workMark; // l'heure, puis l'ouvrage du patron (work_clock.js)
  hud.hint = el('div', 'hud-hint', root, '');
  // Haut-droite : le Sceau (menu au glisser du pouce, ui_seal.js) remplace Sac + tiroir ; mini-carte ronde en mode Guidé.
  const tr = el('div', 'hud-tr', root);
  hud.menuBtn = hud.portraits[0]; // fiche personnage = toucher le portrait du héros
  hud.sealBtn = el('button', 'hud-seal', tr); hud.sealBtn.setAttribute('aria-label', 'Menu');
  hud.seal = attachSeal(hud.sealBtn, { onPick: (k) => (k === 'photo' ? togglePhotoMode(hud, true) : h.onAction && h.onAction(k)), info: (k) => petalInfo(hud.st, k), icon: (k) => (k === 'sheet' ? hud.face : null),
    onTap: () => hud.photo && !togglePhotoMode(hud, false), onOpen: () => h.onDrawer && h.onDrawer() }); // en photo, le Sceau est la sortie
  const mm = el('button', 'hud-minimap', tr);
  hud.minimap = el('canvas', '', mm); hud.minimap.width = hud.minimap.height = 96;
  hud.mmDir = el('i', 'mm-dir', mm, '▲');
  mm.onclick = () => h.onAction && h.onAction('map');
  // Bas-droite (zone du pouce) : la grappe épurée (ui_thumb.js) ; en combat, Frapper au coin, trois gestes sur l'arc, Tout, Finir.
  const right = el('div', 'hud-right', root), cluster = (hud.cluster = el('div', 'hud-cluster', right));
  hud.th = initThumb(hud, cluster, (k) => h.onAction && h.onAction(k)); hud.endBtn = hud.th.fin;
  hud.orderBtn = iconBtn(cluster, 'hud-sat hud-order', 'ui_order_flank', 'Ordres');
  hud.orderBtn.onclick = () => (h.onOrders ? h.onOrders() : showOrderWheel(hud, (o) => h.onOrder && h.onOrder(o)));
  hud.undoBtn = iconBtn(cluster, 'hud-sat hud-undo', 'ui_undo_move', 'Annuler'); hud.undoBtn.hidden = true;
  hud.undoBtn.onclick = () => h.onUndo && h.onUndo();
  hud.postureBtn = iconBtn(cluster, 'hud-sat hud-posture', POSTURE_ICON[0], POSTURES[0]);
  hud.postureBtn.onclick = () => {
    hud.posture = (hud.posture + 1) % 3;
    hud.postureBtn.lastChild.textContent = POSTURES[hud.posture]; hud.postureBtn.style.setProperty('--ico', ico(POSTURE_ICON[hud.posture]));
    if (h.onPosture) h.onPosture(hud.posture);
  };
  hud.toast = el('div', 'hud-toast', root, '');
  hud.reticle = el('div', 'hud-reticle', root);
  hud.reticle.style.display = 'none';
  setTouchOffset(hud, 36);
  return hud;
}

function clockText(hud, s, sky) { // « J3 9 h 05 ☾ », puis « Ouvrage dans 40 min » sous l'heure tant qu'on sert un patron
  const c = clockOf(s, sky), w = workLine(s); hud.ckDay.textContent = c.d; hud.ckT.textContent = c.t; hud.ckSky.textContent = c.g;
  if (hud.here) { const h = hereOf(s), n = h ? (h.icon ? h.icon + ' ' : '') + h.name : ''; if (n !== hud.hereT) { hud.hereT = n; hud.here.textContent = n; hud.here.classList.remove('in'); if (n) { void hud.here.offsetWidth; hud.here.classList.add('in'); } } } // relu à la minute de jeu (une seconde), comme l'heure ; un nom neuf s'allume un instant
  hud.ckWork.hidden = !w; if (w) { hud.ckWork.textContent = w.t; hud.ckWork.dataset.k = w.k; }
  const g = w && dayGoal(s); initHud.updateJobGoal(hud, g ? g.done : 0, g ? g.tgt : 0, g ? g.state : 0); // objectif du jour chez le patron : la tâche, sinon les heures
}
function setText(hud, key, node, txt) { if (hud.last[key] !== txt) { hud.last[key] = txt; node.textContent = txt; } }
function setFlag(hud, key, node, cls, on) { if (hud.last[key] !== on) { hud.last[key] = on; node.classList.toggle(cls, on); } }

export function updateHud(hud, v) {
  updateCompass(hud.cmp, v); hud.bearing = v.bearing || 0;
  const ck = v.day * 1440 + v.minute; if ((hud.ck !== ck || hud.wx !== v.weather) && v.s) { hud.ck = ck; hud.wx = v.weather; clockText(hud, v.s, v.weather); } // refait à la minute, pas à l'image
  const noise = Math.min(5, v.noise | 0);
  if (hud.last.noise !== noise) { hud.last.noise = noise; hud.noise.classList.toggle('on', noise > 0); [...hud.noise.children].forEach((c, i) => c.classList.toggle('on', i < noise)); }
  (v.party || []).forEach((m, i) => {
    const p = hud.portraits[i]; if (!p) return;
    const info = p.children[1];
    setText(hud, 'pn' + i, info.children[0], m.name);
    const w = Math.round(100 * m.hp / Math.max(1, m.maxHp)) + '%';
    if (hud.last['ph' + i] !== w) { hud.last['ph' + i] = w; info.children[1].firstChild.style.width = w; setFlag(hud, 'pl' + i, p, 'low', parseInt(w, 10) < 30); setFlag(hud, 'pw' + i, p, 'hurt', m.hp < m.maxHp); }
    setFlag(hud, 'ps' + i, p, 'sel', !!m.selected);
    if (hud.last['pv' + i] !== !!m.name) { hud.last['pv' + i] = !!m.name; p.style.display = m.name ? '' : 'none'; }
  });
  if (v.s) { hud.st = v.s; heroStats(hud, v.s); }
  const fight = !!v.inCombat;
  if (fight) hud.th.legend = v.plan ? v.plan.legend : null;
  if (fight) drawAp(hud, v.ap ?? 10, v.mine !== false, v.plan, drawThumb(hud, hud.th, v.actions || [], v.ap ?? 10, !!v.undo, v.mine !== false, !!v.fast).main); else { closeAll(hud); drawAp.end(hud); } // un gros bouton, trois gestes, Tout (act_pick.js) ; les dix points du tour (ui_ap.js)
  const me = v.party && v.party[0]; setFlag(hud, 'calm', hud.root, 'calm', !fight && !!me && me.hp >= me.maxHp); // indemne et au calme : le portrait s'efface (Diorama)
  setFlag(hud, 'fight', hud.root, 'in-combat', fight);
  if (fight && hud.seal && hud.seal.open) hud.seal.close();
  setText(hud, 'hint', hud.hint, v.hint || '');
  updateBars(hud, v); // soif, faim, sommeil hors combat ; vie + initiative en combat (ui_bars.js)
}

function heroStats(hud, s) {
  if (s.playerIdx < 0) return;
  const n = getNpc(s, s.playerIdx, HERO);
  setText(hud, 'lvl', hud.level, String(topLevel(s, s.playerIdx) || 1)); // meilleure discipline (disciplines.js), comme sur la fiche
  const sta = Math.max(0, 100 - Math.round((n.fatigue | 0) / 2.55)) + '%';
  if (hud.last.sta !== sta) { hud.last.sta = sta; hud.stamina.style.width = sta; }
  NEEDS.forEach(([k], i) => { const lvl = (n[k] | 0) > 190 ? 2 : (n[k] | 0) > 128 ? 1 : 0; if (hud.last['nd' + i] !== lvl) { hud.last['nd' + i] = lvl; hud.needIcons[i].className = ['', 'warn', 'crit'][lvl]; } });
  const now = performance.now(); // mini-carte : 4 redessins / s (cône du regard caméra)
  if (now - hud.mapT > 250 && renderCharcoalMap.mini) { hud.mapT = now; let mate = false; for (const e of s.ext) if (e && e.follow) { mate = true; break; } setFlag(hud, 'mates', hud.root, 'has-mates', mate); // Ordres : seulement avec des recrues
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
initHud.mountJobGoal = (hud) => { // sous l'heure (v22.2) : icône du quota, barre, « 4/10 », icône du rendement
  const box = el('div', 'hud-job-goal', hud.clock || hud.root); box.hidden = true;
  box.innerHTML = '<i class="jg-ico jg-q"></i><span class="jg-bar"><b></b></span><span class="jg-val">0/0</span><i class="jg-ico jg-y"></i>';
  box.querySelector('.jg-q').style.backgroundImage = 'url(./ui/ui_job_quota.webp)'; hud.jobGoal = box;
  return box;
};
initHud.updateJobGoal = (hud, done, target, yieldState) => {
  const box = hud.jobGoal || initHud.mountJobGoal(hud);
  if (!(target > 0)) { box.hidden = true; return; }
  box.hidden = false; box.querySelector('.jg-bar > b').style.width = Math.max(0, Math.min(100, Math.round((done / target) * 100))) + '%';
  box.querySelector('.jg-val').textContent = done + '/' + target; box.classList.toggle('is-up', yieldState > 0); box.classList.toggle('is-low', yieldState < 0);
  const y = box.querySelector('.jg-y'); y.hidden = !yieldState; y.style.backgroundImage = yieldState < 0 ? 'url(./ui/ui_job_yield_low.webp)' : 'url(./ui/ui_job_yield_up.webp)';
};

export function togglePhotoMode(hud, on) {
  hud.photo = on == null ? !hud.photo : !!on;
  hud.root.classList.toggle('photo', hud.photo);
  if (hud.h.onPhoto) hud.h.onPhoto(hud.photo);
  return hud.photo;
}
