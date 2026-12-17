// www/src/ui_dialog.js — Dialogue PNJ et menus d'action : sa réplique en sous-titre en bas à gauche (la scène reste devant), texte tapé ; les
// réponses en colonne à droite, une par ligne (1-9 / Échap ; en portrait, sous la réplique) ; le reste de l'interface s'efface (body.talking).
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
const CSS = `.dlg{position:fixed;inset:0;z-index:30;pointer-events:none;opacity:0;transition:opacity .25s;display:grid;grid-template-columns:minmax(0,1fr) min(300px,36vw);column-gap:clamp(12px,3vw,36px);
align-items:end;padding:max(10px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(22px,env(safe-area-inset-left));color:#f3e8d2;font:15px Georgia,serif;
background:linear-gradient(to left,rgba(10,7,4,.84),rgba(10,7,4,.62) min(300px,36vw),rgba(10,7,4,0) min(440px,54vw)),linear-gradient(to top,rgba(10,7,4,.72),rgba(10,7,4,.34) 24%,rgba(10,7,4,0) 44%)}
.dlg.on{opacity:1}.dlg[hidden]{display:none}.dlg.on>*{pointer-events:auto}
.dlg-say{max-width:600px;transform:translateY(8px);transition:transform .3s}.dlg.on .dlg-say,.dlg.on .ch{transform:none}
.dlg h4{margin:0 0 5px;display:flex;align-items:center;gap:7px;font:16px/1.2 var(--fell,Georgia),serif;color:#f0c060;letter-spacing:.4px;text-shadow:0 1px 3px #000}
.dlg h4 .dlg-face{width:34px;height:34px}.dlg h4 img{width:17px;height:17px;opacity:.85}.dlg h4 small{color:#bfa882;font:italic 12.5px Georgia,serif;letter-spacing:0}.dlg h4 em{font:12px Georgia,serif;color:#d8a85099;margin-left:6px}
.dlg-say>p{margin:0;min-height:1.4em;max-height:30vh;overflow-y:auto;scrollbar-width:none;font:italic 16.5px/1.42 Georgia,serif;text-wrap:pretty;text-shadow:0 1px 3px #000,0 0 10px #000a}
.ch{display:flex;flex-direction:column;max-height:100%;min-height:0;transform:translateX(14px);transition:transform .3s;background:linear-gradient(rgba(201,164,92,.34),rgba(201,164,92,.34)) 6px 0/1px 100% no-repeat}
.chl{display:flex;flex-direction:column;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;padding:2px 0}.chl.fade{-webkit-mask-image:linear-gradient(#000 calc(100% - 30px),#0000);mask-image:linear-gradient(#000 calc(100% - 30px),#0000)}
.dlg button{position:relative;display:flex;align-items:baseline;gap:8px;flex:none;width:100%;min-height:36px;padding:7px 10px 7px 22px;border:0;border-image:none;border-radius:0 3px 3px 0;background:none;box-shadow:none;letter-spacing:0;font-variant:normal;color:#ecdcbce0;
font:15px/1.25 Georgia,serif;text-align:left;text-shadow:0 1px 2px #000;transition:background .15s,color .15s}
.dlg button::before{content:'';position:absolute;left:3px;top:calc(50% - 3.5px);width:6px;height:6px;transform:rotate(45deg);border:1px solid rgba(201,164,92,.7);background:#120c07}
.dlg button:active,.dlg button:hover,.dlg button:focus-visible{background:linear-gradient(to right,rgba(240,192,96,.17),rgba(240,192,96,0));color:#fff3d6;outline:0}.dlg button:active::before,.dlg button:hover::before,.dlg button:focus-visible::before{background:#f0c060;border-color:#f0c060}
.dlg button[disabled]{opacity:.38}.dlg button.asked{color:#e8d4b080}.dlg button.asked::before{background:rgba(201,164,92,.42)}
.dlg button.hot{color:#f2a586}.dlg button.hot::before{border-color:rgba(242,135,106,.8)}.dlg button.more{color:#c9a45c;font-style:italic}.dlg button.more::before{border-style:dotted}
.dlg button.bye{margin-top:4px;color:#bfa882;font-style:italic}.dlg button.bye::before{display:none}
.dlg button b{min-width:1ch;color:#c9873a99;font:11px Georgia,serif}@media (hover:none){.dlg button b{display:none}}
.dlg .ken{position:static;width:auto;max-height:22vh;padding:0 0 7px 41px;background:none;transform:none;font-size:12.5px;color:#dccdb0}.dlg .ken header .kf,.dlg .ken header b{display:none}
.dlg .ken small{font-size:11.5px}.dlg .ken .km{margin:1px 0 3px}.dlg .ken h5{display:inline;margin:0 6px 0 0}.dlg .ken .kb p{display:inline}.dlg .ken .kb p::after{content:'';display:block;height:2px}
@media (max-aspect-ratio:5/4){.dlg{grid-template-columns:minmax(0,1fr);row-gap:10px;align-content:end;background:linear-gradient(to top,rgba(10,7,4,.86),rgba(10,7,4,.55) 52%,rgba(10,7,4,0) 74%)}.ch{max-height:46vh}}
@media (prefers-reduced-motion:reduce){.dlg,.dlg-say,.ch{transition:none}}`;

const roleOf = (s, i, n) => npcRole(n, s.ext[i]);
const HOT = /^(rob|s_fight|strike|h_fight|defy|rs_scare|threat|menace)$/; // choix qui menacent ou tirent l'arme (interact_npc, interact_social, hail_lines, pick_halt, reserve_talk, witness_talk, justice)
const titleFor = (s, i) => { const pl = plateOf(s, i); return pl && pl.known ? pl.name + (pl.title ? ' ' + pl.title : '') : pl && pl.fem ? 'Inconnue' : 'Inconnu'; }; // le nom se gagne en parlant

