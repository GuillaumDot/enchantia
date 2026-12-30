// www/src/ui_newhero.js — L'encart de création : une petite plaque sombre à droite, posée sur le monde qui vit déjà. Sommaire et tout d'un
// regard : le visage (le vrai modèle, photographié à chaque choix : o.face), le nom, le sexe, la peau, les cheveux, la barbe, l'origine
// (16), le tempérament (16), seul ou chez un ami. Une seule ligne d'explication, celle du dernier choix touché. « Commencer » l'ôte
// d'un coup, sans transition : le personnage entre par le bas de l'image (intro.js).
//   newHero(root, o, hero) ; o = { resume, stale, salt, restyle(fiche), face() -> URL, begin(fiche), back(), join(fiche, code, dire), friend, code } ; o.close = valider (danger).
import { HERO_OPTS, cleanHero, randomName } from './hero_start.js';
import { ORIGINS, TEMPERS } from './hero_traits.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const SAY = { new: 'Sans toit, sans sac, quelques pièces de cuivre.', resume: 'Commencer remplacera la partie gardée.', stale: 'Ta partie d\'avant vient d\'une autre version du jeu : elle ne peut pas être reprise.', net: 'Tu débarques en vagabond sur l\'île d\'un ami, sous les lois de ses habitants. Ta partie reste chez toi.' };
const CSS = `.nh{position:absolute;top:0;bottom:0;right:0;width:min(46%,364px);margin:calc(6px + var(--sat)) calc(8px + var(--sar)) calc(6px + var(--sab)) 0;padding:8px 10px;display:flex;flex-direction:column;gap:5px;pointer-events:auto;text-shadow:none!important;
color:#b9ab8c;background:linear-gradient(180deg,rgba(13,10,9,.9),rgba(6,5,5,.93));border:1px solid #3a2c1e;box-shadow:inset 0 0 0 1px #000,inset 0 0 26px #000,0 0 30px rgba(0,0,0,.6)}
.nh button{border-image:none;border:1px solid #3a2c1e;border-radius:2px;background:rgba(0,0,0,.35);box-shadow:none;color:#b9ab8c;padding:0;min-height:30px;font-size:13px;letter-spacing:.02em}
.nh button.on{color:#f0d9a8;border-color:#8a6a42;background:rgba(74,40,20,.45)}.nh button:disabled,.nh button.no{opacity:.32}
.nh-top{display:grid;grid-template-columns:74px 1fr;gap:8px}.nh-face{width:74px;height:74px;border:1px solid #3a2c1e;background:radial-gradient(circle at 50% 35%,#241a13,#060505);object-fit:cover}
.nh-id{display:flex;flex-direction:column;gap:6px;min-width:0}.nh-id>div{display:grid;grid-template-columns:1fr 38px;gap:5px}.nh-id>div+div{grid-template-columns:1fr 1fr}
.nh-name{min-width:0;font:16px Georgia,serif;color:#e6d8bc;background:rgba(0,0,0,.5);border:1px solid #3a2c1e;border-radius:2px;padding:4px 8px;height:34px;-webkit-user-select:text;user-select:text;touch-action:manipulation}.nh .nh-code{width:84px;flex:none;margin-left:4px;height:28px;font-size:15px;letter-spacing:.14em;text-transform:uppercase}.nh-code[hidden]{display:none}.nh-name:focus{outline:none;border-color:#8a6a42}
.nh-rows{flex:1;min-height:0;overflow-y:auto;touch-action:pan-y;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;justify-content:space-evenly;gap:3px}
.nh-row{display:grid;grid-template-columns:64px minmax(0,1fr);align-items:center}.nh-row>div{display:flex;justify-content:space-between}.nh-row span,.nh-two span{font-variant:small-caps;letter-spacing:.05em;font-size:12px;color:#83775f}
.nh .nh-sw{width:28px;min-width:0;min-height:30px;border:0;background:radial-gradient(circle,var(--c) 0 9.5px,#000 10px 11px,transparent 11.5px)}.nh .nh-sw.on{background:radial-gradient(circle,var(--c) 0 9.5px,#000 10px 11px,#c9a05c 11.5px 13px,transparent 13.5px)}
.nh-two{display:grid;grid-template-columns:1fr 1fr;gap:3px 8px}.nh-pick{display:grid;grid-template-columns:30px 1fr 30px;align-items:center}.nh-two span{grid-column:1/4;line-height:1.1}.nh-pick b{font-weight:normal;font-size:12.5px;line-height:1.1;color:#d8c49a;text-align:center}
.nh-row .nh-n{flex:1;margin-left:4px;min-height:28px}.nh-foot{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center}.nh-foot small{font-size:11px;line-height:1.2;color:#83775f}
.nh .nh-go{min-height:42px;padding:0 14px;font-size:16px;color:#f0d9a8;border-color:#7a2a1c;background:linear-gradient(180deg,rgba(94,26,18,.75),rgba(38,10,8,.85))}.nh .nh-back{min-height:42px;padding:0 10px}.nh-back[hidden]{display:none}`;

