// www/src/ui_dialog.js — Dialogue PNJ et menus d'action : sous-titre sur un fondu en bas de l'écran (la scène reste devant), texte tapé, choix
// en pastilles discrètes (1-9 / Échap) ; le reste de l'interface s'efface pendant l'échange (body.talking).
// Sujets et effets : interact_npc.js (pur). openDialog.sheet sert aux menus feu / eau / bête (choix -> callback, puis fermeture).
import { getNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { npcChoices, npcChoose, nameOf, LINES } from './interact_npc.js';
import { factionIcon, repIcon, uiUrl } from './ui_status.js';
import { kenCard } from './ui_ken.js'; import { meet, noteTalk } from './kin_know.js'; import { noteDialog } from './nemesis.js'; import { plateOf } from './ui_plate.js'; import { portraitOf } from './gfx_portrait.js';
import { personOf } from './npc_names.js';
import { talkOpen, talkTurn } from './npc_patience.js'; import { talkStart, talkClock, talkStop } from './talk_clock.js';

const N = {}, P = {};
const ROLE_FR = { guard: 'Garde', scout: 'Éclaireur', scholar: 'Érudit', priest: 'Prêtre', smith: 'Forgeron', farmer: 'Paysan', hunter: 'Chasseur',
  merchant: 'Marchand', beggar: 'Mendiant', child: 'Enfant', wanderer: 'Vagabond', bandit: 'Brigand', raider_bow: 'Pillard', cultist: 'Cultiste', warlord: 'Chef de guerre', carter: 'Roulier' };
const ROLE_F = { scout: 'Éclaireuse', scholar: 'Érudite', priest: 'Prêtresse', smith: 'Forgeronne', farmer: 'Paysanne', hunter: 'Chasseresse', merchant: 'Marchande',
  beggar: 'Mendiante', wanderer: 'Vagabonde', bandit: 'Brigande', raider_bow: 'Pillarde', warlord: 'Cheffe de guerre', carter: 'Roulière' };
const roleFr = (s, i, n) => { const r = roleOf(s, i, n); return (personOf(s, i).sex && ROLE_F[r]) || ROLE_FR[r] || ''; };
const CSS = `.dlg{position:fixed;left:0;right:0;bottom:0;z-index:30;opacity:0;transform:translateY(10px);transition:opacity .25s,transform .25s;pointer-events:none;
padding:30px max(24px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(24px,env(safe-area-inset-left));display:flex;flex-direction:column;align-items:center;max-height:56vh;
background:linear-gradient(to top,rgba(10,7,4,.74),rgba(10,7,4,.5) 58%,rgba(10,7,4,0));color:#f3e8d2;font:15px Georgia,serif;text-align:center}
.dlg.on{opacity:1;transform:none}.dlg[hidden]{display:none}.dlg.on>*{pointer-events:auto}
.dlg h4{margin:0 0 2px;font:15px/1.2 var(--fell,Georgia),serif;color:#f0c060;letter-spacing:.4px;text-shadow:0 1px 3px #000;display:flex;align-items:center;justify-content:center;gap:6px}
.dlg h4 img{width:17px;height:17px;opacity:.85}.dlg h4 small{color:#bfa882;font:italic 12px Georgia,serif}.dlg h4 em{font:12px Georgia,serif;color:#d8a85099;margin-left:4px}
.dlg p{margin:0 0 6px;max-width:min(680px,84vw);min-height:1.3em;flex:0 0 auto;max-height:24vh;overflow-y:auto;font:italic 16px/1.32 Georgia,serif;text-shadow:0 1px 3px #000,0 0 10px #000a}
.dlg .ch{display:flex;flex-wrap:wrap;justify-content:center;gap:2px 4px;max-width:min(800px,94vw);min-height:0;overflow-y:auto;flex:0 1 auto}
.dlg button{flex:0 0 auto;min-height:32px;padding:4px 11px;border:0;border-radius:16px;background:rgba(18,12,7,.32);color:#e8d4b0d9;font:14px Georgia,serif;text-shadow:0 1px 2px #000;transition:background .15s,color .15s}
.dlg button:active,.dlg button:hover{background:rgba(240,192,96,.18);color:#fff3d6}.dlg button[disabled]{opacity:.35}.dlg button.asked{color:#e8d4b07a}.dlg button b{color:#c9873a99;font-size:11px;margin-right:5px}
@media (hover:none){.dlg button b{display:none}}`;

const roleOf = (s, i, n) => npcRole(n, s.ext[i]);
const titleFor = (s, i) => { const pl = plateOf(s, i); return pl && pl.known ? pl.name + (pl.title ? ' ' + pl.title : '') : pl && pl.fem ? 'Inconnue' : 'Inconnu'; }; // le nom se gagne en parlant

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

function toast(app, text) { if (!text || !app.hud || !app.hud.toast) return; const t = app.hud.toast; t.textContent = text; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3200); }
function say(D, text) { D.full = text || ''; D.shown = 0; if (D.el) D.el.querySelector('p').textContent = ''; }

