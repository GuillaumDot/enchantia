// www/src/ui_trade.js — Fenêtre de commerce : à gauche sa marchandise, à droite le sac du héros, au milieu celui qui sert et une balance.
// Toucher un objet le pose sur la balance ; elle penche, le bouton dit ce qui se paie vraiment (la différence), et tout change de main
// d'un coup. Ce qu'il cherche porte un losange d'or ; ce qu'il refuse est grisé, et il dit pourquoi quand on insiste. La fenêtre remplace
// la liste de boutons des modes trade, barter et pitch du dialogue (ui_dialog.js) ; le compte est fait par trade_deal.js (pur).
//   renderTrade(app, D)  vrai si la fenêtre tient l'écran ; .step (par image), .back (fermer)
import { getNpc } from './state.js';
import { itemInfo, itemRarity, compareItem, gearStats } from './inventory.js';
import { getPhysique } from './ecology.js';
import { iconSvg } from './ui_icons.js';
import { portraitOf } from './gfx_portrait.js';
import { hapticTap, resolveSoundAsset } from './native_bridge.js';
import { openDialog, closeDialog } from './ui_dialog.js';
import { shelves, tally, strike } from './trade_deal.js'; import { talkClock } from './talk_clock.js'; import { sackless } from './pocket.js'; import { openBag, fitsWith } from './bag_fit.js';
import { wantsOf } from './barter_need.js';
import { some } from './barter_lines.js';
import { TRADE_CSS } from './trade_css.js';

const N = {}, MODES = /^(trade|barter|pitch)$/, TILT = 9, SHOWN = 3; // degrés du fléau à fond ; objets montrés dans un plateau
const h = (tag, cls, at, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (at) at.appendChild(e); return e; };
const ico = (r, at) => { const e = h('span', 'inv-ico', at); e.innerHTML = iconSvg(r.icon, r.mat); return e; };
const sideOf = (V, d) => (d === 'take' ? V.his : V.mine), capOf = (r, d) => (d === 'take' ? r.n : r.cap), tap = () => { hapticTap('light'); resolveSoundAsset('ui_tap')(); };
const cap = (t) => t[0].toUpperCase() + t.slice(1), kg = (g) => (g / 1000).toFixed(1).replace('.', ',');
const BEAM = `<svg viewBox="0 0 236 98" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="trdg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3cf83"/><stop offset="1" stop-color="#8a5f28"/></linearGradient></defs>
<path d="M115 10h6l3 74h-12z" fill="url(#trdg)" stroke="#2a1b0a"/><path d="M92 90q26-12 52 0z" fill="url(#trdg)" stroke="#2a1b0a"/>
<g class="trd-beam"><path d="M50 10Q84 3 118 7Q152 3 186 10Q152 11 118 13Q84 11 50 10z" fill="url(#trdg)" stroke="#2a1b0a"/><circle cx="50" cy="10" r="3.4" fill="#f3cf83" stroke="#2a1b0a"/><circle cx="186" cy="10" r="3.4" fill="#f3cf83" stroke="#2a1b0a"/></g><circle cx="118" cy="9" r="5" fill="#f7dca0" stroke="#2a1b0a"/></svg>`;

const CHAINS = '<svg viewBox="0 0 100 54" preserveAspectRatio="none" aria-hidden="true"><path d="M50 0L1 54M50 0L99 54" fill="none" stroke="#c79a52" vector-effect="non-scaling-stroke"/></svg>';

function ui(app) {
  if (app.trade) return app.trade;
  const U = app.trade = { el: null, on: false, idx: -1, B: { take: {}, give: {} }, V: null, T: null, sel: null, sig: '', line: null, t: 0, cells: new Map(), ref: {} };
  h('style', '', document.head, TRADE_CSS); const el = U.el = h('div', 'trd', document.body), R = U.ref; el.hidden = true;
  for (const t of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'click', 'wheel']) el.addEventListener(t, (e) => e.stopPropagation(), { passive: true }); // rien ne passe au monde derrière
  const side = (cls) => { const b = h('section', 'trd-side ' + cls, el), hd = h('header', 'trd-hd', b); if (cls === 'his') R.face = h('i', 'trd-face', hd); const t = h('h3', '', hd), c = h('span', 'trd-cu', hd); const g = h('div', 'trd-grid', b); g.onscroll = () => fade(g); return { hd, t, c, g }; };
  R.his = side('his'); const m = h('main', 'trd-mid', el); R.mine = side('mine');
  const w = h('div', 'trd-who', m); R.name = h('h4', '', w); R.say = h('p', '', w); R.ally = h('div', 'trd-ally', w); R.it = h('div', 'trd-it', m);
  const b = R.bal = h('div', 'trd-bal', m); b.innerHTML = BEAM; R.pan = {}; for (const [d, c] of [['take', 'l'], ['give', 'r']]) { const p = h('div', 'trd-pan ' + c, b); p.innerHTML = CHAINS; R.pan[d] = { p, on: h('div', 'on', p) }; h('div', 'dish', p); R.pan[d].sum = h('p', '', p); }
  R.go = h('button', 'trd-go', m); R.go.onclick = () => conclude(app);
  const x = h('button', 'trd-x', R.mine.hd, '✕'); x.setAttribute('aria-label', 'Fermer'); x.onclick = () => { tap(); renderTrade.back(app); };
  return U;
}
const fade = (g) => g.classList.toggle('fade', g.scrollTop + g.clientHeight < g.scrollHeight - 4);
const purse = (at, v) => { at.innerHTML = iconSvg('coin'); at.append(String(v)); };
const sigOf = (s, i) => { let z = `${s.minute >> 4}/${s.day}`; for (const j of [s.playerIdx, i]) { const v = (s.ext[j] || N).inv || {}; let a = 0; for (const k in v) a = (a * 31 + (v[k] | 0) * 7 + k.length + k.charCodeAt(k.length - 1)) | 0; z += `/${getNpc(s, j, N).copper}/${a}`; } return z; };

