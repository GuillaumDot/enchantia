// www/src/ui_thumb.js — La grappe du pouce droit, épurée. Un gros bouton dans le coin ; trois gestes à places fixes sur l'arc ; « Tout »
// (volet de tous les gestes : chances, coût, raison d'un refus), « Finir » et « Annuler » sur un second arc, loin des gestes ; en combat tout se serre dans le coin (ui_thumb.css, fin). Un toucher
// = le geste : les chances sont écrites sur le bouton, en couleur (sûr, jouable, risqué), son coût en PA dans un losange (rouge : pas assez). Appui long sur Frapper : viser un membre.
// Combat : act_pick.pickCombat sur la liste de ui_tactics. Hors combat (placeExplore, 4 fois par seconde) : le bouton du contexte
// (input_move) au coin, Attaquer, Action (ui_grip), Dégainer (carry_fx), Utiliser autour, rien de grisé (act_pick.pickExplore).
import { pickCombat, pickExplore, oddsOf, canDo } from './act_pick.js'; import { pickBreath } from './sf_pick.js'; // au Souffle : cinq réponses autour du gros bouton
import { getNpc } from './state.js';

const N = {}, ANG = [180, 135, 90], R_IN = 118, ico = (n) => `url(./ui/${n}.webp)`, HOLD = 450;
const el = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const icoOf = (a) => a.css || ico(a.icon || 'icon_' + a.key);

// Une place sur l'arc (0, 1, 2) ou le coin (-1) ; null = hors de la grappe.
export function placeOn(e, slot) {
  e.classList.toggle('th-out', slot === null); e.classList.toggle('th-main', slot === -1); e.classList.toggle('th-sat', slot >= 0);
  if (slot >= 0) { e.style.setProperty('--a', ANG[slot] + 'deg'); e.style.setProperty('--r', R_IN + 'px'); }
}

function face(b, a, ap) { // icône, nom, chances en couleur, coût
  b.style.setProperty('--ico', icoOf(a)); b.children[0].textContent = a.label; b.children[1].textContent = a.hit != null ? a.hit + '\u202f%' : '';
  b.act = a; b.children[2].textContent = a.ap ? String(a.ap) : ''; b.classList.toggle('dear', (a.ap | 0) > ap); b.dataset.odds = oddsOf(a.hit); b.classList.toggle('off', !canDo(a, ap)); b.classList.toggle('lit', !!a.lit);
  b.setAttribute('aria-label', a.label + (a.hit != null ? `, ${a.hit} %` : '') + (a.ap ? `, ${a.ap} PA` : ''));
}

// Crée les boutons de combat dans la grappe : T = { main, side[3], all, fin }.
export function initThumb(hud, cluster, onAct) {
  const mk = (cls) => { const b = el('button', 'th-b ' + cls, cluster); el('span', 'th-l', b); el('span', 'th-p', b); el('span', 'th-c', b); return b; };
  const T = { main: mk('th-go'), side: [0, 1, 2].map(() => mk('th-s')), far: [0, 1].map(() => mk('th-s th-far')), all: el('button', 'th-all', cluster, '⋯'), fin: el('button', 'th-fin', cluster), list: [], P: null, key: '', sf: false };
  el('span', '', T.fin, 'Finir'); T.fin.setAttribute('aria-label', 'Finir le tour'); T.all.setAttribute('aria-label', 'Tous les gestes');
  let held = false, timer = 0; // Frapper : un toucher frappe, un appui long vise un membre
  T.main.addEventListener('pointerdown', () => { held = false; clearTimeout(timer); if (T.P && T.P.main.key === 'sf:press') { held = true; onAct('sf:press'); return; } timer = setTimeout(() => { if (T.P && /^(attack|sf:strike|sf:final)$/.test(T.P.main.key)) { held = true; onAct('aim'); } }, HOLD); });
  const up = () => clearTimeout(timer); T.main.addEventListener('pointerup', up); T.main.addEventListener('pointercancel', up); T.main.addEventListener('contextmenu', (e) => e.preventDefault());
  T.main.onclick = () => { if (held) { held = false; return; } if (T.P && !(performance.now() - T.swapT < 400)) onAct(T.P.main.key); }; // « Accélérer » vient de laisser la place à « Frapper » : le toucher en route ne frappe pas
  T.side.forEach((b, i) => { placeOn(b, i); b.onclick = () => { const a = T.P && T.P.side[i]; if (a) onAct(a.key); }; });
  T.far.forEach((b, i) => { placeOn(b, 0); b.style.setProperty('--a', [157.5, 112.5][i] + 'deg'); b.hidden = true; b.onclick = () => { const a = T.P && T.P.far && T.P.far[i]; if (a) onAct(a.key); }; }); // second arc : Frapper fort, Feinter (sf_pick.js)
  T.all.onclick = () => openAll(hud, T, onAct); T.fin.onclick = () => onAct('wait');
  return T;
}

