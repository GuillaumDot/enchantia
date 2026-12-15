// www/src/ui_create.js — Avant le jeu : écran titre noir (« Enchantia », Nouvelle partie / Continuer), création du personnage
// (nom, corps, teint, cheveux, barbe ; aperçu 3D qui tourne au doigt, même modèle qu'en jeu), puis écran de chargement de la carte.
// Tout se joue au pouce, en paysage. Le rendu d'aperçu est détruit avant le lancement (un seul contexte WebGL en jeu).
import * as THREE from '../vendor/three.module.min.js';
import { buildEntityMesh } from './anim3d.js';
import { upgradeHuman } from './human_anim.js';
import { HERO_OPTS, cleanHero, heroExt, randomName } from './hero_start.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const hex = (c) => '#' + c.toString(16).padStart(6, '0'), frame = () => new Promise((r) => requestAnimationFrame(() => r()));
const CSS = `#welcome h1{font-size:clamp(40px,9vw,68px);letter-spacing:.2em;margin-right:-.2em}#welcome::after{display:none}
#choices{flex-direction:column;gap:10px;min-width:220px}#choices button{font-size:17px;min-height:48px}#choices button:disabled{opacity:.35}
#welcome.sub h1,#welcome.sub #choices,#welcome.sub #ver{display:none}
#welcome>.nc{position:absolute;inset:0;display:grid;grid-template-columns:minmax(150px,30%) 1fr;grid-template-rows:minmax(0,1fr);gap:10px;padding:calc(8px + var(--sat)) calc(12px + var(--sar)) calc(8px + var(--sab)) calc(12px + var(--sal));text-shadow:none!important}
.nc-view{position:relative;border:1px solid var(--enc-border);border-radius:8px;overflow:hidden;background:radial-gradient(ellipse at 50% 78%,#2a2119 0%,#0b0a0d 70%)}
.nc-view canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
.nc-view small{position:absolute;left:0;right:0;bottom:5px;text-align:center;color:var(--enc-dim);font-size:11px;pointer-events:none}
.nc-who{position:absolute;left:0;right:0;top:7px;text-align:center;font-variant:small-caps;letter-spacing:.1em;font-size:17px;color:#f0d9a8;pointer-events:none}.nc-who i{display:block;font-style:normal;font-size:11px;color:var(--enc-dim)}
.nc-form{display:flex;flex-direction:column;min-height:0;gap:6px}.nc-rows{flex:1;min-height:0;overflow-y:auto;touch-action:pan-y;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:5px;padding-right:4px;justify-content:center}
.nc-row{display:grid;grid-template-columns:66px 1fr;align-items:center;gap:8px}.nc-row>span{color:var(--enc-dim);font-variant:small-caps;letter-spacing:.06em}
.nc-row>div{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.nc-name{flex:1;min-width:0;font:16px Georgia,serif;color:var(--enc-text);background:#15110f;border:1px solid var(--enc-border);border-radius:6px;padding:9px 10px;min-height:44px;-webkit-user-select:text;user-select:text;touch-action:manipulation}
.nc-name:focus{outline:none;border-color:var(--enc-accent)}
.nc-row button{min-height:36px;padding:4px 9px;font-size:13px}.nc-row button.on{border-color:var(--enc-accent);color:#f6dfae;box-shadow:inset 0 0 0 1px var(--enc-accent),0 0 10px rgba(201,135,58,.35)}
.nc-row button:disabled{opacity:.3}
.nc-sw{width:36px;min-width:36px;padding:0!important;border-radius:50%!important;border-image:none!important;border:2px solid #000!important;background:var(--c)!important}.nc-sw.on{border-color:#f0d9a8!important;box-shadow:0 0 0 2px var(--enc-accent)!important}
.nc-foot{display:flex;gap:10px;align-items:center}.nc-foot small{flex:1;color:var(--enc-dim);font-size:11px;line-height:1.25}.nc-go{font-size:16px;min-height:48px;border-color:var(--enc-accent)}
#welcome>.ld{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#000}.ld b{font-weight:normal;font-variant:small-caps;letter-spacing:.2em;font-size:34px;text-shadow:0 0 18px rgba(201,135,58,.35)}
.ld span{color:var(--enc-dim)}.ld em{color:#f0b0a0;font-style:normal;max-width:80%;text-align:center}.ld i{display:block;width:min(300px,60vw);height:4px;border-radius:2px;background:#1c1714;overflow:hidden}
.ld i::after{content:'';display:block;height:100%;width:var(--p,8%);background:var(--enc-accent);transition:width .5s}#welcome.out{opacity:0;transition:opacity .6s}`;