// Les deux étals, refaits quand un sac ou une bourse a changé ; ce qui est posé sur la balance y reste tant que c'est possible.
function draw(app, U) {
  const s = app.state, i = U.idx, V = U.V = shelves(s, i), R = U.ref, me = s.playerIdx, g = { take: R.his.g, give: R.mine.g }; U.sig = sigOf(s, i); U.cells.clear(); U.extra = shelves.extra(s, i);
  for (const d of ['take', 'give']) {
    const top = g[d].scrollTop, L = sideOf(V, d), B = U.B[d]; g[d].textContent = ''; for (const k in B) { const r = L.find((x) => x.k === k), n = r ? Math.min(B[k], capOf(r, d)) : 0; if (n > 0) B[k] = n; else delete B[k]; }
    for (const r of L) {
      const inf = itemInfo(r.k), c = h('button', 'trd-c' + (r.want ? ' want' : '') + (r.no ? ' no' : ''), g[d]); c.style.setProperty('--rar', itemRarity(inf).color); c.dataset.k = r.k; c.setAttribute('aria-label', `${inf.label}, ${r.no ? 'il n\'en veut pas' : r.p + ' cuivres'}`);
      ico(inf, c); h('small', '', c, inf.label); h('em', r.no ? '' : r.tag > 0 ? 'up' : r.tag < 0 ? 'dn' : '', c, r.no ? 'non' : r.p + ' c'); if (r.n > 1) h('span', 'n', c, r.n > 99 ? '99+' : '×' + r.n); h('span', 'q', c);
      c.onclick = () => pose(app, d, r.k, 1); U.cells.set(d + r.k, c);
    }
    if (!L.length) h('p', 'trd-none', g[d], d === 'take' ? 'Rien à vendre pour le moment.' : 'Rien dans ton sac qui se vende ici.');
    g[d].scrollTop = top; fade(g[d]);
  }
  const face = portraitOf(app, i, true); R.face.hidden = !face; if (face) R.face.style.backgroundImage = `url(${face})`;
  R.his.t.textContent = V.stall ? 'Son étal' : V.shop ? 'Sa marchandise' : 'À céder'; purse(R.his.c, getNpc(s, i, N).copper | 0); purse(R.mine.c, getNpc(s, me, N).copper | 0);
  U.bare = sackless(s.ext[me]); U.grams = gearStats(s, me).grams; U.max = getPhysique(getNpc(s, me, {})).carryKg; { const v = openBag(s, me, true); U.room = `${v.used} / ${v.cells} cases`; } // sans sac : les poches et la ceinture (pocket.js)
  if (U.sel && !U.cells.has(U.sel.d + U.sel.k)) U.sel = null; tallyUp(app, U);
}
const weigh = (B) => { let v = 0; for (const k in B) v += (itemInfo(k).grams || 0) * B[k]; return v; };

