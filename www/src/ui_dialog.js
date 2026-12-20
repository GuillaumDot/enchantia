// www/src/ui_dialog.js — Dialogue PNJ et menus d'action : lecture claire sur fond lisible, fil d'échanges récent (Vous / PNJ),
// dévoilement mot à mot fluide (talk_show.js), auto-scroll intelligent qui ne vole jamais la main au lecteur et repère « ↓ Lire la suite »
// (talk_read.js) ; réponses en colonne dédiée à droite (ou sous la réplique en portrait) avec familles dépliables (1-9 / Échap).
import { getNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { npcChoices, npcChoose, nameOf, LINES } from './interact_npc.js';
import { factionIcon, repIcon, uiUrl } from './ui_status.js';
import { kenCard } from './ui_ken.js'; import { meet, noteTalk } from './kin_know.js'; import { noteDialog } from './nemesis.js'; import { plateOf } from './ui_plate.js'; import { portraitOf } from './gfx_portrait.js';
import { personOf } from './npc_names.js';
import { talkOpen, talkTurn } from './npc_patience.js'; import { talkStart, talkClock, talkStop } from './talk_clock.js'; import { famGroup, paceOf } from './talk_show.js';
import { DLG_CSS, isAtBottom, scrollState, shouldAutoScroll, isScrollDrag, pushExchange } from './talk_read.js';
const N = {}, P = {};
const ROLE_FR = { guard: 'Garde', scout: 'Éclaireur', scholar: 'Érudit', priest: 'Prêtre', smith: 'Forgeron', farmer: 'Paysan', hunter: 'Chasseur',
  merchant: 'Marchand', beggar: 'Mendiant', child: 'Enfant', wanderer: 'Vagabond', bandit: 'Brigand', raider_bow: 'Pillard', cultist: 'Cultiste', warlord: 'Chef de guerre', carter: 'Roulier' };
const ROLE_F = { scout: 'Éclaireuse', scholar: 'Érudite', priest: 'Prêtresse', smith: 'Forgeronne', farmer: 'Paysanne', hunter: 'Chasseresse', merchant: 'Marchande',
  beggar: 'Mendiante', wanderer: 'Vagabonde', bandit: 'Brigande', raider_bow: 'Pillarde', warlord: 'Cheffe de guerre', carter: 'Roulière' };
const roleOf = (s, i, n) => npcRole(n, s.ext[i]);
const roleFr = (s, i, n) => { const r = roleOf(s, i, n); return (personOf(s, i).sex && ROLE_F[r]) || ROLE_FR[r] || ''; };
const HOT = /^(rob|s_fight|strike|h_fight|defy|rs_scare|threat|menace)$/; // choix hostiles
const titleFor = (s, i) => { const pl = plateOf(s, i); return pl && pl.known ? pl.name + (pl.title ? ' ' + pl.title : '') : pl && pl.fem ? 'Inconnue' : 'Inconnu'; };
const scrollBeh = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth');
function ui(app) {
  if (app.dlg) return app.dlg;
  const D = app.dlg = { el: null, idx: -1, src: null, mode: 'root', full: '', shown: 0, asked: new Set(), x0: 0, log: [], pin: true, picked: false, drag: false, py: 0 };
  if (typeof document === 'undefined') return D;
  const st = document.createElement('style'); st.textContent = DLG_CSS; document.head.appendChild(st);
  D.el = document.createElement('div'); D.el.className = 'dlg'; D.el.hidden = true;
  D.el.innerHTML = '<div class="dlg-say"><h4></h4><div class="dlg-log" hidden></div><p></p><div class="dlg-more" role="button" tabindex="0" hidden>↓ Lire la suite</div></div><div class="ch"></div>';
  document.body.appendChild(D.el);
  const more = D.el.querySelector('.dlg-more'), jumpDown = (e) => {
    e.stopPropagation(); const q = D.el.querySelector('.dlg-say>p'); if (!q) return;
    D.pin = true; q.scrollTo({ top: q.scrollHeight, behavior: scrollBeh() }); edge(D, q);
  };
  more.addEventListener('click', jumpDown);
  more.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jumpDown(e); } });
  D.el.addEventListener('pointerdown', (e) => { D.py = e.clientY || 0; D.drag = false; });
  D.el.addEventListener('pointermove', (e) => { if (!D.drag && isScrollDrag(D.py, e.clientY || 0)) D.drag = true; });
  D.el.addEventListener('pointerup', (e) => {
    e.stopPropagation(); const dragged = D.drag; D.drag = false;
    if (!dragged && D.shown < D.full.length && !e.target.closest('.ch') && !e.target.closest('.dlg-more')) D.shown = D.full.length;
  });
  window.addEventListener('resize', () => { if (D.src) { aim(app, D); const q = D.el.querySelector('.dlg-say>p'); if (q) edge(D, q); } });
  window.addEventListener('keydown', (e) => {
    if (!D.src) return;
    if (e.code === 'Escape') { if (D.fam && D.mode === 'root') { D.fam = null; render(app, D); } else closeDialog(app); }
    const k = +e.key; if (k >= 1 && k <= 9) { const b = vis(D)[k - 1]; if (b && !b.disabled) b.click(); }
  });
  return D;
}
function aim(app, D) {
  const W = innerWidth || 1, c = D.el.querySelector('.ch'), k = app.ken && app.ken.classList.contains('on') && !D.el.contains(app.ken) ? app.ken : null;
  const l = k ? k.offsetLeft + k.offsetWidth : 0, r = c && c.offsetWidth && c.offsetLeft > W / 2 ? c.offsetLeft : W;
  D.x0 = Math.max(-0.4, Math.min(0.4, (l + r) / W - 1));
}
function toast(app, text) { if (!text || !app.hud || !app.hud.toast) return; const t = app.hud.toast; t.textContent = text; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3200); }
const vis = (D) => [...D.el.querySelectorAll('button')].filter((b) => !b.closest('[hidden]'));
function renderLog(D) {
  const box = D.el && D.el.querySelector('.dlg-log'); if (!box) return;
  box.textContent = ''; box.hidden = !D.log.length;
  if (!D.log.length) return;
  const whoNpc = (D.src && D.src.title) || 'Interlocuteur';
  for (const item of D.log) {
    const row = document.createElement('div'); row.className = 'dlg-turn ' + item.who;
    const b = document.createElement('b'); b.textContent = item.who === 'you' ? 'Vous' : whoNpc;
    row.append(b, item.text); box.appendChild(row);
  }
  box.scrollTop = box.scrollHeight;
}
function edge(D, q) {
  if (!q) return;
  const hasRev = !!q.querySelector('span.on:last-child');
  const st = scrollState(q.scrollTop, q.clientHeight, q.scrollHeight, hasRev);
  q.classList.toggle('up', st.hasUp); q.classList.toggle('dn', st.hasDown);
  const more = D.el && D.el.querySelector('.dlg-more'); if (more) more.hidden = !st.hasDown;
}
function say(D, text, add) {
  const from = add ? D.full.length + (D.full ? 1 : 0) : 0; D.full = add && D.full ? D.full + ' ' + text : text || '';
  if (!add) { D.shown = 0; D.pace = []; D.wi = 0; D.tw = 0; D.ws = []; D.ln = -1; D.pin = true; }
  const P0 = paceOf(D.full, from); D.pace.push(...P0); const q = D.el && D.el.querySelector('.dlg-say>p'); if (!q) return;
  if (!add) {
    q.textContent = ''; q.scrollTop = 0; q.className = '';
    q.onscroll = () => { D.pin = isAtBottom(q.scrollTop, q.clientHeight, q.scrollHeight); edge(D, q); };
  } else if (from) q.append(' ');
  for (const [a, b] of P0) { const w = document.createElement('span'); w.textContent = D.full.slice(a, b); q.appendChild(w); D.ws.push(w); }
  edge(D, q);
}
function reveal(D) {
  const q = D.el && D.el.querySelector('.dlg-say>p'), all = D.shown >= D.full.length && D.pace.length - D.wi > 1;
  while (D.wi < D.pace.length && D.pace[D.wi][1] <= D.shown) {
    const w = D.ws[D.wi++]; if (!w || !q || !w.isConnected) continue; w.className = 'on';
    if (!all && w.offsetTop !== D.ln) {
      D.ln = w.offsetTop;
      const y = w.offsetTop + w.offsetHeight - q.clientHeight;
      if (y > q.scrollTop + 1 && shouldAutoScroll(D.pin, D.picked, D.drag)) q.scrollTo({ top: y + 4, behavior: scrollBeh() });
    }
  }
  if (D.wi >= D.pace.length) D.picked = false;
  if (q && q.isConnected) edge(D, q);
}
function head(app, D) {
  if (!D.el || !D.src) return;
  const s = app.state, cu = s && s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P).copper : 0;
  const face = D.src.face !== undefined ? portraitOf(app, D.src.face, true) : null;
  const icoHtml = (D.src.ico || []).map((k) => '<img src="' + uiUrl(k) + '" alt="">').join('');
  D.el.querySelector('h4').innerHTML = (face ? '<i class="dlg-face" style="background-image:url(' + face + ')"></i>' : '') + icoHtml + D.src.title + '<small>' + (D.src.sub || '') + '</small><em>' + cu + ' c</em>';
  const k = kenCard(app, D.idx), sayBox = D.el.querySelector('.dlg-say');
  if (k && k.parentNode !== sayBox) sayBox.insertBefore(k, sayBox.querySelector('.dlg-log'));
}
function render(app, D) {
  if (!D.el || !D.src) return;
  head(app, D); renderLog(D);
  const box = D.el.querySelector('.ch'), o = box.querySelector('.chl'), l = document.createElement('div'); let top = o && D.lm === D.mode ? o.scrollTop : 0;
  box.textContent = ''; l.className = 'chl'; box.appendChild(l); D.lm = D.mode;
  const all = D.src.list(D.mode), off = (c) => !!c.off, said = (c) => D.asked.has(c.k) && talkTurn.chat(c.k);
  const sort = (L) => L.filter((c) => !off(c) && !said(c)).concat(L.filter((c) => !off(c) && said(c)), L.filter(off));
  const btn = (c, at) => {
    const b = document.createElement('button'); b.append(c.label); b.disabled = off(c);
    b.className = c.k === 'bye' ? 'bye' : c.k === '_more' ? 'more' : said(c) ? 'asked' : HOT.test(c.k) || c.hot ? 'hot' : '';
    b.onclick = (e) => { e.stopPropagation(); if (c.k === '_more') { D.more = true; render(app, D); } else pick(app, D, c.k, c.label); }; at.appendChild(b);
  };
  const G = D.mode === 'root' ? famGroup(all, { fem: D.src.fem }) : null, bye = all.filter((c) => c.k === 'bye');
  if (G && !G.flat) {
    const nk = G.now.map((c) => c.k); if (nk.some((k) => !(D.nk || []).includes(k))) top = 0; D.nk = nk;
    sort(G.now).forEach((c) => btn(c, l));
    for (const g of G.fams) {
      if (g.items.length < 2) { btn(g.items[0], l); continue; }
      const on = D.fam === g.f, w = document.createElement('div'), h = document.createElement('button'), fi = document.createElement('div'), left = g.items.filter((c) => !off(c) && !said(c)).length;
      w.className = on ? 'fam open' : 'fam'; h.className = 'fh' + (g.f === 'hot' ? ' hot' : left ? '' : ' asked'); h.append(g.label); h.insertAdjacentHTML('beforeend', '<i>' + (left || g.items.length) + '</i>'); h.setAttribute('aria-expanded', on);
      h.onclick = (e) => { e.stopPropagation(); D.fam = on ? null : g.f; render(app, D); if (!on) show1(D); };
      fi.className = 'fi'; fi.hidden = !on; sort(g.items).forEach((c) => btn(c, fi)); w.append(h, fi); l.appendChild(w);
    }
  } else {
    const rest = all.filter((c) => c.k !== 'bye'), open = rest.filter((c) => !off(c));
    let v = open.concat(rest.filter(off));
    if (!D.more && all.length > 8) v = open.filter((c) => !said(c)).concat(open.filter(said)).slice(0, 6).concat({ k: '_more', label: 'Autres…' });
    v.forEach((c) => btn(c, l));
  }
  bye.forEach((c) => btn(c, box));
  vis(D).forEach((b, i) => { if (i < 9) b.insertAdjacentHTML('afterbegin', '<b>' + (i + 1) + '</b>'); });
  l.scrollTop = top; l.onscroll = () => l.classList.toggle('fade', l.scrollTop + l.clientHeight < l.scrollHeight - 2); l.onscroll(); aim(app, D);
}
function show1(D) {
  const l = D.el.querySelector('.chl'), w = l && l.querySelector('.fam.open'); if (!w) return;
  const y = w.offsetTop + w.offsetHeight > l.scrollTop + l.clientHeight ? Math.min(w.offsetTop, w.offsetTop + w.offsetHeight - l.clientHeight) : w.offsetTop < l.scrollTop ? w.offsetTop : -1;
  if (y >= 0) l.scrollTo({ top: y, behavior: scrollBeh() });
}
function pick(app, D, k, label) {
  if (!D.src) return null;
  D.asked.add(k);
  const prev = D.full;
  const r = D.src.pick(k) || {};
  if (D.idx >= 0) { const s = app.state; noteDialog(s, D.idx, k, r); noteTalk(s, D.idx, k); D.src.title = titleFor(s, D.idx); }
  if (r.mode) { D.more = D.more && r.mode === D.mode; D.mode = r.mode; }
  if (r.text !== undefined && r.text !== '') {
    if (prev) D.log = pushExchange(D.log, 'npc', prev);
    if (label && k !== 'bye') D.log = pushExchange(D.log, 'you', label);
    D.picked = true; D.pin = true;
    say(D, r.text);
  }
  if (r.close) { toast(app, r.text); closeDialog(app); return r; }
  render(app, D);
  return r;
}
function show(app, D, src, text) {
  D.src = src; D.mode = 'root'; D.more = false; D.fam = null; D.nk = null; D.asked.clear(); D.log = []; D.pin = true; D.picked = false; D.drag = false; say(D, text);
  if (D.el) { D.el.hidden = false; render(app, D); requestAnimationFrame(() => D.el.classList.add('on')); document.body.classList.add('talking'); }
  return D.full;
}
export function openDialog(app, idx, greet, lead = '') {
  const D = ui(app), s = app.state, n = getNpc(s, idx, N), busy = openDialog.hailing ? null : talkStart(s, idx);
  if (busy) { toast(app, busy.text); return busy.text; }
  D.idx = idx; app.talkIdx = idx;
  const qs = npcChoose.questState(s, idx), ico = [factionIcon(n, roleOf(s, idx, n))[0]]; if (qs) ico.push(['', 'ui_quest_available', 'ui_quest_active', 'ui_quest_ready'][qs]);
  const met = meet(s, idx), cold = talkOpen(s, idx);
  const list = (m) => { const l = npcChoices(s, idx, m); return cold && m === 'root' ? l.filter((c) => !talkTurn.chat(c.k)) : l; };
  const doPick = (k) => (D.mode === 'root' && !D.src.far ? talkTurn(s, idx, k, () => npcChoose(s, idx, k)) : npcChoose(s, idx, k));
  return show(app, D, { title: titleFor(s, idx), sub: roleFr(s, idx, n), at: null, ico, face: idx, list, pick: doPick, fem: !!personOf(s, idx).sex },
    cold ? cold.text : (met === 'intro' ? "Moi, c'est " + nameOf(n, s.ext[idx]) + '. ' : '') + (lead ? lead + ' ' : '') + (npcChoose.greet(s, idx) || greet || LINES[0]));
}
openDialog.hail = (app, idx, far = 14) => { openDialog.hailing = true; const t = openDialog(app, idx); openDialog.hailing = false; if (app.dlg.src) app.dlg.src.far = far; return t; };
openDialog.sheet = (app, o) => {
  const D = ui(app); D.idx = -1; app.talkIdx = -1;
  return show(app, D, { title: o.title, sub: o.sub, at: { x: o.x, y: o.y },
    list: () => (o.bye === '' ? o.menu : o.menu.concat({ k: 'bye', label: o.bye || 'Rien.' })), pick: (k) => (k === 'bye' ? { close: true } : { text: o.onPick(k), close: true }) }, o.text);
};
openDialog.pick = (app, k) => app.dlg && app.dlg.src ? pick(app, app.dlg, k) : null;
export function closeDialog(app) {
  const D = app.dlg; if (!D || !D.src) return '';
  if (D.idx >= 0 && app.state) talkStop(app.state, D.idx);
  D.idx = -1; D.src = null; app.talkIdx = -1;
  kenCard(app, -1); if (D.el) { D.el.classList.remove('on'); document.body.classList.remove('talking'); setTimeout(() => { if (!D.src) D.el.hidden = true; }, 220); }
  return '';
}
export function stepDialog(app, dt) {
  const D = app.dlg, s = app.state; if (!D || !D.src || !s) return false;
  const p = getNpc(s, s.playerIdx, P), at = D.idx >= 0 ? getNpc(s, D.idx, N) : null;
  const far = at ? !(at.bitFlags & 1) || Math.max(Math.abs(at.gridX - p.gridX), Math.abs(at.gridY - p.gridY)) > (D.src.far || 2)
    : D.src.at && Math.max(Math.abs(D.src.at.x - p.gridX), Math.abs(D.src.at.y - p.gridY)) > 2;
  if (s.combat || far) { closeDialog(app); return false; }
  const tc = D.idx >= 0 && !D.src.far ? talkClock(s, D.idx) : null;
  if (tc && tc.close) { say(D, tc.text); toast(app, tc.text); closeDialog(app); return false; }
  if (tc) say(D, tc.text, true);
  if (D.pace && D.wi < D.pace.length) { D.tw -= dt; while (D.tw <= 0 && D.wi < D.pace.length) { const w = D.pace[D.wi]; D.shown = Math.max(D.shown, w[1]); D.tw += w[2]; reveal(D); } reveal(D); }
  return D.idx >= 0;
}
openDialog.nameOf = nameOf; openDialog.roleFr = (s, i) => roleFr(s, i, getNpc(s, i, N));
