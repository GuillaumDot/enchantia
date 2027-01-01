// www/src/ui_dream.js — La création, en rêve. Le héros flotte dans la brume (gfx_dream.js) et l'on y façonne ce que l'on touche : sexe, peau,
// cheveux, barbe et leur couleur, caractère ; rien d'autre (Guigui, 01/01). Tout le monde s'éveille vagabond ; le lieu, la saison, l'heure, le
// passé, les proches, la voix, la taille sont tirés au sort par le rêve (dream_core.dreamOf). Puis la chute, et le son du réel dans le noir.
//   dreamHero(root, o, hero) ; o = { dream (openDream), salt, resume, stale, back(), bear(fiche) -> monde en route,
//   begin(fiche, monde), join(fiche, code, dire), friend, code } ; #begin (invisible, outils) : s'éveiller tout de suite, sans rêve : le départ tiré par la graine, comme avant ;
//   el.fate (outils) : y poser life, season, hour pour regarder un réveil précis (tools/pw/debut.mjs --kind) ; le jeu, lui, n'y écrit jamais.
// En ligne : même rêve, même fiche, même loi (dream_core, hero_start.cleanHero). o.join (netPlay.knock, PR 242) montre « Seul / Chez un ami »
// et, au bout du rêve, demande le code de l'île à la place de la chute ; o.friend : ouvert d'emblée chez un ami ; o.code : le dernier code.
import { HERO_OPTS, cleanHero, heroExt, randomName } from './hero_start.js';
import { TEMPERS } from './hero_traits.js';
import { dreamOf, dreamFace, lifeOf } from './dream_core.js';
import { playUi } from './audio.js';
import { DREAM_CSS } from './ui_dream_css.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const hex = (c) => '#' + c.toString(16).padStart(6, '0'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SAY = { new: 'Touche-le pour le façonner. Le réveil, lui, ne se choisit pas.', resume: 'Ce rêve effacera la partie gardée.', stale: 'Ta partie d\'avant vient d\'une autre version du jeu : elle ne peut pas être reprise.', net: 'Tu t\'éveilleras en vagabond sur l\'île d\'un ami, sous les lois de ses habitants. Ta partie reste chez toi.', door: 'Une autre île sort de la brume. Quel est son nom ?' };
// Sur le corps, tout ce qui se choisit : [clé, nom, os, écart du mot (px), cadrage].
const SPOTS = [['hair', 'Cheveux', 'Head', -118, -26, 'head'], ['skin', 'Peau', 'Head', -132, 24, 'head'], ['beard', 'Barbe', 'Head', 118, -22, 'head'], ['sex', 'Sexe', 'Chest', -122, 42, 'body'], ['temper', 'Caractère', 'Chest', 128, 42, 'body']];