// Ce que la balance dit : fléau, plateaux, bouton, charge du sac, fiche de l'objet touché.
function tallyUp(app, U) {
  const s = app.state, R = U.ref, T = U.T = tally(s, U.idx, U.B, U.V), top = Math.max(T.take, T.give, 1), a = Math.max(-1, Math.min(1, (T.give - T.take) / top * 1.4));
  R.bal.style.setProperty('--a', (a * TILT).toFixed(1)); R.pan.take.p.style.setProperty('--d', (-a * TILT * 1.1).toFixed(1)); R.pan.give.p.style.setProperty('--d', (a * TILT * 1.1).toFixed(1));
  for (const d of ['take', 'give']) {
    const P = R.pan[d], L = sideOf(U.V, d).filter((r) => U.B[d][r.k] > 0).sort((x, y) => y.p * U.B[d][y.k] - x.p * U.B[d][x.k]); P.on.textContent = '';
    for (const r of L.slice(0, SHOWN)) { const b = h('button', '', P.on); ico(itemInfo(r.k), b); if (U.B[d][r.k] > 1) h('i', '', b, String(U.B[d][r.k])); b.setAttribute('aria-label', 'Reprendre ' + itemInfo(r.k).label); b.onclick = () => pose(app, d, r.k, -1); }
    if (L.length > SHOWN) h('span', 'plus', P.on, '+' + (L.length - SHOWN)); P.sum.textContent = d === 'take' ? 'Tu prends ' : 'Tu donnes '; h('b', '', P.sum, T[d] ? T[d] + ' c' : '—');
  }
  for (const [k, c] of U.cells) { const d = k.startsWith('take') ? 'take' : 'give', q = U.B[d][k.slice(4)] | 0; c.classList.toggle('in', q > 0); c.classList.toggle('sel', !!U.sel && U.sel.d + U.sel.k === k); c.querySelector('.q').textContent = q || ''; }
  const [t, sub, cls] = label(s, U, T); R.go.textContent = ''; R.go.append(t); if (sub) h('small', '', R.go, sub); R.go.className = 'trd-go' + (cls ? ' ' + cls : ''); R.go.disabled = !T.ok;
  const w = U.grams + weigh(U.B.take) - weigh(U.B.give), swap = { ...U.B.take }; for (const k in U.B.give) swap[k] = (swap[k] | 0) - U.B.give[k]; const tight = !fitsWith(s, s.playerIdx, swap), over = tight || w > U.max * 1000; R.mine.t.textContent = U.bare ? 'Tes poches' : 'Ton sac'; h('small', over ? 'over' : '', R.mine.t, `${tight ? 'Trop plein' : U.room} · ${kg(w)} / ${U.max} kg`); card(app, U);
}
function label(s, U, T) { // [ce que fait le bouton, sa précision, son style]
  const him = getNpc(s, U.idx, N).copper | 0;
  if (!T.nt && !T.ng) return ['Rien sur la balance', '', ''];
  if (T.short) return [`Il te manque ${T.short} c`, 'donne un objet en échange', 'bad'];
  if (!T.ok) return ['Sa bourse est vide', 'prends-lui quelque chose en échange', 'bad'];
  if (T.lost) return [T.pay ? `Céder pour ${-T.pay} c` : 'Troquer à perte', `${T.pay ? 'sa bourse n\'a que ' + him + ' c' : 'sa bourse est vide'}, tu y perds ${T.lost} c`, 'loss'];
  if (T.fair) return [T.pay ? `Troquer, et ${T.pay} c` : 'Troquer', 'c\'est à peu près juste, ça lui va', ''];
  if (!T.pay) return ['Troquer', 'valeur égale', ''];
  return [T.pay > 0 ? `Payer ${T.pay} c` : `Recevoir ${-T.pay} c`, T.nt && T.ng ? 'la différence, en cuivre' : '', ''];
}

// La fiche de l'objet touché : prix et rareté, ce qu'il vaut face à ce que le héros porte, le nombre ; à côté, prêter, emprunter, donner.
function card(app, U) {
  const s = app.state, it = U.ref.it, S = U.sel, r = S && sideOf(U.V, S.d).find((x) => x.k === S.k), extra = U.extra.filter((x) => !r || x.key === r.k); it.textContent = '';
  if (!r) {
    const w = [...new Set(wantsOf(s, U.idx).filter((x) => !x.swap).map((x) => some(x.k)))].slice(0, 2), p = h('div', 'trd-hint', it, w.length ? '' : 'Touche un objet pour le poser sur la balance.');
    if (w.length) { h('i', '', p, '◆ '); p.append('Cherche ' + w.join(' et ')); }
  } else {
    const inf = itemInfo(r.k), rar = itemRarity(inf), hd = h('div', 'ti-h', it), n = U.B[S.d][r.k] | 0, max = capOf(r, S.d), c = compareItem(s, s.playerIdx, r.k), st = Object.entries(inf.stats || {}).slice(0, 3); it.style.setProperty('--rar', rar.tier ? rar.color : '#f1e3c6');
    ico(inf, hd); const t = h('div', '', hd); h('b', '', t, inf.label); h('small', '', t, r.no ? 'il n\'en veut pas' : `${r.p} c pièce${r.tag > 0 ? ' · rare ici' : r.tag < 0 ? ' · il y en a partout' : ''}${r.want ? ' · il en cherche' : ''}`);
    if (st.length) { const L = h('div', 'ti-s', it); for (const [k, v] of st) { const q = c && c.rows.find((x) => x.k === k), e = h('span', '', L, `${k} ${v}`); if (S.d === 'take' && q && q.d) h('b', q.up > 0 ? 'up' : 'dn', e, ` ${q.up > 0 ? '▲' : '▼'}`); } }
    if (!r.no) { const q = h('div', 'ti-q', it), b = (x, d, off, cls) => { const e = h('button', cls || '', q, x); e.disabled = off; e.onclick = () => pose(app, S.d, r.k, d); return e; }; b('−', -1, !n).setAttribute('aria-label', 'Un de moins'); const m = h('b', '', q, String(n)); h('small', '', m, ' / ' + max); b('+', 1, n >= max).setAttribute('aria-label', 'Un de plus'); if (max > 1) b(n >= max ? 'Aucun' : 'Tout', n >= max ? -n : max - n, false, 't'); }
  }
  if (extra.length) { const m = h('div', 'trd-more', it); for (const x of extra.slice(0, 2)) h('button', '', m, x.label).onclick = () => { tap(); U.sel = null; openDialog.pick(app, x.k, x.label); }; }
}

