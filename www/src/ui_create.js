// www/src/ui_create.js — Ouverture diégétique. Écran noir « Bienvenue sur Enchantia » : un toucher (Nouvelle partie / Continuer)
// déverrouille le son et génère l'île. Le noir se lève sur le monde déjà vivant ; la création se fait dedans, sur le vrai héros,
// dans un volet discret à droite : nom, corps, teint, cheveux, barbe, origine (16), tempérament (16). Chaque choix se voit aussitôt
// sur le personnage (opts.restyle). « Commencer » referme le volet et le vagabond s'éveille (opts.begin). Aucun rendu d'aperçu :
// un seul contexte WebGL du début à la fin. Rien n'est sauvegardé tant que la création est ouverte (main.js).
import { HERO_OPTS, cleanHero, randomName } from './hero_start.js';
import { ORIGINS, TEMPERS } from './hero_traits.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const hex = (c) => '#' + c.toString(16).padStart(6, '0'), frame = () => new Promise((r) => requestAnimationFrame(() => r()));
const CSS = `#welcome h1{font-size:clamp(40px,9vw,68px);letter-spacing:.2em;margin-right:-.2em}#welcome::after{display:none}
#welcome .hail{font-variant:small-caps;letter-spacing:.34em;color:var(--enc-dim);font-size:13px;margin-bottom:-6px}
#choices{flex-direction:column;gap:10px;min-width:220px}#choices button{font-size:17px;min-height:48px}#choices button:disabled{opacity:.35}
#welcome.sub h1,#welcome.sub #choices,#welcome.sub #ver,#welcome.sub .hail{display:none}
#welcome.live{background:none!important;pointer-events:none;transition:background 1.4s}#welcome.live::before{content:'';position:absolute;inset:0;background:#000;opacity:0;animation:nc-dawn 1.6s ease-out;pointer-events:none}
@keyframes nc-dawn{from{opacity:1}to{opacity:0}}@keyframes nc-in{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
#welcome>.nc{position:absolute;top:0;bottom:0;right:0;width:min(44%,380px);display:flex;flex-direction:column;gap:6px;pointer-events:auto;text-shadow:none!important;animation:nc-in .7s .5s both;
padding:calc(8px + var(--sat)) calc(12px + var(--sar)) calc(8px + var(--sab)) 14px;background:linear-gradient(90deg,rgba(8,7,9,0),rgba(8,7,9,.78) 16%,rgba(8,7,9,.9))}
.nc-who{font-variant:small-caps;letter-spacing:.1em;font-size:18px;color:#f0d9a8;text-align:right}.nc-who i{display:block;font-style:normal;font-size:11px;color:var(--enc-dim);letter-spacing:.04em}
.nc-rows{flex:1;min-height:0;overflow-y:auto;touch-action:pan-y;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:5px;padding-right:4px}
.nc-row{display:grid;grid-template-columns:80px 1fr;align-items:center;gap:8px}.nc-row>span{color:var(--enc-dim);font-variant:small-caps;letter-spacing:.04em;font-size:12.5px}
.nc-row>div{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.nc-name{flex:1;min-width:0;font:16px Georgia,serif;color:var(--enc-text);background:rgba(21,17,15,.85);border:1px solid var(--enc-border);border-radius:6px;padding:8px 10px;min-height:44px;-webkit-user-select:text;user-select:text;touch-action:manipulation}
.nc-name:focus{outline:none;border-color:var(--enc-accent)}
.nc-row button{min-height:36px;padding:4px 9px;font-size:13px}.nc-row button.on{border-color:var(--enc-accent);color:#f6dfae;box-shadow:inset 0 0 0 1px var(--enc-accent),0 0 10px rgba(201,135,58,.35)}
.nc-row button:disabled{opacity:.3}
.nc-sw{width:28px;min-width:28px;min-height:28px!important;height:28px;padding:0!important;border-radius:50%!important;border-image:none!important;border:2px solid #000!important;background:var(--c)!important}.nc-sw.on{border-color:#f0d9a8!important;box-shadow:0 0 0 2px var(--enc-accent)!important}
.nc-pick{flex:1;display:grid!important;grid-template-columns:40px 1fr 40px;gap:4px!important}.nc-pick b{font-weight:normal;font-variant:small-caps;letter-spacing:.05em;color:#f0d9a8;text-align:center;align-self:center}
.nc-pick small{grid-column:1/4;color:var(--enc-dim);font-size:11.5px;line-height:1.25;text-align:center;min-height:1.3em}.nc-pick small[hidden]{display:none}.nc-pick button{min-height:38px;padding:0}
.nc-foot{display:flex;gap:8px;align-items:center}.nc-foot small{flex:1;color:var(--enc-dim);font-size:11px;line-height:1.25}.nc-go{font-size:16px;min-height:48px;border-color:var(--enc-accent)}
#welcome>.ld{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#000}.ld b{font-weight:normal;font-variant:small-caps;letter-spacing:.2em;font-size:34px;text-shadow:0 0 18px rgba(201,135,58,.35)}
.ld span{color:var(--enc-dim)}.ld em{color:#f0b0a0;font-style:normal;max-width:80%;text-align:center}.ld i{display:block;width:min(300px,60vw);height:4px;border-radius:2px;background:#1c1714;overflow:hidden}
.ld i::after{content:'';display:block;height:100%;width:var(--p,8%);background:var(--enc-accent);transition:width .5s}#welcome.out{opacity:0;transition:opacity .6s}
body.creating #hud,body.creating #toast{opacity:0;pointer-events:none}body.creating #hud *{pointer-events:none!important}#hud{transition:opacity 1.2s}`;