let P = null; // aperçu : { renderer, scene, cam, pivot, mesh, raf, yaw, drag }
function preview(box) {
  try {
    const canvas = h('canvas', '', box), renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setClearColor(0, 0);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 0.7, 0.1, 30), pivot = new THREE.Group();
    const key = new THREE.DirectionalLight(0xffd9a8, 3.2); key.position.set(-2, 3, 4);
    const rim = new THREE.DirectionalLight(0x9fb8ff, 1.6); rim.position.set(2.5, 2, -3);
    scene.add(new THREE.HemisphereLight(0xfff0d8, 0x2a2018, 1.3), key, rim, pivot);
    P = { renderer, scene, cam, pivot, mesh: null, raf: 0, last: 0, yaw: -0.4, drag: null };
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); P.drag = e.clientX; });
    canvas.addEventListener('pointermove', (e) => { if (P && P.drag != null) { P.yaw += (e.clientX - P.drag) * 0.015; P.drag = e.clientX; } });
    const up = () => { if (P) P.drag = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    P.raf = requestAnimationFrame(loop);
  } catch (e) { P = null; }
}
function loop(t) {
  if (!P) return;
  const c = P.renderer.domElement, dt = Math.min(0.05, P.last ? (t - P.last) / 1000 : 0.016), w = c.clientWidth | 0, ht = c.clientHeight | 0, pr = P.renderer.getPixelRatio(); P.last = t;
  if (w > 0 && ht > 0 && (c.width !== Math.round(w * pr) || c.height !== Math.round(ht * pr))) { P.renderer.setSize(w, ht, false); P.cam.aspect = w / ht; P.cam.updateProjectionMatrix(); }
  P.cam.position.set(0, 1.08, 5.1); P.cam.lookAt(0, 0.96, 0);
  if (P.drag == null) P.yaw += (Math.sin(t / 2600) * 0.4 - 0.3 - P.yaw) * Math.min(1, dt * 0.6);
  P.pivot.rotation.y = P.yaw;
  if (P.mesh) try { const u = P.mesh.userData; if (u.tick) u.tick(dt, P.mesh); P.mesh.position.set(0, 0, 0); } catch (e) { /* pose figée */ }
  P.renderer.render(P.scene, P.cam);
  P.raf = requestAnimationFrame(loop);
}
function dress(hero) { // même chemin que le héros en jeu : npc_look lit ext.look / ext.sex, sans armure = hardes
  if (!P) return;
  if (P.mesh) P.pivot.remove(P.mesh);
  const m = buildEntityMesh({ entityId: 1, bitFlags: 2, faction: 0, level: 1, ageLife: 3, bodyFat: 88, bodyFitness: 104 }, { beast: false, ext: { ...heroExt(hero), gear: { weapon: 'dagger_bronze', armor: null } } });
  m.userData.auto = false; P.mesh = m; P.pivot.add(m);
  upgradeHuman(m).then((ok) => { if (ok && m.userData.rig) m.userData.rig.play(m, 'idle'); }).catch(() => {});
}
function closePreview() { if (!P) return; cancelAnimationFrame(P.raf); try { P.renderer.dispose(); P.renderer.forceContextLoss(); } catch (e) { /* déjà perdu */ } P = null; }

function row(rows, label) { const r = h('div', 'nc-row', rows); h('span', '', r, label); return h('div', '', r); }

