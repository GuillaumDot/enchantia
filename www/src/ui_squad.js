// www/src/ui_squad.js — Panneau d'ordres de l'escouade (bouton Ordres) : recrues à cocher (leur état : sang, faim, distance), 6 ordres de marche, 7 ordres de camp
// (dormir, feu, soin… : mate_order.js), 3 attitudes, 4 formations,
// mode visée (« Aller à… » = toucher le sol, « Attaquer… » = toucher un ennemi), portraits des recrues dans l'équipe du HUD.
import { squadSummary } from './squad_bonds.js'; import { ensureProgCss } from './ui_disc.js';
import { portraitOf } from './gfx_portrait.js';
import { getNpc } from './state.js'; import { MATH_CAPS } from './data_world.js';
import { mateLabel as label } from './ui_mate_gear.js'; import { FORMS, formOf, setForm } from './formation.js'; import { foes } from './relations.js';
import { showBark } from './npc_barks.js';
import { ORDERS, STANCES, mates, selected, toggleSelect, giveOrder, setStance, orderOf, stanceOf, canAttack } from './squad.js';
import { orderWhy, takeSquadSay } from './squad_sense.js'; import { CAMP_ORDERS, campWhy, orderCamp } from './mate_order.js';

const N = {}, P0 = {}, BLEED = 32, ASLEEP = MATH_CAPS.FLAGS.ASLEEP, NEED = 190, FAR = 12; // besoin criant ; au-delà de FAR cases, sa distance s'affiche
const CSS = `.sq-panel{position:fixed;right:max(12px,var(--sar,0px));bottom:max(84px,calc(var(--sab,0px) + 74px));width:min(400px,64vw);max-height:calc(100vh - 110px);overflow:auto;z-index:40;pointer-events:auto;
padding:8px 10px 10px;border-radius:12px;background:rgba(10,8,6,.88);border:1px solid rgba(201,164,92,.35);box-shadow:0 6px 18px #000;color:#eadfc8;font-size:13px}
.sq-panel[hidden]{display:none!important}.sq-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-variant:small-caps;letter-spacing:.1em;color:var(--gold-hi,#f0d28a)}#hud.photo~.sq-panel
.sq-x{width:36px;height:36px;min-height:0;padding:0;border-radius:8px;background:var(--panel);border:1px solid var(--iron-hi,#4a3f33);box-shadow:none;color:#eadfc8}
.sq-mates{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.sq-chip{min-height:40px;padding:4px 10px;border-radius:20px;border:1px solid rgba(201,164,92,.3);background:rgba(0,0,0,.35);color:#cbbd9f;display:flex;gap:6px;align-items:center}
.sq-chip.on{border-color:var(--gold,#c9a45c);background:rgba(201,164,92,.22);color:#fff}.sq-chip i{font-style:normal;opacity:.85}.sq-sg{font-size:11px;color:#f0b8a0;white-space:nowrap}.sq-fm{margin-top:6px}.sq-fm button{min-height:34px;font-size:12px}.sq-chip b{display:block;width:34px;height:4px;border-radius:2px;background:#3a1210;overflow:hidden}.sq-chip b em{display:block;height:100%;background:#c23a2a}
.sq-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px}.sq-ord{min-height:50px;padding:4px;border-radius:8px;border:1px solid var(--iron-hi,#4a3f33);background:var(--panel);box-shadow:none;color:#eadfc8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
.sq-ord.off{opacity:.42}.sq-ord .g{font-size:20px;line-height:1}.sq-ord .l{font-variant:small-caps;letter-spacing:.06em}.sq-ord .h{font-size:10.5px;opacity:.6;text-align:center}.sq-ord.cur{border-color:var(--gold,#c9a45c);box-shadow:inset 0 0 0 1px rgba(240,210,138,.35)}

.sq-camp .sq-ord{min-height:42px}.sq-camp .sq-ord:last-child:nth-child(3n+1){grid-column:1/-1}.sq-camp .g{font-size:17px}.sq-camp .h{font-size:10px}.sq-st{display:flex;border-radius:8px;overflow:hidden;border:1px solid var(--iron-hi,#4a3f33)}.sq-st button{flex:1;min-height:40px;border:0;border-radius:0;background:rgba(0,0,0,.35);color:#cbbd9f}.sq-st button.on{background:rgba(201,164,92,.25);color:#fff}
.sq-empty{opacity:.75;padding:6px 2px 2px}.sq-pick{position:fixed;left:50%;top:max(64px,calc(var(--sat,0px) + 54px));transform:translateX(-50%);z-index:41;pointer-events:auto;display:flex;gap:10px;align-items:center;padding:6px 10px 6px 26px;border-radius:0;
background:linear-gradient(90deg,transparent,rgba(10,8,6,.9) 14%,rgba(10,8,6,.9) 86%,transparent);border:0;border-top:1px solid var(--gold,#c9a45c);border-bottom:1px solid var(--gold,#c9a45c);color:var(--gold-hi,#f0d28a);font-size:15px;font-variant:small-caps;letter-spacing:.08em}.sq-pick[hidden]{display:none!important}.sq-pick button{min-height:34px;padding:0 12px;border-radius:17px}
.hud-portrait[data-ord]::after{content:attr(data-ord);position:absolute;left:26px;top:24px;width:20px;height:20px;border-radius:50%;background:#1a140f;border:1px solid var(--gold,#c9a45c);font-size:11px;line-height:19px;text-align:center;color:#f0d28a}
@media (max-height:430px){.sq-panel{bottom:10px;max-height:calc(100vh - 20px);padding:4px 10px 6px;width:min(480px,58vw)}.sq-camp{grid-template-columns:repeat(7,1fr);gap:4px}.sq-camp .sq-ord:last-child:nth-child(n){grid-column:auto}.sq-camp .sq-ord{min-height:44px;flex-direction:column;gap:3px;padding:2px 0}.sq-camp .l{font-size:10.5px;letter-spacing:0;white-space:nowrap}.sq-head{margin-bottom:2px}.sq-mates{margin-bottom:6px}.sq-grid{margin-bottom:6px}.sq-chip{min-height:36px}.sq-ord{min-height:38px;flex-direction:row;justify-content:center;gap:7px}.sq-ord .h{display:none}.sq-st button{min-height:36px}}`; // téléphone couché : tout tient sans défiler