function row(rows, label) { const r = h('div', 'nc-row', rows); h('span', '', r, label); return h('div', '', r); }
function fail(root, box, e) { // jamais d'écran noir muet : la raison, et un retour
  box.replaceChildren(); h('b', '', box, 'Enchantia'); h('span', '', box, 'Le monde n\'a pas pu être chargé.'); h('em', '', box, String((e && e.message) || e).slice(0, 120));
  h('button', '', box, 'Retour').onclick = () => location.reload(); console.error(e);
}

// Volet de création, posé sur le monde vivant. Chaque choix appelle o.restyle(fiche) : le vrai héros change sous les yeux du joueur.
function panel(root, o, hero) {
  const cr = h('div', 'nc', root), who = h('div', 'nc-who', cr), rows = h('div', 'nc-rows', cr), sets = [];
  const nameBox = row(rows, 'Nom'), name = h('input', 'nc-name', nameBox), dice = h('button', '', nameBox, '⚄');
  Object.assign(name, { type: 'text', maxLength: 16, value: hero.name, placeholder: 'Votre nom', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' }); name.setAttribute('autocapitalize', 'words');
  dice.setAttribute('aria-label', 'Nom au hasard');
  const group = (label, list, field, sw) => {
    const box = row(rows, label), btns = list.map((it, i) => {
      const val = sw || typeof it === 'string' ? i : it[0], b = h('button', sw ? 'nc-sw' : '', box, sw ? null : typeof it === 'string' ? it : it[1]);
      if (sw) { b.style.setProperty('--c', hex(it)); b.setAttribute('aria-label', label + ' ' + (i + 1)); }
      b.onclick = () => { hero[field] = val; paint(true); };
      return [b, val];
    });
    sets.push(() => { for (const [b, v] of btns) { b.classList.toggle('on', hero[field] === v); if (field === 'beard') b.disabled = !!hero.sex; } });
  };
  const wheel = (label, list, field) => { // un seul choix à l'écran, ‹ › pour tourner ; sa ligne gravée dessous quand il en a une
    const box = row(rows, label), n = list.length, val = (i) => (Array.isArray(list[i]) ? list[i][0] : i), at = () => Math.max(0, list.findIndex((it, i) => val(i) === hero[field]));
    box.className = 'nc-pick';
    const prev = h('button', '', box, '‹'), lab = h('b', '', box), next = h('button', '', box, '›'), line = h('small', '', box);
    prev.setAttribute('aria-label', label + ' précédent'); next.setAttribute('aria-label', label + ' suivant'); next.dataset.k = field;
    prev.onclick = () => { hero[field] = val((at() + n - 1) % n); paint(true); }; next.onclick = () => { hero[field] = val((at() + 1) % n); paint(true); };
    sets.push(() => { const it = list[at()]; lab.textContent = Array.isArray(it) ? it[1] : it.fr; line.textContent = it.line || ''; line.hidden = !it.line; prev.disabled = next.disabled = field === 'beard' && !!hero.sex; });
  };
  group('Corps', HERO_OPTS.body, 'sex'); wheel('Origine', ORIGINS, 'origin'); wheel('Tempérament', TEMPERS, 'temper');
  group('Teint', HERO_OPTS.skin, 'skin', 1); wheel('Cheveux', HERO_OPTS.hair, 'hair'); group('Couleur', HERO_OPTS.hairCol, 'hairCol', 1); wheel('Barbe', HERO_OPTS.beard, 'beard');
  function paint(model) {
    if (hero.sex) hero.beard = 'none';
    for (const f of sets) f();
    who.textContent = cleanHero(hero, o.salt).name; h('i', '', who, 'Vagabond · ' + ORIGINS[hero.origin].fr.toLowerCase());
    if (model && o.restyle) o.restyle(cleanHero(hero, o.salt));
  }
  name.oninput = () => { hero.name = name.value; paint(false); };
  name.onchange = () => paint(true);
  name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
  dice.onclick = () => { o.salt = (o.salt + 1) >>> 0; hero.name = name.value = randomName(hero.sex, o.salt); paint(true); };
  const foot = h('div', 'nc-foot', cr), back = h('button', '', foot, 'Retour');
  h('small', '', foot, o.resume ? 'Commencer remplacera la partie sauvegardée.' : 'Sans toit ni sou. Le reste se gagne.');
  const go = h('button', 'nc-go', foot, 'Commencer'); go.id = 'begin';
  back.onclick = () => location.reload(); // rien n'a été sauvegardé : la partie précédente est intacte
  const done = () => { if (!cr.isConnected) return; const c = cleanHero(hero, o.salt); cr.remove(); root.classList.add('out'); setTimeout(() => root.remove(), 650); if (o.begin) o.begin(c); };
  go.onclick = done; o.close = done; // le monde peut refermer le volet (un danger approche : main.js)
  paint(false);
}

// Nouvelle partie : l'île naît tout de suite (héros provisoire), le noir se lève, puis le volet de création glisse sur le monde.
async function creation(root, o, hero) {
  root.classList.add('sub');
  const ld = h('div', 'ld', root); h('span', '', ld, 'Le monde s\'éveille…');
  await frame(); await frame();
  try {
    await o.start('new', cleanHero(hero, o.salt));
    const t0 = performance.now(); for (let i = 0; i < 10 && performance.now() - t0 < 4000; i++) await frame(); // quelques images : le terrain et les gens arrivent
    ld.remove(); root.classList.add('live'); panel(root, o, hero);
  } catch (e) { fail(root, ld, e); }
}

async function launch(root, o, mode, hero) { // reprise (ou départ direct) : le monde se charge, puis le noir se lève
  root.classList.add('sub');
  const ld = h('div', 'ld', root); h('b', '', ld, 'Enchantia'); const txt = h('span', '', ld, mode === 'new' ? 'Le monde s\'éveille…' : 'Retour sur vos pas…'), bar = h('i', '', ld);
  await frame(); await frame();
  try {
    await o.start(mode, hero);
    txt.textContent = 'Chargement de la carte…'; bar.style.setProperty('--p', '55%');
    const t0 = performance.now(); for (let i = 0; i < 24 && performance.now() - t0 < 6000; i++) { await frame(); bar.style.setProperty('--p', 55 + i * 2 + '%'); }
    bar.style.setProperty('--p', '100%'); root.classList.add('out'); setTimeout(() => root.remove(), 650);
    if (mode === 'new' && o.begin) o.begin(hero);
  } catch (e) { fail(root, ld, e); }
}

export function openTitle(root, opts) { // opts : { resume (sauvegarde présente), start(mode, hero) -> Promise, restyle(hero), begin(hero) }
  const o = { resume: !!opts.resume, start: opts.start, restyle: opts.restyle, begin: opts.begin, close: null, salt: (Date.now() >>> 0) % 9973 }, $ = (id) => root.querySelector('#' + id);
  if (!document.getElementById('nc-css')) { const st = h('style', '', document.head, CSS); st.id = 'nc-css'; }
  const hero = { name: '', sex: 0, skin: 1, hair: 'short', hairCol: 1, beard: 'short', origin: o.salt % 16, temper: (o.salt >> 4) % 16 };
  if (root.querySelector('h1') && !root.querySelector('.hail')) root.insertBefore(h('div', 'hail', null, 'Bienvenue sur'), root.querySelector('h1'));
  if ($('choices')) $('choices').hidden = false;
  if (opts.stale && $('choices') && !root.querySelector('.stale')) h('small', 'stale', $('choices'), 'Ta partie d\'avant ne peut pas être reprise : les bourgs naissent désormais du pays, jamais deux fois les mêmes.').style.cssText = 'text-align:center;opacity:.7;font-size:12px;max-width:260px'; // sauvegarde d'une autre version (save.js loadLocalTlv.stale)
  if ($('resume')) { $('resume').disabled = !o.resume; $('resume').onclick = (e) => { e.stopPropagation(); launch(root, o, 'resume', null); }; }
  if ($('create')) $('create').onclick = (e) => { e.stopPropagation(); creation(root, o, hero); };
  return o;
}
openTitle.create = creation; openTitle.launch = launch;
