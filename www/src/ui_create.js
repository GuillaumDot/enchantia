// www/src/ui_create.js — L'écran titre. Noir pur, « Bienvenue sur Enchantia », une invite à toucher l'écran : rien d'autre. Le premier
// toucher, n'importe où, réveille le son (native_bridge.unlockAudio.arm). Partie neuve : on s'endort, le héros se façonne en rêve
// (ui_dream.js), puis s'éveille dans son monde. Partie gardée : elle est relue, et le noir se lève sur les dormeurs (ui_rest.js).
// #create et #resume restent dans la page, invisibles : les outils et le rechargement d'une partie neuve (main.js) passent par eux.
import { dreamHero } from './ui_dream.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
const CSS = `#welcome.sub>h1,#welcome.sub>#touch,#welcome.sub>#boot,#welcome.sub>.bootfix{display:none}
#welcome.live{background:none!important;pointer-events:none}#welcome.live::before{content:'';position:absolute;inset:0;background:#000;opacity:0;animation:nc-dawn 1.6s ease-out;pointer-events:none}@keyframes nc-dawn{from{opacity:1}to{opacity:0}}
#welcome>.ld{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#000;color:var(--enc-dim);font-variant:small-caps;letter-spacing:.16em;font-size:15px}
.ld em{color:#f0b0a0;font-style:normal;font-variant:normal;letter-spacing:0;max-width:80%;text-align:center}.ld i{display:block;width:min(220px,46vw);height:1px;background:#1c1714;overflow:hidden}.ld i::after{content:'';display:block;height:100%;width:40%;background:var(--enc-accent);animation:ld-go 1.5s ease-in-out infinite}
@keyframes ld-go{from{transform:translateX(-100%)}to{transform:translateX(250%)}}#welcome.out{opacity:0;transition:opacity 1.1s;pointer-events:none}
body.creating #hud,body.creating #toast{opacity:0;pointer-events:none}body.creating #hud *{pointer-events:none!important}#hud{transition:opacity 1.2s}`;

function fail(root, box, e, again) { // jamais d'écran noir muet : la raison, un retour, et une partie neuve si celle qu'on garde ne s'ouvre plus
  root.classList.remove('live'); const d = root.querySelector('.dr'); if (d) d.remove(); // sous « live », rien ne répond au doigt ; le rêve, lui, prendrait les touchers
  box.replaceChildren(); h('span', '', box, 'Le monde n\'a pas pu être chargé.'); h('em', '', box, String((e && e.message) || e).slice(0, 120));
  h('button', '', box, 'Retour').onclick = () => location.reload(); if (again) h('button', '', box, 'Recommencer une partie').onclick = () => again(); console.error(e);
}
function loading(root, text) { root.classList.add('sub'); const ld = h('div', 'ld', root); h('span', '', ld, text); h('i', '', ld); return ld; }
const settle = async (n, ms) => { const t0 = performance.now(); for (let i = 0; i < n && performance.now() - t0 < ms; i++) await frame(); }; // quelques images : le terrain et les gens arrivent

async function creation(root, o, hero) { // première partie : la brume, puis le monde ; l'écran reste noir de la chute au réveil
  const ld = loading(root, 'Tu fermes les yeux…'); await frame(); await frame();
  try {
    const dream = await o.dream(); await settle(3, 900); ld.remove(); root.classList.add('live');
    dreamHero(root, { ...o, dream, back: () => location.reload(), begin: async (c, born) => { // les paupières (wake_view.js) prennent le relais du noir
      const w = born ? null : loading(root, 'Le monde s\'éveille…'); if (w) await frame();
      try { await o.begin(c, born); root.remove(); } catch (e) { fail(root, w || loading(root, ''), e); } } }, hero);
  } catch (e) { fail(root, ld, e); }
}

async function launch(root, o, mode = 'resume') { // partie gardée : relue, puis le noir se lève sur les dormeurs ; ou l'île d'un ami
  const ld = loading(root, mode === 'net' ? 'Vers l\'île…' : 'Retour sur tes pas…'); await frame(); await frame();
  try { await o.start(mode); await settle(24, 6000); root.classList.add('out'); setTimeout(() => root.remove(), 1150); if (o.rest && mode !== 'net') o.rest(); } catch (e) { fail(root, ld, e, mode === 'net' ? null : o.again); }
}

// opts : { resume (partie gardée), stale (partie d'une autre version), dream() -> brume prête, bear(fiche) -> monde en route, begin(fiche, monde)
// -> partie, start() -> partie gardée, rest() }
export function openTitle(root, opts) {
  const o = { ...opts, resume: !!opts.resume, close: null, salt: (Date.now() >>> 0) % 9973 }, $ = (id) => root.querySelector('#' + id); let gone = false;
  if (!document.getElementById('nc-css')) h('style', '', document.head, CSS).id = 'nc-css';
  if (o.net) { launch(root, o, 'net'); return o; }
  const hero = { name: '', sex: 0, skin: 1, hair: 'short', hairCol: 1, beard: 'short', origin: o.salt % 16, temper: (o.salt >> 4) % 16 }; // celui des outils (#begin) ; le joueur, lui, rêve
  const go = (mode) => { if (gone) return; gone = true; removeEventListener('keydown', key); if (mode === 'resume') launch(root, o); else creation(root, o, hero); };
  const key = (e) => { if (e.key === 'Enter' || e.key === ' ') go(o.resume ? 'resume' : 'new'); }; addEventListener('keydown', key);
  if ($('touch')) $('touch').hidden = false;
  if ($('resume')) { $('resume').disabled = !o.resume; $('resume').onclick = (e) => { e.stopPropagation(); go('resume'); }; }
  if ($('create')) $('create').onclick = (e) => { e.stopPropagation(); go('new'); };
  root.onclick = () => go(o.resume ? 'resume' : 'new');
  return o;
}
openTitle.create = creation; openTitle.launch = launch;