const el = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const glyph = (k) => (ORDERS.find((o) => o.k === k) || ORDERS[0]).g;
// Ce qui presse chez lui, en un ou deux signes : il saigne, il a faim ou soif, il est loin (1 case = 2 m).
function signsOf(s, i) {
  const n = getNpc(s, i, N), p = getNpc(s, s.playerIdx, P0), d = Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)), L = [];
  if (n.injuryFlags & BLEED) L.push('🩸'); if (n.thirst > NEED) L.push('💧'); else if (n.hunger > NEED) L.push('🍖'); if (n.bitFlags & ASLEEP) L.push('☾'); else if (n.fatigue > NEED) L.push('🥱'); if (n.cold > NEED) L.push('❄'); if (d > FAR) L.push(d * 2 + '\u202fm');
  return L.join(' ');
}

function ui(app) {
  if (app.squadUi) return app.squadUi;
  const st = el('style', '', document.head); st.textContent = CSS;
  const U = { panel: el('div', 'sq-panel', document.body), pick: el('div', 'sq-pick', document.body) };
  U.panel.hidden = true; U.pick.hidden = true;
  for (const ev of ['pointerdown', 'pointerup']) { U.panel.addEventListener(ev, (e) => e.stopPropagation()); U.pick.addEventListener(ev, (e) => e.stopPropagation()); }
  return (app.squadUi = U);
}

function toast(app, msg) {
  const t = app.hud && app.hud.toast; if (!t || !msg) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(app.squadTT); app.squadTT = setTimeout(() => t.classList.remove('on'), 2600);
}

function barkAll(app, who, line) {
  const s = app.state, b = app.ctx && app.ctx.barks; if (!b || !line) return;
  who.forEach((i, k) => { const m = app.ctx.entityMeshes.get(getNpc(s, i, N).entityId); if (m) setTimeout(() => showBark(b, m, line, false, 0, s.playerIdx), k * 260); });
}

function apply(app, k, o) {
  const s = app.state, r = giveOrder(s, k, o);
  toast(app, r.text); if (r.ok) { barkAll(app, selected(s), r.line); toggleSelect(s, -1); openSquad(app, false); } else render(app); // un ordre donné : le panneau se ferme, la scène revient ; le prochain ordre s'adresse à tous
  return r;
}

// Un ordre de camp : chacun répond à sa façon (mate_order.js), l'un après l'autre.
function camp(app, k) {
  const s = app.state, b = app.ctx && app.ctx.barks, r = orderCamp(s, k); toast(app, r.text);
  if (b) r.say.forEach(([i, text], q) => { const m = app.ctx.entityMeshes.get(getNpc(s, i, N).entityId); if (m) setTimeout(() => showBark(b, m, text, false, 0, s.playerIdx), q * 700); });
  if (r.ok) { toggleSelect(s, -1); openSquad(app, false); } else render(app);
}

// Ouvre / ferme le panneau d'ordres.
export function openSquad(app, force) {
  const U = ui(app), open = force ?? U.panel.hidden;
  U.panel.hidden = !open; if (!open) cancelPick(app); else render(app);
  return open;
}