export function newHero(root, o, hero) {
  if (!document.getElementById('nh-css')) h('style', '', document.head, CSS).id = 'nh-css';
  const el = h('div', 'nh', root), top = h('div', 'nh-top', el), face = h('img', 'nh-face', top), id = h('div', 'nh-id', top), who = h('div', '', id), sexes = h('div', '', id), rows = h('div', 'nh-rows', el), sets = [], say = (t) => { line.textContent = t; };
  face.alt = ''; const name = h('input', 'nh-name', who), dice = h('button', '', who, '⚄'); let live = 0;
  Object.assign(name, { type: 'text', maxLength: 16, value: hero.name, placeholder: 'Ton nom', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' }); name.setAttribute('autocapitalize', 'words'); name.setAttribute('aria-label', 'Nom'); dice.setAttribute('aria-label', 'Nom au hasard');
  const snap = () => { if (!el.isConnected) return clearInterval(live); const u = o.face && o.face(); if (u) face.src = u; }; // le visage respire : une photo toutes les 1,2 s, et une dès qu'il change
  const choose = (field, val, txt) => { hero[field] = val; say(txt || base); paint(true); };
  const radio = (b, field, val) => { b.onclick = () => choose(field, val); sets.push(() => b.classList.toggle('on', hero[field] === val)); return b; };
  const row = (label) => { const r = h('div', 'nh-row', rows); h('span', '', r, label); return h('div', '', r); };
  const swatches = (label, list, field) => { const box = row(label); list.forEach((c, i) => { const b = radio(h('button', 'nh-sw', box), field, i); b.style.setProperty('--c', hex(c)); b.setAttribute('aria-label', label + ' ' + (i + 1)); }); };
  const wheel = (box, label, list, field) => { // un choix à la fois, ‹ › pour tourner
    const w = h('div', 'nh-pick', box); h('span', '', w, label);
    const val = (i) => (Array.isArray(list[i]) ? list[i][0] : i), n = list.length, at = () => Math.max(0, list.findIndex((it, i) => val(i) === hero[field])), go = (d) => { const i = (at() + d + n) % n; choose(field, val(i), list[i].line); };
    const prev = h('button', '', w, '‹'), lab = h('b', '', w), next = h('button', '', w, '›'); prev.onclick = () => go(-1); next.onclick = () => go(1);
    prev.setAttribute('aria-label', label + ' : précédent'); next.setAttribute('aria-label', label + ' : suivant'); next.dataset.k = field;
    sets.push(() => { const it = list[at()]; lab.textContent = Array.isArray(it) ? it[1] : it.fr; prev.disabled = next.disabled = field === 'beard' && !!hero.sex; });
  };
  HERO_OPTS.body.forEach((t, i) => radio(h('button', '', sexes, t), 'sex', i));
  swatches('Peau', HERO_OPTS.skin, 'skin');
  const looks = h('div', 'nh-two', rows); wheel(looks, 'Cheveux', HERO_OPTS.hair, 'hair'); wheel(looks, 'Barbe', HERO_OPTS.beard, 'beard');
  swatches('Teinte', HERO_OPTS.hairCol, 'hairCol');
  const past = h('div', 'nh-two', rows); wheel(past, 'Origine', ORIGINS, 'origin'); wheel(past, 'Tempérament', TEMPERS, 'temper');
  const mode = row('Jouer'); let net = !!o.friend; [['Seul', false], ['Chez un ami', true]].forEach(([t, v]) => { const b = h('button', 'nh-n', mode, t); b.id = v ? 'nh-net' : 'nh-solo'; b.onclick = () => { net = v; say(v ? SAY.net : base); paint(false); if (v) code.focus(); }; sets.push(() => b.classList.toggle('on', net === v)); });
  const code = h('input', 'nh-name nh-code', mode); Object.assign(code, { id: 'nh-code', type: 'text', maxLength: 6, value: o.code || '', placeholder: 'Code', autocomplete: 'off', spellcheck: false, enterKeyHint: 'go' }); code.setAttribute('autocapitalize', 'characters'); code.setAttribute('aria-label', 'Code de l\'île'); sets.push(() => { code.hidden = !net; }); code.onkeydown = (e) => { if (e.key === 'Enter') done(); };
  const foot = h('div', 'nh-foot', el), back = h('button', 'nh-back', foot, 'Retour'), base = o.stale ? SAY.stale : o.resume ? SAY.resume : SAY.new, line = h('small', '', foot, base), go = h('button', 'nh-go', foot, 'Commencer');
  go.id = 'begin'; back.hidden = !o.resume; back.onclick = () => o.back(); // la partie gardée est intacte : rien n'a été écrit
  function paint(model) {
    if (hero.sex) hero.beard = 'none';
    for (const f of sets) f();
    if (model && o.restyle) { o.restyle(cleanHero(hero, o.salt)); setTimeout(snap, 60); }
  }
  name.oninput = () => { hero.name = name.value; }; name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
  dice.onclick = () => { o.salt = (o.salt + 1) >>> 0; hero.name = name.value = randomName(hero.sex, o.salt); };
  const done = () => { if (!el.isConnected) return; if (net) { if (o.join) o.join(cleanHero(hero, o.salt), code.value, say); return; } el.remove(); if (o.begin) o.begin(cleanHero(hero, o.salt)); }; // chez un ami : la même fiche, la même création, l'autre monde
  go.onclick = done; o.close = done;
  if (net) say(SAY.net); paint(false); live = setInterval(snap, 1200); snap();
  return el;
}
