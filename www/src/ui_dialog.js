// www/src/ui_dialog.js — Dialogue PNJ et menus d'action : sa réplique en sous-titre en bas à gauche (la scène reste devant), sous le fil des
// derniers échanges, posée d'avance et dévoilée mot à mot (cadence de talk_show.js) ; une longue réplique suit la voix, sauf si le lecteur a
// défilé (talk_read.js, « Lire la suite »). Les réponses en colonne à droite, rangées en familles dépliables (1-9 / Échap ; en portrait, sous
// la réplique) ; le reste de l'interface s'efface (body.talking). Sujets et effets : interact_npc.js (pur). Style : talk_css.js.
// openDialog.sheet sert aux menus feu / eau / bête (choix -> callback, puis fermeture).
import { getNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { npcChoices, npcChoose, nameOf, LINES } from './interact_npc.js';
import { factionIcon, repIcon, uiUrl } from './ui_status.js';
import { kenCard } from './ui_ken.js'; import { meet, noteTalk } from './kin_know.js'; import { noteDialog } from './nemesis.js'; import { plateOf } from './ui_plate.js'; import { portraitOf } from './gfx_portrait.js';
import { personOf } from './npc_names.js';
import { TX, TX_JOBS } from './textile_jobs.js'; import { talkOpen, talkTurn } from './npc_patience.js'; import { talkStart, talkClock, talkStop } from './talk_clock.js'; import { famGroup, paceOf } from './talk_show.js';
import { renderTrade } from './ui_trade.js'; import { DLG_CSS } from './talk_css.js'; import { isAtBottom, scrollState, shouldAutoScroll, isScrollDrag, pushExchange } from './talk_read.js';
const N = {}, P = {};
const ROLE_FR = { guard: 'Garde', scout: 'Éclaireur', scholar: 'Érudit', priest: 'Prêtre', smith: 'Forgeron', farmer: 'Paysan', hunter: 'Chasseur',
  merchant: 'Marchand', beggar: 'Mendiant', child: 'Enfant', wanderer: 'Vagabond', bandit: 'Brigand', raider_bow: 'Pillard', cultist: 'Cultiste', warlord: 'Chef de guerre', carter: 'Roulier' };
const ROLE_F = { scout: 'Éclaireuse', scholar: 'Érudite', priest: 'Prêtresse', smith: 'Forgeronne', farmer: 'Paysanne', hunter: 'Chasseresse', merchant: 'Marchande',
  beggar: 'Mendiante', wanderer: 'Vagabonde', bandit: 'Brigande', raider_bow: 'Pillarde', warlord: 'Cheffe de guerre', carter: 'Roulière' };
const roleOf = (s, i, n) => npcRole(n, s.ext[i]);
const roleFr = (s, i, n) => { const r = roleOf(s, i, n), t = s.ext[i] && s.ext[i].tx; if (t && TX_JOBS[t]) { const f = TX_JOBS[t][0], m = (personOf(s, i).sex && TX.fem[f]) || f; return m[0].toUpperCase() + m.slice(1); } return (s.ext[i] || {}).mp ? 'Cartographe' : (personOf(s, i).sex && ROLE_F[r]) || ROLE_FR[r] || ''; };
const HOT = /^(rob|s_fight|strike|h_fight|defy|rs_scare|threat|menace)$/; // choix qui menacent ou tirent l'arme (interact_npc, interact_social, hail_lines, pick_halt, reserve_talk, witness_talk, justice)
const titleFor = (s, i) => { const pl = plateOf(s, i); return pl && pl.known ? pl.name + (pl.title ? ' ' + pl.title : '') : pl && pl.fem ? 'Inconnue' : 'Inconnu'; }; // le nom se gagne en parlant
const scrollBeh = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth');
function ui(app) {
  if (app.dlg) return app.dlg;
  const D = app.dlg = { el: null, idx: -1, src: null, mode: 'root', full: '', shown: 0, asked: new Set(), x0: 0, log: [], pin: true, hand: false, drag: false, slid: false, to: 0, py: 0 }; // x0 : où poser le sujet du plan (NDC, gfx_shots) ; pin : la page suit la voix ; hand : le dernier défilement vient du lecteur ; drag : doigt dessus
  if (typeof document === 'undefined') return D;
  const st = document.createElement('style'); st.textContent = DLG_CSS; document.head.appendChild(st);
  D.el = document.createElement('div'); D.el.className = 'dlg'; D.el.hidden = true;
  D.el.innerHTML = '<div class="dlg-say"><h4></h4><div class="dlg-log" hidden></div><p></p><div class="dlg-more" role="button" tabindex="0" hidden>↓ Lire la suite</div></div><div class="ch"></div>';
  document.body.appendChild(D.el);
  const q = D.el.querySelector('.dlg-say>p'), more = D.el.querySelector('.dlg-more');
  const jumpDown = (e) => { e.stopPropagation(); D.pin = true; follow(D, q, lowOf(D) - q.clientHeight + 4); edge(D, q); };
  q.addEventListener('wheel', () => { D.hand = true; }, { passive: true });
  q.addEventListener('touchmove', () => { D.hand = D.drag = true; }, { passive: true }); // le défilement au doigt coupe les pointermove : seuls les touchmove le suivent
  for (const t of ['touchend', 'touchcancel']) q.addEventListener(t, () => { D.drag = false; }, { passive: true });
  q.addEventListener('scroll', () => { if (D.hand) D.pin = isAtBottom(q.scrollTop, q.clientHeight, lowOf(D)); edge(D, q); }, { passive: true }); // il revient en bas : la page suit de nouveau
  more.addEventListener('click', jumpDown);
  more.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jumpDown(e); } });
  D.el.addEventListener('pointerdown', (e) => { D.py = e.clientY || 0; D.slid = false; });
  D.el.addEventListener('pointermove', (e) => { if (!D.slid && isScrollDrag(D.py, e.clientY || 0)) D.slid = true; });
  D.el.addEventListener('pointerup', (e) => {
    e.stopPropagation(); if (!D.slid && D.shown < D.full.length && !e.target.closest('.ch') && !e.target.closest('.dlg-more')) D.shown = D.full.length; // toucher la scène ou le texte : tout de suite ; ouvrir un tiroir ne le coupe pas
  });
  window.addEventListener('resize', () => { if (D.src) { aim(app, D); edge(D, q); } });
  window.addEventListener('keydown', (e) => {
    if (!D.src) return;
    if (app.trade && app.trade.on) { if (e.code === 'Escape') renderTrade.back(app); return; } // la fenêtre de commerce tient l'écran (ui_trade.js)
    if (e.code === 'Escape') { if (D.fam && D.mode === 'root') { D.fam = null; render(app, D); } else closeDialog(app); } // Échap replie d'abord le tiroir ouvert
    const k = +e.key; if (k >= 1 && k <= 9) { const b = vis(D)[k - 1]; if (b && !b.disabled) b.click(); }
  });
  return D;
}
// Tiers gauche de la bande libre à gauche de la colonne des réponses (et d'une fiche du regard restée en haut-gauche), en NDC : gfx_shots y place le sujet.
function aim(app, D) {
  const W = innerWidth || 1, c = D.el.querySelector('.ch'), k = app.ken && app.ken.classList.contains('on') && !D.el.contains(app.ken) ? app.ken : null;
  const l = k ? k.offsetLeft + k.offsetWidth : 0, r = c && c.offsetWidth && c.offsetLeft > W / 2 ? c.offsetLeft : W;
  D.x0 = Math.max(-0.55, Math.min(0.4, (l + (r - l) * (r < W ? 0.34 : 0.5)) * 2 / W - 1)); // au tiers de la bande : sa réplique tient à côté de son visage (dlg_spot.js)
}
function toast(app, text) { if (!text || !app.hud || !app.hud.toast) return; const t = app.hud.toast; t.textContent = text; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3200); }
const vis = (D) => [...D.el.querySelectorAll('button')].filter((b) => !b.closest('[hidden]')); // boutons à l'écran (tiroirs repliés exclus), numérotés 1-9
function renderLog(D) {
  const box = D.el && D.el.querySelector('.dlg-log'); if (!box) return;
  box.textContent = ''; box.hidden = !D.log.length;
  if (!D.log.length) return;
  const whoNpc = (D.src && D.src.title) || 'Interlocuteur';
  for (const item of D.log) {
    const row = document.createElement('div'); row.className = 'dlg-turn ' + item.who;
    const b = document.createElement('b'); b.textContent = item.who === 'you' ? 'Toi' : whoNpc;
    row.append(b, item.text); box.appendChild(row);
  }
  box.scrollTop = box.scrollHeight;
}
const lowOf = (D) => { const w = D.wi > 0 && D.ws && D.ws[D.wi - 1]; return w ? w.offsetTop + w.offsetHeight : 0; }; // bas du dernier mot dévoilé
const follow = (D, q, top) => { D.hand = false; D.to = top; q.scrollTo({ top, behavior: scrollBeh() }); }; // la page suit la voix : ce n'est pas un geste du lecteur
function edge(D, q) { // fondus : du texte au-dessus, du texte dévoilé dessous ; « Lire la suite » n'apparaît pas pendant que la page glisse
  const z = scrollState(D.hand ? q.scrollTop : Math.max(q.scrollTop, D.to), q.clientHeight, lowOf(D)), more = D.el.querySelector('.dlg-more');
  q.classList.toggle('up', z.hasUp); q.classList.toggle('dn', z.hasDown); if (more) more.hidden = !z.hasDown;
}
// La réplique entière est posée d'avance, mots invisibles : la mise en page ne bouge plus pendant la frappe (plus de mot qui saute à la ligne).
function say(D, text, add) {
  const from = add ? D.full.length + (D.full ? 1 : 0) : 0; D.full = add && D.full ? D.full + ' ' + text : text || '';
  D.side = null; const z = D.el && D.el.querySelector('.dlg-side'); if (z) z.remove();
  if (!add) { D.shown = 0; D.pace = []; D.wi = 0; D.tw = 0; D.ws = []; D.ln = -1; D.pin = true; D.hand = false; D.to = 0; }
  const P0 = paceOf(D.full, from); D.pace.push(...P0); const q = D.el && D.el.querySelector('.dlg-say>p'); if (!q) return;
  if (!add) { q.textContent = ''; q.scrollTop = 0; q.className = ''; } else if (from) q.append(' ');
  for (const [a, b] of P0) { const w = document.createElement('span'); w.textContent = D.full.slice(a, b); q.appendChild(w); D.ws.push(w); }
  edge(D, q);
}
// Un compagnon s'en mêle (mate_voice.js) : son mot, sous la réplique, après elle.
function aside(D, a) { D.side = { of: D.full, name: a.name, text: a.text }; const q = D.el && D.el.querySelector('.dlg-say>p'); if (!q) return; const w = document.createElement('div'), b = document.createElement('b'); w.className = 'dlg-side'; w.style.animationDelay = ((D.pace || []).reduce((n, x) => n + x[2], 0) + 0.4).toFixed(1) + 's'; b.textContent = a.name; w.append(b, a.text); q.after(w); }
// Dévoile les mots jusqu'à D.shown ; la ligne qui naît sous le bord glisse en vue (défilement doux, pas de saut).
function reveal(D) {
  const q = D.el && D.el.querySelector('.dlg-say>p'), all = D.shown >= D.full.length && D.pace.length - D.wi > 1; // tout d'un coup (toucher) : on reste où on lit
  while (D.wi < D.pace.length && D.pace[D.wi][1] <= D.shown) {
    const w = D.ws[D.wi++]; if (!w || !q || !w.isConnected) continue; w.className = 'on';
    if (all || w.offsetTop === D.ln) continue;
    D.ln = w.offsetTop; const y = w.offsetTop + w.offsetHeight - q.clientHeight;
    if (y > (D.hand ? q.scrollTop : Math.max(q.scrollTop, D.to)) + 1 && shouldAutoScroll(D.pin, D.drag)) follow(D, q, y + 4);
  }
  if (q && q.isConnected) { if (all) D.pin = isAtBottom(q.scrollTop, q.clientHeight, lowOf(D)); edge(D, q); } // tout montré d'un coup : on lit d'en haut, la suite ne tire plus la page
}
function head(app, D) {
  if (!D.el || !D.src) return;
  const s = app.state, cu = s && s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P).copper : 0;
  const face = D.src.face !== undefined ? portraitOf(app, D.src.face, true) : null; // la tête du PNJ, rendue depuis son vrai modèle (gfx_portrait.js)
  const icoHtml = (D.src.ico || []).map((k) => '<img src="' + uiUrl(k) + '" alt="">').join('');
  D.el.querySelector('h4').innerHTML = (face ? '<i class="dlg-face" style="background-image:url(' + face + ')"></i>' : '') + icoHtml + D.src.title + '<small>' + (D.src.sub || '') + '</small><em>' + cu + ' c</em>';
  const k = kenCard(app, D.idx), sayBox = D.el.querySelector('.dlg-say'); // ce que ton perso sait de lui et ce qu'il voit (ui_ken.js) : sous son nom, le haut de l'écran reste aux visages
  if (k && k.parentNode !== sayBox) sayBox.insertBefore(k, sayBox.querySelector('.dlg-log'));
}
function render(app, D) {
  if (!D.el || !D.src || renderTrade(app, D)) return; // on fait affaire : la balance remplace la liste (ui_trade.js)
  head(app, D); renderLog(D);
  const box = D.el.querySelector('.ch'), o = box.querySelector('.chl'), l = document.createElement('div'); let top = o && D.lm === D.mode ? o.scrollTop : 0; // même liste : on garde sa place
  box.textContent = ''; l.className = 'chl'; box.appendChild(l); D.lm = D.mode; // la liste défile, l'adieu reste en bas
  const all = D.src.list(D.mode), off = (c) => !!c.off, said = (c) => D.asked.has(c.k) && talkTurn.chat(c.k); // redemander reste possible : ça lasse (npc_patience.js)
  const sort = (L) => L.filter((c) => !off(c) && !said(c)).concat(L.filter((c) => !off(c) && said(c)), L.filter(off)); // à demander, déjà demandé, hors de portée (cuivre, état)
  const btn = (c, at) => {
    const b = document.createElement('button'); b.append(c.label); b.disabled = off(c);
    b.className = c.k === 'bye' ? 'bye' : c.k === '_more' ? 'more' : said(c) ? 'asked' : HOT.test(c.k) || c.hot ? 'hot' : '';
    b.onclick = (e) => { e.stopPropagation(); if (c.k === '_more') { D.more = true; render(app, D); } else pick(app, D, c.k, c.label); }; at.appendChild(b);
  };
  const G = D.mode === 'root' ? famGroup(all, { fem: D.src.fem }) : null, bye = all.filter((c) => c.k === 'bye');
  if (G && !G.flat) { // en tête ce qui presse, puis un tiroir par famille (une famille d'un seul choix le montre tel quel), l'adieu
    const nk = G.now.map((c) => c.k); if (nk.some((k) => !(D.nk || []).includes(k))) top = 0; D.nk = nk; // une suite nouvelle (refus, sa question) : on remonte la voir
    sort(G.now).forEach((c) => btn(c, l));
    for (const g of G.fams) {
      if (g.items.length < 2) { btn(g.items[0], l); continue; }
      const on = D.fam === g.f, w = document.createElement('div'), h = document.createElement('button'), fi = document.createElement('div'), left = g.items.filter((c) => !off(c) && !said(c)).length;
      w.className = on ? 'fam open' : 'fam'; h.className = 'fh' + (g.f === 'hot' ? ' hot' : left ? '' : ' asked'); h.append(g.label); h.insertAdjacentHTML('beforeend', '<i>' + (left || g.items.length) + '</i>'); h.setAttribute('aria-expanded', on);
      h.onclick = (e) => { e.stopPropagation(); D.fam = on ? null : g.f; render(app, D); if (!on) show1(D); }; // un seul tiroir ouvert à la fois
      fi.className = 'fi'; fi.hidden = !on; sort(g.items).forEach((c) => btn(c, fi)); w.append(h, fi); l.appendChild(w);
    }
  } else {
    const rest = all.filter((c) => c.k !== 'bye'), open = rest.filter((c) => !off(c));
    let v = open.concat(rest.filter(off)); // hors de portée : en fin de colonne, avant l'adieu
    if (!D.more && all.length > 8) v = open.filter((c) => !said(c)).concat(open.filter(said)).slice(0, 6).concat({ k: '_more', label: 'Autres…' }); // plus de 8 sans familles : 6 encore à demander, « Autres… »
    v.forEach((c) => btn(c, l));
  }
  bye.forEach((c) => btn(c, box));
  vis(D).forEach((b, i) => { if (i < 9) b.insertAdjacentHTML('afterbegin', '<b>' + (i + 1) + '</b>'); });
  l.scrollTop = top; l.onscroll = () => l.classList.toggle('fade', l.scrollTop + l.clientHeight < l.scrollHeight - 2); l.onscroll(); aim(app, D); // fondu en bas : il en reste dessous ; sujet du plan recentré
}
// Le tiroir qu'on vient d'ouvrir glisse en vue dans la colonne.
function show1(D) {
  const l = D.el.querySelector('.chl'), w = l && l.querySelector('.fam.open'); if (!w) return;
  const y = w.offsetTop + w.offsetHeight > l.scrollTop + l.clientHeight ? Math.min(w.offsetTop, w.offsetTop + w.offsetHeight - l.clientHeight) : w.offsetTop < l.scrollTop ? w.offsetTop : -1;
  if (y >= 0) l.scrollTo({ top: y, behavior: scrollBeh() });
}
function pick(app, D, k, label) {
  const src = D.src, idx = D.idx; if (!src) return null; // dialogue déjà fermé (bouton fantôme)
  D.asked.add(k);
  const prev = D.full;
  const r = src.pick(k) || {};
  if (idx >= 0) { const s = app.state; noteDialog(s, idx, k, r); noteTalk(s, idx, k); src.title = titleFor(s, idx); } // « Qui es-tu ? » : on sait son nom ; présent, vol : il s'en souviendra
  if (D.src !== src) { if (r.close) toast(app, r.text); return r; } // le choix a ouvert un autre dialogue (l'étal : son marchand) ou fermé celui-ci : rien d'autre à fermer ici
  if (r.mode) { D.more = D.more && r.mode === D.mode; D.mode = r.mode; }
  if (r.text !== undefined && r.text !== '') {
    if (prev) D.log = pushExchange(D.log, 'npc', prev);
    if (label && k !== 'bye') D.log = pushExchange(D.log, 'you', label);
    say(D, r.text); if (r.aside && !r.close) aside(D, r.aside);
  }
  if (r.close) { toast(app, r.text); closeDialog(app); return r; }
  render(app, D);
  return r;
}
function show(app, D, src, text) {
  D.src = src; D.mode = 'root'; D.direct = false; D.more = false; D.fam = null; D.nk = null; D.asked.clear(); D.log = []; D.drag = false; say(D, text);
  if (D.el) { D.el.hidden = false; render(app, D); requestAnimationFrame(() => D.el.classList.add('on')); document.body.classList.add('talking'); } // le reste de l'interface s'efface (ui_book.css)
  return D.full;
}
// Ouvre le dialogue avec le PNJ idx ; retourne la réplique d'accueil (affichée aussi sans DOM).
export function openDialog(app, idx, greet, lead = '') { // lead : sa première réaction (sursaut, méfiance, joie : disposition.js)
  const D = ui(app), s = app.state, n = getNpc(s, idx, N), busy = openDialog.hailing ? null : talkStart(s, idx); // il vient de te planter là : il passe son chemin (talk_clock.js)
  if (busy) { toast(app, busy.text); return busy.text; }
  D.idx = idx; app.talkIdx = idx;
  const qs = npcChoose.questState(s, idx), ico = [factionIcon(n, roleOf(s, idx, n))[0]]; if (qs) ico.push(['', 'ui_quest_available', 'ui_quest_active', 'ui_quest_ready'][qs]);
  const met = meet(s, idx), cold = talkOpen(s, idx); if (cold) s._th = null; // (fâché, il n'attend plus de réponse : talk_thread.js) il se présente s'il t'apprécie ou s'il est bavard (kin_know.js) ; cold : il t'a déjà coupé court (npc_patience.js)
  const list = (m) => { const l = npcChoices(s, idx, m).filter((c) => !s.net || m !== 'root' || /^(trade|market|bye)$/.test(c.k) || talkTurn.chat(c.k)); return cold && m === 'root' ? l.filter((c) => !talkTurn.chat(c.k)) : l; }; // fâché : affaires seulement, plus de causette
  const doPick = (k) => (s.net && s.net.tell({ k: 'chat', idx, c: k }), D.mode === 'root' && !D.src.far ? talkTurn(s, idx, k, () => npcChoose(s, idx, k)) : npcChoose(s, idx, k)); // sa patience selon ses priorités (mind.js)
  return show(app, D, { title: titleFor(s, idx), sub: roleFr(s, idx, n), at: null, ico, face: idx, list, pick: doPick, fem: !!personOf(s, idx).sex },
    cold ? cold.text : (met === 'intro' ? "Moi, c'est " + nameOf(n, s.ext[idx]) + '. ' : '') + (lead ? lead + ' ' : '') + (npcChoose.greet(s, idx) || greet || LINES[0])); // sa première réaction, puis l'accueil : renommée locale, foyer, justice, sinon ce qu'il voit sur le héros ou ce qu'il fait (npc_talk.js)
}
// Interpellation : le garde idx hèle le héros de loin (far cases) ; le dialogue ne propose que les choix de justice.arrestMenu. Ni refus ni horloge.
openDialog.hail = (app, idx, far = 14) => { openDialog.hailing = true; const t = openDialog(app, idx); openDialog.hailing = false; if (app.dlg.src) app.dlg.src.far = far; return t; };
// Menu d'action générique : { title, sub, text, x, y, menu:[{k,label}], onPick(k) -> texte, bye? }. Un choix exécute puis ferme ; bye = libellé du refus ('' : aucun).
openDialog.sheet = (app, o) => {
  const D = ui(app), s = app.state, p = s && s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null; D.idx = -1; app.talkIdx = -1;
  const far = p ? Math.max(2, Math.max(Math.abs(o.x - p.gridX), Math.abs(o.y - p.gridY)) + 1) || 2 : 2; // bête à trois cases, lot de terre vu de son coin : ouvert de loin, le menu ne se referme pas tout seul
  return show(app, D, { title: o.title, sub: o.sub, at: { x: o.x, y: o.y, far },
    list: () => (o.bye === '' ? o.menu : o.menu.concat({ k: 'bye', label: o.bye || 'Rien.' })), pick: (k) => (k === 'bye' ? { close: true } : { text: o.onPick(k), close: true }) }, o.text);
};
openDialog.pick = (app, k, label) => app.dlg && app.dlg.src ? pick(app, app.dlg, k, label) : null;
openDialog.tell = (app, text, mode = '') => { const D = app.dlg; if (!D || !D.src) return; if (D.full) D.log = pushExchange(D.log, 'npc', D.full); say(D, text); if (mode) D.mode = mode; render(app, D); }; // il répond à un geste de la balance
export function closeDialog(app) {
  const D = app.dlg; if (!D || !D.src) return '';
  if (D.idx >= 0 && app.state) talkStop(app.state, D.idx); // il reprend sa journée
  D.idx = -1; D.src = null; app.talkIdx = -1; if (D.el) renderTrade(app, D);
  kenCard(app, -1); if (D.el) { D.el.classList.remove('on'); document.body.classList.remove('talking'); setTimeout(() => { if (!D.src) D.el.hidden = true; }, 220); }
  return '';
}
// Par frame : dévoile mot à mot ; ferme si le joueur s'éloigne (> 2 cases), meurt ou entre en combat.
export function stepDialog(app, dt) {
  const D = app.dlg, s = app.state; if (!D || !D.src || !s) return false;
  const p = getNpc(s, s.playerIdx, P), at = D.idx >= 0 ? getNpc(s, D.idx, N) : null;
  const far = at ? !(at.bitFlags & 1) || Math.max(Math.abs(at.gridX - p.gridX), Math.abs(at.gridY - p.gridY)) > (D.src.far || 2)
    : D.src.at && Math.max(Math.abs(D.src.at.x - p.gridX), Math.abs(D.src.at.y - p.gridY)) > (D.src.at.far || 2);
  if (s.combat || far) { closeDialog(app); return false; }
  const tc = D.idx >= 0 && !D.src.far ? talkClock(s, D.idx) : null; // le temps file : il presse le héros (la phrase s'ajoute à la suite), puis s'en va (talk_clock.js)
  if (tc && tc.close) { say(D, tc.text); toast(app, tc.text); closeDialog(app); return false; }
  if (tc) say(D, tc.text, true);
  if (D.pace && D.wi < D.pace.length) { D.tw -= dt; while (D.tw <= 0 && D.wi < D.pace.length) { const w = D.pace[D.wi]; D.shown = Math.max(D.shown, w[1]); D.tw += w[2]; reveal(D); } reveal(D); }
  renderTrade.step(app, D); return D.idx >= 0;
}
openDialog.nameOf = nameOf; openDialog.roleFr = (s, i) => roleFr(s, i, getNpc(s, i, N));