function head(app, D) {
  if (!D.el || !D.src) return;
  const s = app.state, cu = s && s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P).copper : 0;
  const face = D.src.face !== undefined ? portraitOf(app, D.src.face, true) : null; // la tête du PNJ, rendue depuis son vrai modèle (gfx_portrait.js)
  D.el.querySelector('h4').innerHTML = `${face ? `<i class="dlg-face" style="background-image:url(${face})"></i>` : ''}${(D.src.ico || []).map((k) => `<img src="${uiUrl(k)}" alt="">`).join('')}${D.src.title}<small>${D.src.sub || ''}</small><em>${cu} c</em>`;
  kenCard(app, D.idx); // dans le coin : ce que ton perso sait de lui et ce qu'il voit (ui_ken.js)
}

function render(app, D) {
  if (!D.el || !D.src) return;
  head(app, D);
  const box = D.el.querySelector('.ch'); box.textContent = '';
  const all = D.src.list(D.mode), off = (c) => !!c.off; // redemander reste possible : ça lasse (npc_patience.js)
  let vis = all; // plus de 8 choix : les 6 premiers encore ouverts, « Autres… », puis l'adieu ; la scène garde la place
  if (!D.more && all.length > 8) { const bye = all.filter((c) => c.k === 'bye'); vis = all.filter((c) => c.k !== 'bye' && !off(c)).slice(0, 6).concat({ k: '_more', label: 'Autres…' }, bye); }
  vis.forEach((c, i) => {
    const b = document.createElement('button'); b.innerHTML = i < 9 ? `<b>${i + 1}</b>` : ''; b.append(c.label); b.disabled = off(c); if (D.asked.has(c.k) && talkTurn.chat(c.k)) b.className = 'asked';
    b.onclick = (e) => { e.stopPropagation(); if (c.k === '_more') { D.more = true; render(app, D); } else pick(app, D, c.k); }; box.appendChild(b);
  });
}

function pick(app, D, k) {
  if (!D.src) return null; // dialogue déjà fermé (bouton fantôme)
  D.asked.add(k);
  const r = D.src.pick(k) || {};
  if (D.idx >= 0) { const s = app.state; noteDialog(s, D.idx, k, r); noteTalk(s, D.idx, k); D.src.title = titleFor(s, D.idx); } // « Qui es-tu ? » : on sait son nom ; présent, vol : il s'en souviendra
  if (r.mode) { D.more = D.more && r.mode === D.mode; D.mode = r.mode; }
  if (r.text !== undefined && r.text !== '') say(D, r.text);
  if (r.close) { toast(app, r.text); closeDialog(app); return r; }
  render(app, D);
  return r;
}

function show(app, D, src, text) {
  D.src = src; D.mode = 'root'; D.more = false; D.asked.clear(); say(D, text);
  if (D.el) { D.el.hidden = false; render(app, D); requestAnimationFrame(() => D.el.classList.add('on')); document.body.classList.add('talking'); } // le reste de l'interface s'efface (ui_book.css)
  return D.full;
}

