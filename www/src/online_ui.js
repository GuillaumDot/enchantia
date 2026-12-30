// www/src/online_ui.js — L'écran de l'île : une ligne en haut (qui est là, le code d'ami), le panneau « Île » (phrases, inviter, rejoindre,
// quitter), le nom au-dessus de chaque joueur, l'invitation au duel. Tout texte venu d'un autre joueur passe par textContent.
//   isleUi(o) -> { line(texte, code, état), menu(), ask(nom, ms), toast(texte), step(app, net) }
//   o = { phrases, say(k), join(code), fresh(), leave(), yes(), no(), quit(), settings() }
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { roomCode } from './online_room.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const CSS = `#isle{position:fixed;z-index:34;inset:0;pointer-events:none;color:#d8c49a;text-shadow:0 1px 3px #000,0 0 2px #000}#isle [hidden]{display:none!important}
body.isle .hud-seal,body.isle .hud-minimap,body.isle .hud-order,body.isle .bk-n{display:none!important}#isle.duel .il-line{display:none}
#isle .il-line{position:absolute;top:var(--sat);right:calc(8px + var(--sar));min-height:44px;padding:0 14px;border:0;border-image:none;background:none;box-shadow:none;color:inherit;pointer-events:auto;font-size:14px;letter-spacing:.06em;white-space:nowrap}.il-line b{color:#f0d9a8;font-weight:normal;letter-spacing:.14em}
.il-tag{position:absolute;left:0;top:0;font-size:13px;white-space:nowrap;color:#f0e2c0}
.il-box{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(86vw,430px);max-height:86vh;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;pointer-events:auto;background:rgba(10,8,7,.94);border:1px solid #3a2c1e;box-shadow:0 0 30px #000}
.il-box button,.il-box input{min-height:44px;font-size:15px;border:1px solid #3a2c1e;border-image:none;border-radius:2px;background:rgba(0,0,0,.35);box-shadow:none;color:#d8c49a;padding:0 10px}.il-row{display:grid;grid-template-columns:1fr 1fr;gap:6px}.il-say{grid-template-columns:repeat(4,1fr)}.il-say button{font-size:13px;padding:0 4px}
.il-box input{min-width:0;font:16px Georgia,serif;text-align:center;letter-spacing:.2em;-webkit-user-select:text;user-select:text;touch-action:manipulation}.il-box .go{color:#f0d9a8;border-color:#7a2a1c;background:rgba(94,26,18,.55)}.il-box p{margin:0;text-align:center;font-size:16px}
#duel-quit{position:absolute;left:calc(12px + var(--sal));bottom:calc(12px + var(--sab));pointer-events:auto;font-size:13px;min-height:44px}#isle .il-row.il-3{grid-template-columns:1fr 1fr 1fr}
.il-toast{position:absolute;top:calc(44px + var(--sat));left:50%;transform:translateX(-50%);font-size:16px;color:#f0d9a8;white-space:nowrap;opacity:0;transition:opacity .3s}.il-toast.on{opacity:1}`;
const V = new THREE.Vector3(), N = {}, P = {};

export function isleUi(o) {
  if (!document.getElementById('isle-css')) h('style', '', document.head, CSS).id = 'isle-css';
  const root = h('div', '', document.body); root.id = 'isle'; document.body.classList.add('isle');
  const line = h('button', 'il-line', root), toastEl = h('div', 'il-toast', root), tags = new Map(); let box = null, askBox = null, tt = 0, at = 0, code = '';
  const shut = () => { if (box) box.remove(); box = null; };
  const btn = (p, txt, fn, cls) => { const b = h('button', cls || '', p, txt); b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
  function menu() {
    if (box) return shut(); box = h('div', 'il-box', root); box.id = 'isle-menu';
    const say = h('div', 'il-row il-say', box); o.phrases.forEach((t, k) => btn(say, t, () => { shut(); o.say(k); }));
    if (code) h('p', '', box, 'Code de cette île : ' + code.toUpperCase()); else btn(box, 'Inviter un ami (île privée)', () => { shut(); o.fresh(); menu(); }).id = 'isle-invite';
    const r = h('div', 'il-row', box), inp = h('input', '', r); Object.assign(inp, { type: 'text', maxLength: 12, placeholder: 'Code d\'ami', autocomplete: 'off', spellcheck: false }); inp.setAttribute('autocapitalize', 'characters'); inp.setAttribute('aria-label', 'Code d\'ami');
    const go = () => { const c = roomCode.clean(inp.value); if (!c) return toast('Ce code n\'existe pas'); shut(); o.join(c); }; inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); }; btn(r, 'Rejoindre', go).id = 'isle-join';
    const f = h('div', 'il-row il-3', box); btn(f, 'Quitter l\'île', () => { shut(); o.leave(); }, 'go').id = 'isle-quit'; btn(f, 'Réglages', () => { shut(); o.settings(); }); btn(f, 'Fermer', shut);
  }
  function toast(t) { toastEl.textContent = t || ''; toastEl.classList.toggle('on', !!t); clearTimeout(tt); if (t) tt = setTimeout(() => toastEl.classList.remove('on'), 3200); }
  function ask(who, ms) { if (askBox) askBox.remove(); askBox = null; if (!who) return; shut(); const b = askBox = h('div', 'il-box', root); b.id = 'isle-ask'; h('p', '', b, `${who} te défie en duel`); const r = h('div', 'il-row', b), end = (f) => () => { ask(''); f(); }; btn(r, 'Accepter', end(o.yes), 'go').id = 'duel-yes'; btn(r, 'Refuser', end(o.no)).id = 'duel-no'; setTimeout(() => { if (askBox === b) ask(''); }, ms); }
  const quit = btn(root, 'Abandonner le duel', () => o.quit()); quit.id = 'duel-quit'; quit.hidden = true; line.id = 'isle-line'; line.onclick = (e) => { e.stopPropagation(); menu(); };
  function step(app, net) { // les noms au-dessus des têtes, 60 cases au plus
    const s = app.state, cam = app.ctx.camera, w = innerWidth, k = innerHeight, me = getNpc(s, s.playerIdx, P); at++; if (quit.hidden === !!net.duel) { quit.hidden = !net.duel; root.classList.toggle('duel', !!net.duel); if (net.duel) shut(); }
    for (const [id, i] of net.ids) {
      let t = tags.get(id); if (!t) { t = { el: h('div', 'il-tag', root, (s.ext[i] && s.ext[i].name) || ''), n: 0 }; tags.set(id, t); } t.n = at;
      const n = getNpc(s, i, N), m = app.ctx.entityMeshes.get(n.entityId); if (m) V.set(m.position.x, m.position.y + (n.posture === 2 ? 0.9 : 2.15), m.position.z).project(cam);
      const show = !!m && V.z < 1 && Math.abs(V.x) < 1.1 && Math.abs(V.y) < 1.1 && Math.max(Math.abs(n.gridX - me.gridX), Math.abs(n.gridY - me.gridY)) < 60; if (t.el.hidden === show) t.el.hidden = !show;
      if (show) t.el.style.transform = `translate(${((V.x + 1) / 2 * w).toFixed(1)}px,${((1 - V.y) / 2 * k).toFixed(1)}px) translate(-50%,-100%)`;
    }
    for (const [id, t] of tags) if (t.n !== at) { t.el.remove(); tags.delete(id); }
  }
  return { menu, ask, toast, step, line: (txt, c, st) => { code = st === 'off' ? '' : c || ''; line.replaceChildren(); h('span', '', line, '☰ L\'île · ' + txt); if (code) { h('span', '', line, ' · code '); h('b', '', line, code.toUpperCase()); } } };
}
