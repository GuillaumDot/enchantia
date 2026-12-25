// www/src/ui_quests.js — Affichage des quêtes : journal du Livre (objectif, avancement, commanditaire, récompense, Suivre /
// Abandonner) et suivi à l'écran (quête suivie + distance, sous l'équipe). Toute la logique vit dans quests.js.
import { getNpc } from './state.js'; import { surfX } from './under.js';
import { uiUrl } from './ui_status.js';
import { questLog, questCard, trackQuest, abandonQuest, MAX_QUESTS } from './quests.js';
import { getWaypoint, setWaypoint, fmtDist } from './map_data.js';
import { questHome, masterHome } from './quest_home.js'; // où habite le commanditaire, le maître
import { jobCard } from './boss_day.js'; import { WHERE } from './boss_lines.js';

const N = {};
const CSS = `.qj{max-width:640px}.qj-head{display:flex;align-items:center;gap:8px;margin:0 0 6px}.qj-head img{width:26px;height:26px}.qj-head small{margin-left:auto;color:var(--enc-dim);font-weight:normal}
.qj-card{display:grid;grid-template-columns:30px 1fr auto;gap:2px 10px;align-items:start;padding:7px 8px;margin:6px 0;border:8px solid transparent;border-image:url(./ui/ui_frame_tooltip.webp) 16 / 8px stretch;background:rgba(10,8,6,.55) padding-box}
.qj-card>img{width:28px;height:28px;grid-row:1 / 4}.qj-card b{color:var(--enc-text)}.qj-card.ready b{color:var(--gold-hi)}.qj-card.tr{background:rgba(60,44,18,.5) padding-box}
.qj-card small{color:var(--enc-dim)}.qj-card .qj-goal{grid-column:2}.qj-card .qj-sub{grid-column:2 / 4;font-size:12px;color:var(--enc-dim)}.qj-card .qj-rw{color:var(--gold)}
.qj-bar{grid-column:2;height:5px;margin:3px 0;background:#1a1410;border:1px solid #3a2f24}.qj-bar i{display:block;height:100%;background:linear-gradient(90deg,var(--gold),var(--gold-hi))}
.qj-btns{grid-column:3;grid-row:1 / 3;display:flex;flex-direction:column;gap:5px}.qj-btns button{min-width:92px;min-height:30px;padding:4px 8px;font:12px Georgia,serif;color:var(--enc-text);background:rgba(8,6,5,.9);border:1px solid #3a2f24}
.qj-btns button.on{border-color:var(--gold);color:var(--gold-hi)}.qj-btns button.warn{border-color:var(--blood-hi);color:#ffb4a4}
.qj-card .qj-home{grid-column:2 / 4;font-size:12px;color:var(--enc-text)}.qj-home button{margin-left:6px;min-height:26px;padding:2px 8px;font:12px Georgia,serif;color:var(--enc-text);background:rgba(8,6,5,.9);border:1px solid #3a2f24}.qj-home button.on{border-color:var(--gold);color:var(--gold-hi)}
.qj-old{display:flex;gap:8px;align-items:center;padding:3px 8px;opacity:.62;font-size:13px}.qj-old img{width:20px;height:20px}.qj-old.fail{text-decoration:line-through}
.q-track{position:fixed;z-index:4;left:var(--pad-l,10px);top:calc(var(--pad-t,8px) + 150px);max-width:210px;padding:5px 10px 6px;display:none;font:12px/1.3 Georgia,serif;color:var(--enc-text,#e8dcc4);
background:linear-gradient(90deg,rgba(8,6,5,.78),rgba(8,6,5,.25));border-left:2px solid var(--gold,#c9a45c);text-shadow:0 1px 2px #000;pointer-events:auto;touch-action:manipulation}
.q-track b{display:block;font-size:11px;font-variant:small-caps;letter-spacing:.08em;color:var(--gold-hi,#f0d28a)}.q-track.ready span{color:var(--gold-hi,#f0d28a)}.q-track small{color:var(--enc-dim,#a89a80)}
.q-track.pulse{animation:q-pulse .9s ease-out}@keyframes q-pulse{from{background-color:rgba(201,164,92,.45)}to{background-color:transparent}}.dlg p{white-space:pre-line}`;
let styled = false;
const style = () => { if (styled || typeof document === 'undefined') return; styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); };
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const img = (parent, key) => { const im = h('img', '', parent); im.src = uiUrl(key); im.alt = ''; return im; };