function pose(app, d, k, n) { // pose ou reprend n objets
  const U = app.trade, r = sideOf(U.V, d).find((x) => x.k === k), c = U.cells.get(d + k); if (!r) return; tap(); U.sel = { d, k };
  if (r.no) { openDialog.tell(app, strike.refuse(app.state, U.idx, r, U.V.shop)); return; }
  const q = Math.max(0, Math.min(capOf(r, d), (U.B[d][k] | 0) + n)); if (q === (U.B[d][k] | 0) && c) { c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); }
  if (q) U.B[d][k] = q; else delete U.B[d][k]; const o = d === 'take' ? 'give' : 'take'; if (n > 0) delete U.B[o][k]; tallyUp(app, U);
}
function conclude(app) {
  const U = app.trade, s = app.state, T = tally(s, U.idx, U.B); if (T.pay !== U.T.pay || T.ok !== U.T.ok) { draw(app, U); openDialog.tell(app, 'Attends, les prix viennent de bouger. Regarde.'); return; }
  if (s.net) s.net.tell({ k: 'deal', idx: U.idx, B: U.B }); const r = strike(s, U.idx, U.B); hapticTap(r.ok ? 'medium' : 'light'); if (r.ok) { talkClock.deal(s, U.idx); U.B = { take: {}, give: {} }; U.sel = null; U.el.classList.remove('done'); void U.el.offsetWidth; U.el.classList.add('done'); }
  U.sig = ''; openDialog.tell(app, r.text, r.hot ? 'root' : '');
}
function hide(U) { U.on = false; U.idx = -1; U.el.classList.remove('on'); document.body.classList.remove('trading'); setTimeout(() => { if (!U.on) U.el.hidden = true; }, 220); }

export function renderTrade(app, D) {
  const on = !!(D && D.src && D.idx >= 0 && MODES.test(D.mode)) && typeof document !== 'undefined', U = on ? ui(app) : app.trade; if (!on) { if (U && U.on) hide(U); return false; }
  const s = app.state; if (!U.on || U.idx !== D.idx) { U.on = true; U.idx = D.idx; U.B = { take: {}, give: {} }; U.sel = null; U.sig = ''; U.line = null; talkClock.deal(s, D.idx); U.el.hidden = false; document.body.classList.add('trading'); requestAnimationFrame(() => U.on && U.el.classList.add('on')); }
  D.x0 = 0; U.ref.name.textContent = D.src.title; h('small', '', U.ref.name, D.src.sub || ''); if (sigOf(s, U.idx) !== U.sig) draw(app, U); else tallyUp(app, U); renderTrade.step(app, D); return true;
}
renderTrade.step = (app, D) => { // par image : sa phrase, et les sacs s'ils ont bougé sans nous (un autre client, le bourg qui livre)
  const U = app.trade; if (!U || !U.on) return; if (D.full !== U.line) { U.line = D.full; const p = U.ref.say; p.textContent = cap(D.full || ' '); p.classList.remove('new'); void p.offsetWidth; p.classList.add('new'); const a = D.side && D.side.of === D.full ? D.side : null; U.ref.ally.textContent = a ? `${a.name} : ${a.text}` : ''; } // le mot d'un compagnon (mate_voice.js) : la fenêtre cache le dialogue où il s'écrit
  if (++U.t % 30 === 0 && sigOf(app.state, U.idx) !== U.sig) draw(app, U);
};
renderTrade.back = (app) => { const D = app.dlg, U = app.trade; if (!U || !U.on || !D) return false; if (D.direct) closeDialog(app); else openDialog.pick(app, D.mode === 'trade' ? 'back' : 'bt:end'); return true; }; // venu de l'étal : on s'en va ; venu de la causerie : on y revient