export function render(app) {
  const U = ui(app), s = app.state, P = U.panel; if (P.hidden) return;
  P.textContent = '';
  const head = el('div', 'sq-head', P); el('span', '', head, 'Ordres à l\'escouade');
  el('button', 'sq-x', head, '✕').onclick = () => openSquad(app, false);
  const list = mates.shown(s);
  if (!list.length) { el('div', 'sq-empty', P, 'Aucune recrue. Engage un garde, un chasseur ou un mercenaire (« Rejoins-moi »), ou apprivoise un loup.'); return; }
  const sm = squadSummary(s), coh = head.insertBefore(el('div', 'sq-coh'), head.lastChild), ties = sm.pairs.filter((x) => x.k).map((x) => `${x.a === s.playerIdx ? 'Toi' : label(s, x.a)} et ${x.b === s.playerIdx ? 'toi' : label(s, x.b)} : ${x.k}`); // cohésion et liens (squad_bonds.js)
  ensureProgCss(); el('span', '', coh, `Cohésion · ${sm.word}`); el('em', '', el('b', '', coh)).style.width = sm.coh + '%'; el('small', 'sq-ties' + (ties.length ? '' : ' hint'), P, ties.join(' · ') || (sm.coh >= 60 ? 'Soudés : +3 de précision pour tous.' : 'Vaincre, se relever, dormir au même feu : c\'est ainsi qu\'on se soude.'));
  for (const f of render.more) { const t = f(s, list); if (t) el('small', 'sq-ties', P, t); } // d'autres lignes sur les tiens (fealty_fx : leur fidélité)
  const sel = s.squad && s.squad.sel && s.squad.sel.length ? s.squad.sel : [], all = !sel.length, row = el('div', 'sq-mates', P);
  const tous = el('button', 'sq-chip' + (all ? ' on' : ''), row, 'Tous'); tous.onclick = () => { toggleSelect(s, -1); render(app); };
  for (const i of list) {
    const n = getNpc(s, i, N), c = el('button', 'sq-chip' + (!all && sel.includes(i) ? ' on' : ''), row);
    el('i', '', c, glyph(orderOf(s, i))); el('span', '', c, label(s, i)); const sg = signsOf(s, i); if (sg) el('small', 'sq-sg', c, sg);
    el('em', '', el('b', '', c)).style.width = Math.round(100 * n.hp / Math.max(1, n.maxHp)) + '%';
    c.onclick = () => { toggleSelect(s, i); render(app); };
  }
  const who = selected(s), cur = who.every((i) => orderOf(s, i) === orderOf(s, who[0])) ? orderOf(s, who[0]) : '', grid = el('div', 'sq-grid', P);
  for (const o of ORDERS) {
    const why = orderWhy(s, o.k), b = el('button', 'sq-ord' + (o.k === cur ? ' cur' : '') + (why ? ' off' : ''), grid); // sans objet ici : grisé, la raison à la place de l'aide (squad_sense.js)
    el('span', 'g', b, o.g); el('span', 'l', b, o.label); el('span', 'h', b, why || o.hint);
    b.onclick = () => (why ? toast(app, why) : o.pick === 'npc' && aimed(app) >= 0 ? apply(app, 'attack', { target: aimed(app) }) : o.pick ? startPick(app, o) : apply(app, o.k)); // un ennemi déjà visé au combat : c'est lui
  }
  if (!s.combat) { const rise = !campWhy(s, 'up', who) && campWhy(s, 'sleep', who), rest = el('div', 'sq-grid sq-camp', P); // au camp : dormir (ou debout), feu, camper, soins, manger
    for (const o of CAMP_ORDERS) { if (o.k === (rise ? 'sleep' : 'up')) continue; const why = campWhy(s, o.k, who), b = el('button', 'sq-ord' + (why ? ' off' : ''), rest); b.dataset.k = o.k;
      el('span', 'g', b, o.g); el('span', 'l', b, o.label); el('span', 'h', b, why || o.hint); b.onclick = () => (why ? toast(app, why) : camp(app, o.k)); } }
  const sc = stanceOf(s, who[0]), seg = el('div', 'sq-st', P);
  for (const t of STANCES) { const b = el('button', who.every((i) => stanceOf(s, i) === t.k) && t.k === sc ? 'on' : '', seg, t.label); b.onclick = () => { setStance(s, t.k); toast(app, `${t.label} : ${t.hint.toLowerCase()}`); render(app); }; }
  if (s.combat) return; const fm = formOf(s), fs = el('div', 'sq-st sq-fm', P); // la marche du groupe ne compte qu'hors combat (formation.js)
  for (const f of FORMS) { const b = el('button', f.k === fm ? 'on' : '', fs, f.label); b.onclick = () => { setForm(s, f.k); toast(app, `${f.label} : ${f.hint.toLowerCase()}`); render(app); }; }
}
const aimed = (app) => { const s = app.state, t = s.combat && app.cflow ? app.cflow.aim : -1; return t >= 0 && canAttack(s, t) && foes(s, s.playerIdx, t) ? t : -1; };