// Par image en combat : v.actions (ui_tactics), v.ap, v.undo. Rien n'est réécrit si rien n'a changé.
export function drawThumb(hud, T, list, ap, undo, mine = true, fast = false) {
  const key = (list.sf ? 's' + (list.do ? list.do.k : '') : '') + list.map((a) => a.key + a.ap + a.label + (a.off ? 0 : 1) + (list.sf ? (a.lit ? 'l' : '') + (a.now ? 'n' : '') + (a.best ? 'b' : '') : '') + (a.hit | 0)).join() + ':' + ap + (undo ? 'u' : '') + (mine ? '' : fast ? 'f' : 'w');
  if (key === T.key) return T.P; T.key = key; T.list = list; T.ap = ap;
  const was = T.P && T.P.main.key, P = (T.P = list.sf ? pickBreath(list, ap, mine, list.do) : pickCombat(list, ap, mine, fast)); if ((was === 'fast') !== (P.main.key === 'fast')) T.swapT = performance.now(); // dans les deux sens
  face(T.main, P.main, ap); T.main.classList.toggle('wait', P.main.key === 'wait'); T.main.classList.toggle('fast', P.main.key === 'fast');
  T.side.forEach((b, i) => { const a = P.side[i]; b.hidden = !a; if (a) face(b, a, ap); }); T.far.forEach((b, i) => { const a = P.far && P.far[i]; b.hidden = !a; if (a) face(b, a, ap); });
  T.all.hidden = !P.more; T.fin.hidden = P.main.grp === 'end'; if (T.sf !== !!list.sf) { T.sf = !!list.sf; T.fin.children[0].textContent = T.sf ? 'Souffler' : 'Finir'; T.fin.setAttribute('aria-label', T.sf ? 'Reprendre haleine' : 'Finir le tour'); } if (hud.undoBtn) hud.undoBtn.hidden = !undo;
  if (hud.vx) openAll(hud, T, hud.vx.onAct); // volet ouvert : il suit le tour
  return P;
}

// Volet « Tout » : chaque geste du tour sur une ligne (icône, nom, ce qu'il fait, chances, coût) ; les refus disent pourquoi.
export function openAll(hud, T, onAct) {
  closeAll(hud); const P = T.P, ap = T.ap | 0; if (!P) return null;
  const vx = (hud.vx = el('div', 'vx', hud.root)); vx.onAct = onAct; const box = el('div', 'vx-box', vx);
  vx.onpointerdown = (e) => { if (e.target === vx) closeAll(hud); };
  if (T.legend) el('p', 'vx-h', box).innerHTML = T.legend(ap);
  const rows = [P.main].concat(P.side, P.far || [], P.rest).filter((a, i, L) => a.grp !== 'end' && a.grp !== 'go' && L.indexOf(a) === i);
  for (const a of rows) {
    const ok = canDo(a, ap), b = el('button', 'vx-r' + (ok ? '' : ' off'), box); b.style.setProperty('--ico', icoOf(a)); b.dataset.odds = oddsOf(a.hit);
    el('b', '', b, a.label); el('small', '', b, ok ? a.sub || a.tip || '' : a.why || (a.ap > ap ? `${a.ap} PA requis` : 'Pas maintenant')); el('em', '', b, a.hit != null ? a.hit + '\u202f%' : ''); el('i', '', b, a.ap ? a.ap + '\u202fPA' : '');
    b.onclick = (e) => { e.stopPropagation(); if (!ok) return; closeAll(hud); onAct(a.key); };
  }
  el('button', 'vx-x', box, 'Fermer').onclick = (e) => { e.stopPropagation(); closeAll(hud); };
  return vx;
}
export const closeAll = (hud) => { if (hud && hud.vx) { hud.vx.remove(); hud.vx = null; } };

// L'objet rapide ne sert que blessé, affamé, assoiffé ou transi (sinon il reste à la ceinture, dans le Sac).
const needy = (s) => { const b = s.playerIdx >= 0 && getNpc(s, s.playerIdx, N); return !!b && (b.hp < b.maxHp || b.hunger > 128 || b.thirst > 128 || b.cold > 128); };

// Hors combat, 4 fois par seconde : qui va au coin, qui sur l'arc, qui disparaît.
export function placeExplore(app) {
  const hud = app.hud, cl = hud && hud.cluster; if (!cl || app.state.combat) return null;
  const J = app.joy, A = app.atk, G = app.grip, W = cl.querySelector('.hud-wield'), it = J && J.act && !J.act.hidden ? J.it : null, s = app.state;
  const on = (b) => !!b && !b.hidden && !b.classList.contains('off');
  const P = pickExplore({ ctx: it ? it.label : '', ctxAttack: !!(it && (it.kind === 'attack' || (it.kind === 'beast' && it.menu && it.menu[0].k === 'attack'))),
    foe: !!(A && on(A.hit)), grip: G && on(G.b) ? G.l.textContent : '', gripEnd: !!(G && G.b.classList.contains('on')), use: !!(A && on(A.use)) && needy(s), wield: on(W) });
  const E = { ctx: J && J.act, attack: A && A.hit, grip: G && G.b, use: A && A.use, wield: W };
  for (const k in E) if (E[k]) placeOn(E[k], P.main === k ? -1 : P.side.includes(k) ? P.side.indexOf(k) : null);
  return P;
}