export function dreamHero(root, o, hero) {
  if (!document.getElementById('dr-css')) h('style', '', document.head, DREAM_CSS).id = 'dr-css';
  let plain = cleanHero(hero, o.salt); Object.assign(hero, dreamFace(o.salt)); hero.temper = dreamOf(hero, o.salt).temper; // un inconnu flotte là, déjà entier ; plain : la fiche des outils
  const D = o.dream, el = h('div', 'dr', root), top = h('div', 'dr-top', el), line = h('p', 'dr-line', el), stage = h('div', 'dr-stage', el), foot = h('div', 'dr-foot', el); let spots = [], raf = 0, over = false, net = !!(o.join && o.friend);
  el.fate = hero.fate = { salt: o.salt }; const base = o.stale ? SAY.stale : o.resume ? SAY.resume : SAY.new, say = (t) => { if (line.textContent === t) return; line.textContent = t; line.classList.remove('in'); void line.offsetWidth; line.classList.add('in'); };
  const body = () => { const c = cleanHero(hero, o.salt); return D.hero({ entityId: 1, bitFlags: 2 | 1, faction: 0, primaryDisc: 0, bodyFat: 78, bodyFitness: 104, ageLife: 3, level: 1 }, { ...heroExt(c), nosac: 1, age: 22, gear: { weapon: 'fists', armor: null } }); };
  const tidy = () => { stage.replaceChildren(); foot.replaceChildren(); top.replaceChildren(); spots = []; };

  // Doigt : glisser le tourne ; un toucher sur le corps ouvre le point le plus proche.
  let x0 = 0, y0 = 0, far = 0;
  el.addEventListener('pointerdown', (e) => { if (e.target !== el && e.target !== stage) return; x0 = e.clientX; y0 = e.clientY; far = 0; D.drag = x0; });
  el.addEventListener('pointermove', (e) => { if (D.drag == null) return; const dx = e.clientX - D.drag; D.drag = e.clientX; far += Math.abs(dx); D.yaw += dx * 0.012; D.spin = dx * 0.5; });
  const up = () => { if (D.drag == null) return; D.drag = null; if (far > 8 || !spots.length) return; let b = null, bd = 70; for (const s of spots) { const p = s.at; if (!p) continue; const d = Math.hypot(p[0] - x0, p[1] - y0); if (d < bd) { bd = d; b = s; } } if (b) b.open(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { D.drag = null; });
  const follow = () => { if (!el.isConnected) return; raf = requestAnimationFrame(follow); for (const s of spots) { const p = s.at = D.at(s.bone); s.b.classList.toggle('off', !p); if (!p) continue; const w = innerWidth, x = Math.max(200, Math.min(w - 200, p[0] + s.dx)), y = Math.max(90, Math.min(innerHeight - 92, p[1] + s.dy)), dx = p[0] - x, dy = p[1] - y; s.b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; s.i.style.cssText = `width:${Math.max(0, Math.hypot(dx, dy) - 34).toFixed(1)}px;transform:rotate(${Math.atan2(dy, dx).toFixed(3)}rad) translateX(30px)`; } };

  // Ce qu'on peut répondre à chaque question : [valeur, mot, couleur, ligne].
  function answers(k) {
    const o = HERO_OPTS[k]; if (k === 'skin' || k === 'hairCol') return o.map((c, i) => [i, (k === 'skin' ? 'Peau ' : 'Teinte ') + (i + 1), c]);
    if (k === 'sex') return HERO_OPTS.body.map((t, i) => [i, t]); if (k === 'temper') return TEMPERS.map((t, i) => [i, t.fr, null, t.line]); return o.map((x) => [x[0], x[1]]);
  }
  function set(k, v) {
    plain = null; hero[k] = v; if (k === 'sex' && v) hero.beard = 'none'; if (k !== 'temper') body(); playUi('ui_tap', 0.4); paint();
  }
  let strip = null, open = '', marks = [];
  const paint = () => { for (const m of marks) m(); };
  function ask(k, look) { // la bande du bas : les réponses, en mots ou en teintes
    open = k; strip.replaceChildren(); strip.scrollLeft = 0; marks = marks.filter((m) => m.keep); if (look) D.look(look);
    for (const q of k === 'hair' || k === 'beard' ? [k, 'hairCol'] : [k]) for (const [v, t, c, l] of answers(q)) {
      const b = h('button', c != null ? 'dr-sw' : 'dr-a', strip, c != null ? null : t); b.dataset.k = q; b.dataset.v = v; if (c != null) { b.style.setProperty('--c', hex(c)); b.setAttribute('aria-label', t); }
      b.onclick = () => { set(q, v); if (l) say(l); }; marks.push(() => b.classList.toggle('on', hero[q] === v));
    }
    say(k === 'temper' ? TEMPERS[hero.temper].line : net ? SAY.net : base); paint(); const on = strip.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  function shape() { // le seul écran du rêve : le corps au centre, ce qui se choisit autour
    tidy(); marks = []; el.dataset.step = 'shape'; const keep = (f) => { f.keep = 1; marks.push(f); return f; };
    if (o.join) { const box = h('div', 'dr-nets', top), L = [['Seul', false], ['Chez un ami', true]].map(([t, v]) => { const b = h('button', 'dr-net', box, t); b.id = v ? 'dr-net' : 'dr-solo'; b.onclick = () => { net = v; say(v ? SAY.net : base); on(); }; return [b, v]; }), on = () => L.forEach(([b, v]) => b.classList.toggle('on', net === v)); on(); }
    const name = h('input', 'dr-name', top), dice = h('button', 'dr-dice', top, '⚄'); Object.assign(name, { type: 'text', maxLength: 16, value: hero.name, placeholder: 'Ton nom', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' }); name.setAttribute('autocapitalize', 'words'); name.setAttribute('aria-label', 'Nom'); dice.setAttribute('aria-label', 'Nom au hasard');
    name.oninput = () => { hero.name = name.value; }; name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); }; let dn = 0; dice.onclick = () => { hero.name = name.value = randomName(hero.sex, o.salt + ++dn); };
    if (o.resume) h('button', 'dr-skip', top, 'Retour').onclick = () => o.back(); // la partie gardée est intacte : rien n'a été écrit
    for (const [k, t, bone, dx, dy, look] of SPOTS) { const b = h('button', 'dr-s', stage, t), i = h('i', '', b), s = { bone, dx, dy, b, i, open: () => ask(k, look) }; b.dataset.s = k; b.onclick = s.open; spots.push(s); keep(() => { b.classList.toggle('on', open === k); b.hidden = k === 'beard' && !!hero.sex; }); }
    strip = h('div', 'dr-strip', foot); const go = h('button', 'dr-go', foot, 'S\'éveiller'), t0 = performance.now(); go.onclick = (e) => { if (e.isTrusted && performance.now() - t0 < 600) return; fall(); }; ask('hair', 'body');
  }
  async function fall() { // le vrai monde perce : il tombe, tout noircit, un son, et l'on devine où l'on est (le lieu trouvé : toutes les graines n'ont pas une vieille mine)
    if (over) return; const c = cleanHero(dreamOf(hero, o.salt), o.salt); if (net) return door(c); over = true; const born = o.bear && o.bear(c); tidy(); say(''); el.dataset.step = 'fall'; const there = born && Promise.resolve(born).then((w) => lifeOf(w && w.start && w.start.kind), () => null);
    if (o.fell) o.fell(); el.classList.add('dark'); await D.fall(); const L = (there && await Promise.race([there, wait(4000)])) || lifeOf(c.fate.life); leave(); playUi(L.cue[0], L.cue[1]); say(L.line); await wait(1700); if (o.begin) o.begin(c, born);
  }
  function door(c) { // LINK(online_play) : la fiche est faite, l'autre monde l'attend ; netPlay.knock cherche l'île, puis la page se recharge sur elle
    tidy(); el.dataset.step = 'door'; D.look('body'); say(SAY.door); const code = h('input', 'dr-name dr-code', foot), go = h('button', 'dr-go', foot, 'Frapper');
    Object.assign(code, { id: 'dr-code', type: 'text', maxLength: 6, value: o.code || '', placeholder: 'Code', autocomplete: 'off', spellcheck: false, enterKeyHint: 'go' }); code.setAttribute('autocapitalize', 'characters'); code.setAttribute('aria-label', 'Code de l\'île');
    go.onclick = () => o.join(c, code.value, say); code.onkeydown = (e) => { if (e.key === 'Enter') go.onclick(); }; h('button', 'dr-skip', top, 'Retour').onclick = () => shape();
  }
  const leave = () => { cancelAnimationFrame(raf); D.stop(); };
  const quick = h('button', '', el, ''); quick.id = 'begin'; quick.hidden = true; quick.onclick = () => { if (over) return; over = true; delete hero.fate; leave(); if (o.begin) o.begin(plain || cleanHero(hero, o.salt)); };
  shape(); body(); follow();
  return el;
}