render.more = [];

function startPick(app, o) {
  const U = ui(app); app.squadPick = o; U.panel.hidden = true; U.pick.hidden = false; U.pick.textContent = '';
  el('span', '', U.pick, o.pick === 'cell' ? '⌖ Touche le sol où aller' : '⚔ Touche l\'ennemi à attaquer');
  el('button', '', U.pick, 'Annuler').onclick = () => { cancelPick(app); openSquad(app, true); };
}
function cancelPick(app) { app.squadPick = null; if (app.squadUi) app.squadUi.pick.hidden = true; }

// Appelé par tap_pick.handleTap avant tout : consomme le tap si un ordre attend sa cible. Retourne true si consommé.
export function squadTap(app, pk) {
  const o = app.squadPick; if (!o || !pk) return false;
  const s = app.state;
  if (o.pick === 'npc') {
    if (pk.kind !== 'npc' || !canAttack(s, pk.idx)) { toast(app, 'Touche un ennemi.'); return true; }
    cancelPick(app); apply(app, 'attack', { target: pk.idx }); return true;
  }
  cancelPick(app); apply(app, 'goto', { x: pk.x, y: pk.y }); return true;
}

// Portrait d'une recrue touché : ses ordres à elle ; le même portrait touché de nouveau referme le panneau.
export function squadSelect(app, slot) { const i = mates.shown(app.state)[slot - 1]; if (i !== undefined) squadSelect.at(app, i); }
squadSelect.at = (app, i) => {
  const s = app.state, U = ui(app), alone = !U.panel.hidden && s.squad && s.squad.sel.length === 1 && s.squad.sel[0] === i;
  if (alone) { toggleSelect(s, -1); openSquad(app, false); return; }
  toggleSelect.only(s, i); openSquad(app, true);
};

// Par frame (main.hudView) : remplit les portraits 2-4 avec les recrues, badge d'ordre, bouton Ordres visible seulement avec une escouade.
export function updateSquadHud(app, party) {
  const s = app.state, hud = app.hud, list = mates.shown(s), sel = (s.squad && s.squad.sel) || [];
  for (let k = 1; k < party.length; k++) {
    const i = list[k - 1], m = party[k];
    if (i === undefined) { m.name = ''; continue; }
    const n = getNpc(s, i, N); m.name = label(s, i); m.hp = n.hp; m.maxHp = n.maxHp; m.selected = sel.includes(i);
    const p = hud && hud.portraits && hud.portraits[k], g = glyph(orderOf(s, i)); if (p && p.dataset.ord !== g) p.dataset.ord = g;
  }
  if (hud && hud.portraits) for (let k = 0; k < hud.portraits.length; k++) { // l'icône d'un personnage est sa tête (gfx_portrait.js) ; sans rendu, le portrait peint reste
    const i = k ? list[k - 1] : s.playerIdx, p = hud.portraits[k], u = i !== undefined && i >= 0 ? portraitOf(app, i) : null;
    if (u && p.dataset.face !== u) { p.dataset.face = u; p.firstChild.style.backgroundImage = `url(${u}), radial-gradient(circle at 50% 35%, #6a5440, #1a1410)`; p.classList.add('live'); if (!k) hud.face = u; }
  }
  if (app.ctx && hud && hud.portraits && hud.portraits[0] && (updateSquadHud.n = (updateSquadHud.n | 0) + 1) % 40 === 1) { // la colonne des portraits : les paroles des siens passent à côté (npc_barks.js)
    const r = list.length ? hud.portraits[0].parentNode.getBoundingClientRect() : null; app.ctx.hudSquad = r && r.width ? { x: r.left + r.width / 2, y: r.bottom, bw: r.width, bh: r.height } : null;
  }
  const b = app.ctx && app.ctx.barks; for (const q of takeSquadSay(s)) { const m = b && app.ctx.entityMeshes.get(getNpc(s, q.i, N).entityId); if (m && m.visible) { showBark(b, m, q.text); m.userData.talkT = 2; } } // le chef se baisse : ils s'interrogent (squad_sense.js)
  if (hud && hud.orderBtn) { const on = list.length > 0, more = Math.max(0, list.length + 1 - (hud.portraits || []).length); if (hud.orderBtn.dataset.more !== String(more)) { hud.orderBtn.dataset.more = more; hud.orderBtn.classList.toggle('more', more > 0); } if (hud.orderBtn.dataset.sq !== String(on)) { hud.orderBtn.dataset.sq = String(on); hud.orderBtn.style.opacity = on ? '' : '0.45'; } }
}