function creation(root, o, hero) {
  root.classList.add('sub');
  const cr = h('div', 'nc', root), view = h('div', 'nc-view', cr), who = h('div', 'nc-who', view), form = h('div', 'nc-form', cr), rows = h('div', 'nc-rows', form);
  preview(view); h('small', '', view, P ? '⟲ glisser pour tourner' : '');
  const nameBox = row(rows, 'Nom'), name = h('input', 'nc-name', nameBox), dice = h('button', '', nameBox, '⚄');
  Object.assign(name, { type: 'text', maxLength: 16, value: hero.name, placeholder: 'Votre nom', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' }); name.setAttribute('autocapitalize', 'words');
  dice.setAttribute('aria-label', 'Nom au hasard');
  const sets = [];
  const group = (label, list, field, sw) => {
    const box = row(rows, label), btns = list.map((it, i) => {
      const val = sw || typeof it === 'string' ? i : it[0], b = h('button', sw ? 'nc-sw' : '', box, sw ? null : typeof it === 'string' ? it : it[1]);
      if (sw) { b.style.setProperty('--c', hex(it)); b.setAttribute('aria-label', label + ' ' + (i + 1)); }
      b.onclick = () => { hero[field] = val; paint(true); };
      return [b, val];
    });
    sets.push(() => { for (const [b, v] of btns) { b.classList.toggle('on', hero[field] === v); if (field === 'beard') b.disabled = !!hero.sex; } });
  };
  group('Corps', HERO_OPTS.body, 'sex'); group('Teint', HERO_OPTS.skin, 'skin', 1); group('Cheveux', HERO_OPTS.hair, 'hair');
  group('Couleur', HERO_OPTS.hairCol, 'hairCol', 1); group('Barbe', HERO_OPTS.beard, 'beard');
  function paint(model) {
    if (hero.sex) hero.beard = 'none';
    for (const f of sets) f();
    who.textContent = cleanHero(hero, o.salt).name; h('i', '', who, 'Vagabond');
    if (model) dress(hero);
  }
  name.oninput = () => { hero.name = name.value; paint(false); };
  name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
  dice.onclick = () => { o.salt = (o.salt + 1) >>> 0; hero.name = name.value = randomName(hero.sex, o.salt); paint(false); };
  const foot = h('div', 'nc-foot', form), back = h('button', '', foot, 'Retour');
  h('small', '', foot, o.resume ? 'Commencer remplacera la partie sauvegardée.' : 'Vous débutez vagabond, sans toit ni sou.');
  const go = h('button', 'nc-go', foot, 'Commencer'); go.id = 'begin';
  back.onclick = () => { closePreview(); cr.remove(); root.classList.remove('sub'); };
  go.onclick = () => { const c = cleanHero(hero, o.salt); closePreview(); cr.remove(); launch(root, o, 'new', c); };
  paint(true);
}

async function launch(root, o, mode, hero) { // chargement : le monde se crée (bloquant), puis quelques images pour laisser venir le terrain
  root.classList.add('sub');
  const ld = h('div', 'ld', root); h('b', '', ld, 'Enchantia'); const txt = h('span', '', ld, mode === 'new' ? 'Le monde s\'éveille…' : 'Retour sur vos pas…'), bar = h('i', '', ld);
  await frame(); await frame();
  try {
    await o.start(mode, hero);
    txt.textContent = 'Chargement de la carte…'; bar.style.setProperty('--p', '55%');
    const t0 = performance.now(); for (let i = 0; i < 24 && performance.now() - t0 < 6000; i++) { await frame(); bar.style.setProperty('--p', 55 + i * 2 + '%'); }
    bar.style.setProperty('--p', '100%'); root.classList.add('out'); setTimeout(() => root.remove(), 650);
  } catch (e) {
    txt.textContent = 'Le monde n\'a pas pu être chargé.'; h('em', '', ld, String((e && e.message) || e).slice(0, 120));
    const b = h('button', '', ld, 'Retour'); b.onclick = () => location.reload();
    console.error(e);
  }
}

export function openTitle(root, opts) { // opts : { resume (sauvegarde présente), start(mode, hero) -> Promise }
  const o = { resume: !!opts.resume, start: opts.start, salt: (Date.now() >>> 0) % 9973 }, $ = (id) => root.querySelector('#' + id);
  if (!document.getElementById('nc-css')) { const st = h('style', '', document.head, CSS); st.id = 'nc-css'; }
  const hero = { name: '', sex: 0, skin: 1, hair: 'short', hairCol: 1, beard: 'short' };
  if ($('choices')) $('choices').hidden = false;
  if ($('resume')) { $('resume').disabled = !o.resume; $('resume').onclick = (e) => { e.stopPropagation(); launch(root, o, 'resume', null); }; }
  if ($('create')) $('create').onclick = (e) => { e.stopPropagation(); creation(root, o, hero); };
  return o;
}
openTitle.create = creation; openTitle.launch = launch;