// Ouvre le dialogue avec le PNJ idx ; retourne la réplique d'accueil (affichée aussi sans DOM).
export function openDialog(app, idx, greet, lead = '') { // lead : sa première réaction (sursaut, méfiance, joie : disposition.js)
  const D = ui(app), s = app.state, n = getNpc(s, idx, N), busy = openDialog.hailing ? null : talkStart(s, idx); // il vient de te planter là : il passe son chemin (talk_clock.js)
  if (busy) { toast(app, busy.text); return busy.text; }
  D.idx = idx; app.talkIdx = idx;
  const qs = npcChoose.questState(s, idx), ico = [factionIcon(n, roleOf(s, idx, n))[0]]; if (qs) ico.push(['', 'ui_quest_available', 'ui_quest_active', 'ui_quest_ready'][qs]);
  const met = meet(s, idx), cold = talkOpen(s, idx); // il se présente s'il t'apprécie ou s'il est bavard (kin_know.js) ; cold : il t'a déjà coupé court (npc_patience.js)
  const list = (m) => { const l = npcChoices(s, idx, m); return cold && m === 'root' ? l.filter((c) => !talkTurn.chat(c.k)) : l; }; // fâché : affaires seulement, plus de causette
  const pick = (k) => (D.mode === 'root' && !D.src.far ? talkTurn(s, idx, k, () => npcChoose(s, idx, k)) : npcChoose(s, idx, k)); // sa patience selon ses priorités (mind.js)
  return show(app, D, { title: titleFor(s, idx), sub: roleFr(s, idx, n), at: null, ico, face: idx, list, pick },
    cold ? cold.text : (met === 'intro' ? `Moi, c'est ${nameOf(n, s.ext[idx])}. ` : '') + (lead ? lead + ' ' : '') + (npcChoose.greet(s, idx) || greet || LINES[0])); // sa première réaction (disposition.js), puis l'accueil : renommée locale, foyer, justice, sinon ce qu'il voit sur le héros ou ce qu'il fait (npc_talk.js)
}
// Interpellation : le garde idx hèle le héros de loin (far cases) ; le dialogue ne propose que les choix de justice.arrestMenu.
openDialog.hail = (app, idx, far = 14) => { openDialog.hailing = true; const t = openDialog(app, idx); openDialog.hailing = false; if (app.dlg.src) app.dlg.src.far = far; return t; }; // c'est lui qui veut parler : ni refus ni horloge

// Menu d'action générique : { title, sub, text, x, y, menu:[{k,label}], onPick(k) -> texte, bye? }. Un choix exécute puis ferme ; bye = libellé du refus ('' : aucun).
openDialog.sheet = (app, o) => {
  const D = ui(app); D.idx = -1; app.talkIdx = -1;
  return show(app, D, { title: o.title, sub: o.sub, at: { x: o.x, y: o.y },
    list: () => (o.bye === '' ? o.menu : o.menu.concat({ k: 'bye', label: o.bye || 'Rien.' })), pick: (k) => (k === 'bye' ? { close: true } : { text: o.onPick(k), close: true }) }, o.text);
};
openDialog.pick = (app, k) => app.dlg && app.dlg.src ? pick(app, app.dlg, k) : null;

export function closeDialog(app) {
  const D = app.dlg; if (!D || !D.src) return '';
  if (D.idx >= 0 && app.state) talkStop(app.state, D.idx); // il reprend sa journée
  D.idx = -1; D.src = null; app.talkIdx = -1;
  kenCard(app, -1); if (D.el) { D.el.classList.remove('on'); document.body.classList.remove('talking'); setTimeout(() => { if (!D.src) D.el.hidden = true; }, 220); }
  return '';
}

// Par frame : machine à écrire (~45 car/s) ; ferme si le joueur s'éloigne (> 2 cases), meurt ou entre en combat.
export function stepDialog(app, dt) {
  const D = app.dlg, s = app.state; if (!D || !D.src || !s) return false;
  const p = getNpc(s, s.playerIdx, P), at = D.idx >= 0 ? getNpc(s, D.idx, N) : null;
  const far = at ? !(at.bitFlags & 1) || Math.max(Math.abs(at.gridX - p.gridX), Math.abs(at.gridY - p.gridY)) > (D.src.far || 2)
    : D.src.at && Math.max(Math.abs(D.src.at.x - p.gridX), Math.abs(D.src.at.y - p.gridY)) > 2;
  if (s.combat || far) { closeDialog(app); return false; }
  const tc = D.idx >= 0 && !D.src.far ? talkClock(s, D.idx) : null; // le temps file : il presse le héros, puis s'en va (talk_clock.js)
  if (tc && tc.close) { say(D, tc.text); toast(app, tc.text); closeDialog(app); return false; }
  if (tc) { D.full += (D.full ? ' ' : '') + tc.text; }
  if (D.shown < D.full.length) { D.shown = Math.min(D.full.length, D.shown + dt * 45 + 0.5); if (D.el) { const q = D.el.querySelector('p'); q.textContent = D.full.slice(0, D.shown | 0); q.scrollTop = q.scrollHeight; } } // le texte long défile avec la frappe
  return D.idx >= 0;
}
openDialog.nameOf = nameOf; openDialog.roleFr = (s, i) => roleFr(s, i, getNpc(s, i, N));