function ui(app) {
  if (app.dlg) return app.dlg;
  const D = app.dlg = { el: null, idx: -1, src: null, mode: 'root', full: '', shown: 0, asked: new Set(), x0: 0 }; // x0 : où poser le sujet du plan (NDC, gfx_shots)
  if (typeof document === 'undefined') return D;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  D.el = document.createElement('div'); D.el.className = 'dlg'; D.el.hidden = true;
  D.el.innerHTML = '<div class="dlg-say"><h4></h4><p></p></div><div class="ch"></div>'; document.body.appendChild(D.el);
  D.el.addEventListener('pointerup', (e) => { e.stopPropagation(); if (D.shown < D.full.length) D.shown = D.full.length; });
  window.addEventListener('resize', () => { if (D.src) aim(app, D); });
  window.addEventListener('keydown', (e) => {
    if (!D.src) return;
    if (e.code === 'Escape') closeDialog(app);
    const k = +e.key; if (k >= 1 && k <= 9) { const b = D.el.querySelectorAll('button')[k - 1]; if (b && !b.disabled) b.click(); }
  });
  return D;
}

// Centre de la bande libre à gauche de la colonne des réponses (et d'une fiche du regard restée en haut-gauche), en NDC : gfx_shots y place le sujet.
function aim(app, D) {
  const W = innerWidth || 1, c = D.el.querySelector('.ch'), k = app.ken && app.ken.classList.contains('on') && !D.el.contains(app.ken) ? app.ken : null; // offsetLeft : sans les glissés d'ouverture
  const l = k ? k.offsetLeft + k.offsetWidth : 0, r = c && c.offsetWidth && c.offsetLeft > W / 2 ? c.offsetLeft : W;
  D.x0 = Math.max(-0.4, Math.min(0.4, (l + r) / W - 1));
}

function toast(app, text) { if (!text || !app.hud || !app.hud.toast) return; const t = app.hud.toast; t.textContent = text; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3200); }
function say(D, text) { D.full = text || ''; D.shown = 0; if (D.el) D.el.querySelector('.dlg-say>p').textContent = ''; }

function head(app, D) {
  if (!D.el || !D.src) return;
  const s = app.state, cu = s && s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P).copper : 0;
  const face = D.src.face !== undefined ? portraitOf(app, D.src.face, true) : null; // la tête du PNJ, rendue depuis son vrai modèle (gfx_portrait.js)
  D.el.querySelector('h4').innerHTML = `${face ? `<i class="dlg-face" style="background-image:url(${face})"></i>` : ''}${(D.src.ico || []).map((k) => `<img src="${uiUrl(k)}" alt="">`).join('')}${D.src.title}<small>${D.src.sub || ''}</small><em>${cu} c</em>`;
  const k = kenCard(app, D.idx), say = D.el.querySelector('.dlg-say'); // ce que ton perso sait de lui et ce qu'il voit (ui_ken.js) : sous son nom, le haut de l'écran reste aux visages
  if (k && k.parentNode !== say) say.insertBefore(k, say.querySelector('.dlg-say>p'));
}

function render(app, D) {
  if (!D.el || !D.src) return;
  head(app, D);
  const box = D.el.querySelector('.ch'), l = document.createElement('div'); box.textContent = ''; l.className = 'chl'; box.appendChild(l); // la liste défile, l'adieu reste en bas
  const all = D.src.list(D.mode), off = (c) => !!c.off, said = (c) => D.asked.has(c.k) && talkTurn.chat(c.k); // redemander reste possible : ça lasse (npc_patience.js)
  const bye = all.filter((c) => c.k === 'bye'), rest = all.filter((c) => c.k !== 'bye'), open = rest.filter((c) => !off(c));
  let vis = open.concat(rest.filter(off), bye); // hors de portée (cuivre, état) : en fin de colonne, avant l'adieu
  if (!D.more && all.length > 8) vis = open.filter((c) => !said(c)).concat(open.filter(said)).slice(0, 6).concat({ k: '_more', label: 'Autres…' }, bye); // plus de 8 : 6 encore à demander, « Autres… », l'adieu
  vis.forEach((c, i) => {
    const b = document.createElement('button'); b.innerHTML = i < 9 ? `<b>${i + 1}</b>` : ''; b.append(c.label); b.disabled = off(c);
    b.className = c.k === 'bye' ? 'bye' : c.k === '_more' ? 'more' : said(c) ? 'asked' : HOT.test(c.k) || c.hot ? 'hot' : ''; // menacer, dégainer : couleur de braise
    b.onclick = (e) => { e.stopPropagation(); if (c.k === '_more') { D.more = true; render(app, D); } else pick(app, D, c.k); }; (c.k === 'bye' ? box : l).appendChild(b);
  });
  l.onscroll = () => l.classList.toggle('fade', l.scrollTop + l.clientHeight < l.scrollHeight - 2); l.onscroll(); aim(app, D); // fondu en bas : il en reste dessous ; sujet du plan recentré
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
  if (D.shown < D.full.length) { D.shown = Math.min(D.full.length, D.shown + dt * 45 + 0.5); if (D.el) { const q = D.el.querySelector('.dlg-say>p'); q.textContent = D.full.slice(0, D.shown | 0); q.scrollTop = q.scrollHeight; } } // le texte long défile avec la frappe
  return D.idx >= 0;
}
openDialog.nameOf = nameOf; openDialog.roleFr = (s, i) => roleFr(s, i, getNpc(s, i, N));
