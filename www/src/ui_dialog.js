// www/src/ui_dialog.js — Dialogue PNJ et menus d'action (Baldur's Gate / Gothic) : bandeau bas, titre, texte tapé, choix numérotés (1-9 / Échap).
// Sujets et effets : interact_npc.js (pur). openDialog.sheet sert aux menus feu / eau / bête (choix -> callback, puis fermeture).
import { getNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { npcChoices, npcChoose, nameOf, LINES } from './interact_npc.js';
import { factionIcon, repIcon, uiUrl } from './ui_status.js';
import { meet, noteTalk } from './kin_know.js'; import { noteDialog } from './nemesis.js'; import { plateOf } from './ui_plate.js'; import { portraitOf } from './gfx_portrait.js';

const N = {}, P = {};
const ROLE_FR = { guard: 'Garde', scout: 'Éclaireur', scholar: 'Érudit', priest: 'Prêtre', smith: 'Forgeron', farmer: 'Paysan', hunter: 'Chasseur',
  merchant: 'Marchand', beggar: 'Mendiant', child: 'Enfant', wanderer: 'Vagabond', bandit: 'Brigand', raider_bow: 'Pillard', cultist: 'Cultiste', warlord: 'Chef de guerre' };
const CSS = `.dlg{position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translate(-50%,12px);opacity:0;width:min(600px,70vw);z-index:30;
background:linear-gradient(#1a130cd0,#0c0906e6),url(./ui/ui_bg_dialog_parchment.webp) 0 0/128px repeat;background-clip:padding-box;border:16px solid transparent;border-image:url(./ui/ui_frame_dialog.webp) 32/16px stretch;border-radius:0;box-shadow:0 8px 28px #000d;color:#f3e2c0;
font:15px Georgia,serif;padding:4px 8px 4px;transition:opacity .2s,transform .2s;pointer-events:auto;max-height:62vh;display:flex;flex-direction:column}.dlg.on{opacity:1;transform:translate(-50%,0)}.dlg:not(.on){pointer-events:none}.dlg[hidden]{display:none}
.dlg h4{margin:0 0 4px;font-size:16px;color:#f0c060;letter-spacing:.5px}.dlg h4 img{width:22px;height:22px;vertical-align:-5px;margin-right:6px}.dlg h4 small{color:#a8926e;font-weight:normal;margin-left:8px;font-size:13px}
.dlg h4 em{float:right;font-style:normal;font-size:13px;color:#d8a850}.dlg p{margin:0 0 8px;min-height:2.6em;line-height:1.35}
.dlg .ch{display:flex;flex-wrap:wrap;gap:6px;overflow-y:auto}
.dlg button{flex:1 1 40%;min-height:40px;border-radius:6px;border:1px solid #6a5236;background:#1e160f;color:#e8d4b0;font:14px Georgia,serif;text-align:left;padding:4px 10px}
.dlg button:active,.dlg button:hover{border-color:#f0c060;background:#3a2c1c}.dlg button[disabled]{opacity:.4}.dlg button b{color:#c9873a;margin-right:6px}`;

const roleOf = (s, i, n) => npcRole(n, s.ext[i]);
const titleFor = (s, i) => { const pl = plateOf(s, i); return pl && pl.known ? pl.name + (pl.title ? ' ' + pl.title : '') : 'Inconnu'; }; // le nom se gagne en parlant

function ui(app) {
  if (app.dlg) return app.dlg;
  const D = app.dlg = { el: null, idx: -1, src: null, mode: 'root', full: '', shown: 0, asked: new Set() };
  if (typeof document === 'undefined') return D;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  D.el = document.createElement('div'); D.el.className = 'dlg'; D.el.hidden = true;
  D.el.innerHTML = '<h4></h4><p></p><div class="ch"></div>'; document.body.appendChild(D.el);
  D.el.addEventListener('pointerup', (e) => { e.stopPropagation(); if (D.shown < D.full.length) D.shown = D.full.length; });
  window.addEventListener('keydown', (e) => {
    if (!D.src) return;
    if (e.code === 'Escape') closeDialog(app);
    const k = +e.key; if (k >= 1 && k <= 9) { const b = D.el.querySelectorAll('button')[k - 1]; if (b && !b.disabled) b.click(); }
  });
  return D;
}

function say(D, text) { D.full = text || ''; D.shown = 0; if (D.el) D.el.querySelector('p').textContent = ''; }

function head(app, D) {
  if (!D.el || !D.src) return;
  const s = app.state, cu = s && s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P).copper : 0;
  const face = D.src.face !== undefined ? portraitOf(app, D.src.face, true) : null; // la tête du PNJ, rendue depuis son vrai modèle (gfx_portrait.js)
  D.el.querySelector('h4').innerHTML = `${face ? `<i class="dlg-face" style="background-image:url(${face})"></i>` : ''}${(D.src.ico || []).map((k) => `<img src="${uiUrl(k)}" alt="">`).join('')}${D.src.title}<small>${D.src.sub || ''}</small><em>${cu} c</em>`;
}