// Onglet Quêtes du Livre : en cours (prêtes à rendre en tête, quête suivie surlignée), puis les 8 dernières terminées.
export function renderQuestJournal(el, s) {
  style(); el.replaceChildren();
  const box = h('div', 'qj', el), head = h('h4', 'qj-head', box, 'Quêtes'), open = questLog(s).map((q) => [q, questCard(s, q)]).sort((a, b) => b[1].ready - a[1].ready);
  head.prepend(img(null, 'ui_quest_journal')); h('small', '', head, `${open.length} / ${MAX_QUESTS} en cours`);
  const jc = jobCard(s); // l'ouvrage chez un patron (boss_day.js) : en tête du journal
  if (jc) { const card = h('div', 'qj-card tr', box), t = h('span', '', card); img(card, 'ui_quest_active'); card.prepend(card.lastChild); h('b', '', t, `Ouvrage chez ${jc.who}`); h('small', '', t, '  ' + (WHERE[jc.t] || ''));
    h('span', 'qj-goal', card, jc.hours + (jc.working ? ' · au travail' : '')); const sub = h('span', 'qj-sub', card, `Avertissements ${jc.st} / ${jc.tol} · journées faites : ${jc.dw}${jc.ow ? ' · il te doit ' + jc.ow + ' c' : ''}`);
    if (jc.tech.length) { h('br', '', sub); h('span', 'qj-rw', sub, 'Tours de main : ' + jc.tech.join(', ')); } }
  if (!open.length) h('p', 'muted', box, 'Aucune quête en cours. Cherchez les habitants marqués d\'un « ! » et demandez-leur : « Tu as du travail ? »');
  for (const [q, c] of open) {
    const card = h('div', 'qj-card' + (c.ready ? ' ready' : '') + (q.tr ? ' tr' : ''), box); img(card, c.ready ? 'ui_quest_ready' : 'ui_quest_active');
    const t = h('span', '', card); h('b', '', t, c.title); if (c.step) h('small', '', t, `  étape ${c.step}`);
    const btns = h('div', 'qj-btns', card), tr = h('button', q.tr ? 'on' : '', btns, q.tr ? '◆ Suivie' : '◇ Suivre'), ab = h('button', '', btns, 'Abandonner');
    tr.onclick = () => { trackQuest(s, q.tr ? null : q); renderQuestJournal(el, s); };
    ab.onclick = () => { if (ab.classList.contains('warn')) { abandonQuest(s, q); renderQuestJournal(el, s); } else { ab.classList.add('warn'); ab.textContent = 'Confirmer ?'; } };
    h('span', 'qj-goal', card, c.goal + (c.count && !c.ready ? `  (${c.count})` : ''));
    if (c.n > 1 && !c.ready) h('i', '', h('div', 'qj-bar', card)).style.width = Math.round(c.have / c.n * 100) + '%';
    const sub = h('span', 'qj-sub', card, `Pour ${c.giver} · jour ${q.day}${c.hint ? ' · ' + c.hint : ''}`); h('br', '', sub); h('span', 'qj-rw', sub, 'Récompense : ' + c.reward);
    home(el, s, card, questHome(s, q), 'Logis de ');
  }
  const m = masterHome(s); if (m) home(el, s, h('div', 'qj-card', box), m, 'Maître '); // l'apprentissage : où revenir voir son maître
  const old = (s.quests || []).filter((q) => q.done).slice(-8).reverse();
  if (old.length) h('h4', 'qj-head', box, 'Terminées');
  for (const q of old) {
    const c = questCard(s, q), row = h('div', 'qj-old' + (q.fail ? ' fail' : ''), box); img(row, 'ui_quest_done');
    h('span', '', row, `${c.title}${c.step ? ' ' + c.step : ''} — ${q.fail === 2 ? 'abandonnée' : q.fail ? 'perdue' : c.reward}`);
  }
  return el;
}

// « ⌂ Logis : Brumeval, au nord de la place » et « Y aller » : la boussole mène à sa porte (la quête n'est plus suivie).
function home(el, s, card, w, pre) {
  if (!w) return; const wp = getWaypoint(s), on = !!wp && wp.x === w.x && wp.y === w.y, row = h('span', 'qj-home', card, `⌂ ${pre === 'Maître ' ? 'Ton maître, ' + w.who + ' : ' : 'Logis : '}${w.line}`);
  h('button', on ? 'on' : '', row, on ? '◆ Suivi' : 'Y aller').onclick = () => { trackQuest(s, null); setWaypoint(s, on ? null : w.x, w.y, pre + w.who); renderQuestJournal(el, s); };
}

// Suivi à l'écran : quête suivie (sinon la première en cours), avancement et distance. Rafraîchi 2 fois par seconde par quest_fx.
export function updateQuestTracker(app, hide) {
  const s = app.state; if (typeof document === 'undefined' || !s) return null;
  let T = app.qtrack;
  if (!T) {
    style(); const el = h('div', 'q-track', document.body), b = h('b', '', el), sp = h('span', '', el), sm = h('small', '', el);
    el.addEventListener('pointerup', (e) => { e.stopPropagation(); if (app.openQuests) app.openQuests(); });
    T = app.qtrack = { el, b, sp, sm, key: '', vis: false };
  }
  const open = hide ? [] : questLog(s), q = open.find((x) => x.tr) || open[0];
  if (!q) { if (T.vis) { T.vis = false; T.el.style.display = 'none'; } return T; }
  const c = questCard(s, q), wp = q.tr && getWaypoint(s), p = wp && surfX.of(getNpc(s, s.playerIdx, N));
  const line = c.goal + (c.count && !c.ready ? ` ${c.count}` : ''), dist = wp ? fmtDist(Math.hypot(wp.x - p.gridX, wp.y - p.gridY)) : '', key = c.title + line + c.ready;
  if (key !== T.key) { // texte changé : léger éclat pour attirer l'œil
    if (T.key) { T.el.classList.remove('pulse'); void T.el.offsetWidth; T.el.classList.add('pulse'); }
    T.key = key; T.b.textContent = c.title + (c.step ? ' ' + c.step : ''); T.sp.textContent = line; T.el.classList.toggle('ready', c.ready);
  }
  if (T.dist !== dist) { T.dist = dist; T.sm.textContent = dist ? `  ◆ ${dist}` : ''; }
  if (!T.vis) { T.vis = true; T.el.style.display = 'block'; }
  return T;
}