function render(app, D) {
  if (!D.el || !D.src) return;
  head(app, D);
  const box = D.el.querySelector('.ch'); box.textContent = '';
  D.src.list(D.mode).forEach((c, i) => {
    const b = document.createElement('button'); b.innerHTML = i < 9 ? `<b>${i + 1}</b>` : ''; b.append(c.label);
    b.disabled = !!c.off || (D.mode === 'root' && D.asked.has(c.k) && (c.k === 'news' || c.k === 'who'));
    b.onclick = (e) => { e.stopPropagation(); pick(app, D, c.k); }; box.appendChild(b);
  });
}

function pick(app, D, k) {
  if (!D.src) return null; // dialogue déjà fermé (bouton fantôme)
  D.asked.add(k);
  const r = D.src.pick(k) || {};
  if (D.idx >= 0) { const s = app.state; noteDialog(s, D.idx, k, r); if (noteTalk(s, D.idx, k)) D.src.title = titleFor(s, D.idx); } // « Qui es-tu ? » : on sait son nom ; présent, vol : il s'en souviendra
  if (r.mode) D.mode = r.mode;
  if (r.text !== undefined && r.text !== '') say(D, r.text);
  if (r.close) { if (r.text && app.hud && app.hud.toast) { const t = app.hud.toast; t.textContent = r.text; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3200); } closeDialog(app); return r; }
  render(app, D);
  return r;
}

function show(app, D, src, text) {
  D.src = src; D.mode = 'root'; D.asked.clear(); say(D, text);
  if (D.el) { D.el.hidden = false; render(app, D); requestAnimationFrame(() => D.el.classList.add('on')); }
  return D.full;
}

// Ouvre le dialogue avec le PNJ idx ; retourne la réplique d'accueil (affichée aussi sans DOM).
export function openDialog(app, idx, greet) {
  const D = ui(app), s = app.state, n = getNpc(s, idx, N);
  D.idx = idx; app.talkIdx = idx;
  const qs = npcChoose.questState(s, idx), ico = [factionIcon(n, roleOf(s, idx, n))[0]]; if (qs) ico.push(['', 'ui_quest_available', 'ui_quest_active', 'ui_quest_ready'][qs]);
  const met = meet(s, idx), hi = npcChoose.greet(s, idx) || greet || LINES[hash2D(n.entityId, s.day, s.seed) % LINES.length]; // accueil selon la renommée locale, le foyer, la justice
  return show(app, D, { title: titleFor(s, idx), sub: ROLE_FR[roleOf(s, idx, n)] || '', at: null, ico, face: idx,
    list: (m) => npcChoices(s, idx, m), pick: (k) => npcChoose(s, idx, k) }, (met === 'intro' ? `Moi, c'est ${nameOf(n, s.ext[idx])}. ` : '') + hi); // il se présente s'il t'apprécie ou s'il est bavard (kin_know.js)
}
// Interpellation : le garde idx hèle le héros de loin (far cases) ; le dialogue ne propose que les choix de justice.arrestMenu.
openDialog.hail = (app, idx, far = 14) => { const t = openDialog(app, idx); if (app.dlg.src) app.dlg.src.far = far; return t; };

// Menu d'action générique : { title, sub, text, x, y, menu:[{k,label}], onPick(k) -> texte, bye? }. Un choix exécute puis ferme ; bye = libellé du refus ('' : aucun).
openDialog.sheet = (app, o) => {
  const D = ui(app); D.idx = -1; app.talkIdx = -1;
  return show(app, D, { title: o.title, sub: o.sub, at: { x: o.x, y: o.y },
    list: () => (o.bye === '' ? o.menu : o.menu.concat({ k: 'bye', label: o.bye || 'Rien.' })), pick: (k) => (k === 'bye' ? { close: true } : { text: o.onPick(k), close: true }) }, o.text);
};
openDialog.pick = (app, k) => app.dlg && app.dlg.src ? pick(app, app.dlg, k) : null;

export function closeDialog(app) {
  const D = app.dlg; if (!D || !D.src) return '';
  D.idx = -1; D.src = null; app.talkIdx = -1;
  if (D.el) { D.el.classList.remove('on'); setTimeout(() => { if (!D.src) D.el.hidden = true; }, 220); }
  return '';
}

// Par frame : machine à écrire (~45 car/s) ; ferme si le joueur s'éloigne (> 2 cases), meurt ou entre en combat.
export function stepDialog(app, dt) {
  const D = app.dlg, s = app.state; if (!D || !D.src || !s) return false;
  const p = getNpc(s, s.playerIdx, P), at = D.idx >= 0 ? getNpc(s, D.idx, N) : null;
  const far = at ? !(at.bitFlags & 1) || Math.max(Math.abs(at.gridX - p.gridX), Math.abs(at.gridY - p.gridY)) > (D.src.far || 2)
    : D.src.at && Math.max(Math.abs(D.src.at.x - p.gridX), Math.abs(D.src.at.y - p.gridY)) > 2;
  if (s.combat || far) { closeDialog(app); return false; }
  if (D.shown < D.full.length) { D.shown = Math.min(D.full.length, D.shown + dt * 45 + 0.5); if (D.el) D.el.querySelector('p').textContent = D.full.slice(0, D.shown | 0); }
  return D.idx >= 0;
}
openDialog.nameOf = nameOf; openDialog.roleFr = (s, i) => ROLE_FR[roleOf(s, i, getNpc(s, i, N))] || '';
