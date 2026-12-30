// www/src/ui_system.js — Fenêtre « Système » (Réglages, Sauvegarde, Diagnostic), fenêtre « Compagnons » (fiche miroir), et
// application des réglages d'expérience : lecture du monde (Diorama : rien ne flotte à l'écran ; Guidé : marqueurs, flèches et
// mini-carte), son du jeu (coupé : la musique du téléphone continue seule), vibrations, micro-indices. Export .enc par la feuille
// de partage du téléphone (Fichiers, AirDrop, Messages), import sans filtre de type (iOS grise les extensions qu'il ne connaît pas).
import { QUALITY_TIERS, MATH_CAPS } from './data_world.js';
import { stepPerf } from './gfx_perf.js';
import { unlock } from './audio.js';
import { hapticTap } from './native_bridge.js';
import { mates } from './squad.js'; import { getNpc } from './state.js'; import { mateLabel, gearPick, sackBox } from './ui_mate_gear.js';
import { renderSheet } from './ui_sheet.js';
import { PHYS } from './phys_body.js'; import { savePrefs } from './prefs.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
export const AIDS = Object.freeze(['Diorama', 'Guidé']);

// Réglages -> jeu. À appeler au lancement et à chaque changement. Sans DOM (tests) : ne fait que les réglages moteur.
export function applySettings(app) {
  const st = app.state.settings, diorama = (st.aids | 0) !== 1, hud = app.hud;
  PHYS.on = st.body !== 0; // corps des personnages : physique (maquette, par défaut) ou clips seuls (phys_rig.js)
  unlock.sound(st.sound !== false); unlock.surround(st.surround !== false); unlock.music(st.music !== false); hapticTap.enable(st.haptic !== false);
  if (typeof document === 'undefined') return diorama;
  document.body.classList.toggle('diorama', diorama);
  if (hud && hud.postureBtn) { // pouce gauche : posture et ordres, dans les deux lectures (le pouce droit ne garde que les gestes, ui_thumb)
    hud.compact = diorama;
    const left = hud.left || (hud.left = h('div', 'hud-left', hud.root));
    for (const b of [hud.orderBtn, hud.postureBtn]) left.appendChild(b);
  }
  return diorama;
}

async function shareSave(app, say) { // fichier .enc : feuille de partage si le téléphone la propose, sinon téléchargement
  try {
    const bytes = await app.exportSave(), name = `enchantia-jour-${app.state.day}.enc`, file = new File([bytes], name, { type: 'application/octet-stream' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Sauvegarde' }); return say(`Sauvegarde partagée (${(bytes.length / 1024).toFixed(1)} Ko).`); }
    const a = h('a', '', document.body); a.href = URL.createObjectURL(file); a.download = name; a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    say(`${name} enregistré (${(bytes.length / 1024).toFixed(1)} Ko).`);
  } catch (e) { if (!e || e.name !== 'AbortError') say('Export impossible : ' + String((e && e.message) || e).slice(0, 80)); }
}

function confirmTwice(node, key) { // double toucher sans boîte de dialogue bloquante
  if (node.dataset.armed === key) { node.dataset.armed = ''; return true; }
  node.dataset.armed = key; setTimeout(() => { if (node.dataset.armed === key) node.dataset.armed = ''; }, 3000);
  return false;
}

export function renderSystem(el, app) { // onglet Réglages
  el.replaceChildren(); el.onchange = () => savePrefs(app.state.settings); // gardés sur l'appareil, même pendant la reprise (prefs.js)
  const s = app.state, st = s.settings, row = (label) => { const r = h('div', 'set-row', el); h('label', '', r, label); return r; };
  const pick = (label, list, cur, on) => { const sel = h('select', '', row(label)); list.forEach((t, i) => { const o = h('option', '', sel, t); o.value = i; if (i === cur) o.selected = true; }); sel.onchange = () => on(+sel.value); return sel; };
  const check = (label, cur, on) => { const c = h('input', '', row(label)); c.type = 'checkbox'; c.checked = cur; c.onchange = () => on(c.checked); return c; };
  pick('Lecture du monde', ['Diorama : rien ne flotte à l\'écran', 'Guidé : marqueurs, flèches, mini-carte'], (st.aids | 0) === 1 ? 1 : 0, (v) => { st.aids = v; applySettings(app); }).dataset.k = 'aids';
  check('Son du jeu', st.sound !== false, (v) => { st.sound = v; applySettings(app); });
  check('Vibrations', st.haptic !== false, (v) => { st.haptic = v; applySettings(app); if (v) hapticTap('light'); });
  check('Son 3D (casque)', st.surround !== false, (v) => { st.surround = v; applySettings(app); }); // HRTF ; sans casque, panoramique simple
  check('Musique de combat', st.music !== false, (v) => { st.music = v; applySettings(app); }); // hors combat, jamais de musique
  check('Conseils du début', st.hints !== false, (v) => { st.hints = v; }); // les gestes appris un à un (lessons.js), ou l'indice unique des parties d'avant (hints.js)
  pick('Violence à l\'écran', ['Modérée', 'Complète'], Math.max(1, st.gore | 0) - 1, (v) => { st.gore = v + 1; }); // deux niveaux (bible 5.2) : les blessures comptent toujours, seul ce qui se voit change
  pick('Qualité graphique', QUALITY_TIERS.map((t) => ['Économie', 'Équilibré', 'Haute'][t.id]), st.auto ?? st.tier, (v) => { st.tier = v; delete st.auto; if (app.setQuality) app.setQuality(v); });
  check('Micro-secousses', st.shake !== false, (v) => { st.shake = v; });
  check('Ondes sonores', st.waves !== false, (v) => { st.waves = v; }); // à l'affût (accroupi, couché, traqué), ce que le héros entend se voit au sol (vfx_heard.js)
  pick('Plans de caméra', ['Aucun : vue de jeu seule', 'Sobre : dialogues et coups décisifs', 'Complet : chaque attaque, chaque réplique'], st.cine === undefined ? 2 : st.cine | 0, (v) => { st.cine = v; }).dataset.k = 'cine'; // gfx_shots.js
  pick('Corps des personnages', ['Clips : gestes dessinés seuls', 'Physique : pas posés, buste à ressorts'], st.body === 0 ? 0 : 1, (v) => { st.body = v; applySettings(app); }).dataset.k = 'body'; // phys_rig.js
  pick('Combat', ['Tour par tour : chacun son tour', 'Au souffle : lire, répondre, tout part ensemble'], st.souffle === false ? 0 : 1, (v) => { st.souffle = !!v; }).dataset.k = 'souffle'; // sf_flow.js ; vaut pour le prochain combat
  check('Appui au contact', st.sfRing !== false, (v) => { st.sfRing = v; }); // facultatif, jamais puni (sf_flow.sfPress)
  pick('Crochetage', ['Coup de dé : l\'adresse décide seule', 'Mini-jeu : à la main'], st.pickGame === 0 ? 0 : 1, (v) => { st.pickGame = v; }).dataset.k = 'pickGame'; // pick_job.pickStart.plan
  const off = h('input', '', row('Décalage du réticule (pt)')); off.type = 'range'; off.min = 0; off.max = 72; off.value = st.touchOffset ?? 36;
  off.onchange = () => { st.touchOffset = +off.value; if (app.setTouchOffset) app.setTouchOffset(+off.value); };
  h('button', '', h('div', 'set-actions', el), 'Revoir le premier indice').onclick = (e) => { st.seen = 0; e.target.textContent = 'Il reviendra'; };
  if (app.ver) h('div', 'set-row', el, 'Enchantia ' + app.ver);
  return el;
}

export function renderSaveTab(el, app) { // onglet Sauvegarde : export / import .enc, recommencer
  el.replaceChildren();
  h('p', 'note', el, 'La partie se sauvegarde seule, à minuit et quand vous quittez le jeu. Le fichier .enc la transporte d\'un appareil à l\'autre.');
  const acts = h('div', 'set-actions', el), msg = h('p', 'note', el, ''), say = (t) => { msg.textContent = t; };
  h('button', '', acts, 'Exporter .enc').onclick = () => app.exportSave && shareSave(app, say);
  const file = h('input', '', acts); file.type = 'file'; file.style.display = 'none'; // pas de filtre : iOS ne connaît pas « .enc »
  file.onchange = () => { const f = file.files[0]; if (!f) return; if (!/\.enc$/i.test(f.name)) return say('Ce n\'est pas un fichier .enc.'); say('Lecture de ' + f.name + '…'); Promise.resolve(app.importSave && app.importSave(f)).then(() => say('Sauvegarde illisible : rien n\'a été remplacé.'), () => say('Sauvegarde illisible : rien n\'a été remplacé.')); };
  h('button', '', acts, 'Importer .enc').onclick = () => file.click();
  h('button', 'danger', acts, 'Recommencer').onclick = () => { if (confirmTwice(acts, 'reset')) app.reset && app.reset(); else say('Touchez encore pour effacer la partie.'); };
  h('button', 'danger', acts, 'Supprimer le compte en ligne').onclick = () => { if (confirmTwice(acts, 'del')) app.deleteAccount && app.deleteAccount(); else say('Touchez encore pour confirmer.'); };
  return el;
}

const WHY = { cap: 'écran bridé à 30 images (économie d\'énergie)', cpu: 'le processeur freine', draw: 'les ordres de dessin freinent', gpu: 'la carte graphique freine', pace: '30 images régulières' };
export function renderDiag(el, app) { // onglet Diagnostic : ce que le téléphone tient vraiment
  el.replaceChildren();
  const d = stepPerf.stats(app.ctx), r = app.ctx && app.ctx.renderer && app.ctx.renderer.info, s = app.state, mem = typeof performance !== 'undefined' && performance.memory;
  const line = (k, v) => { const p = h('div', 'set-row', el); h('label', '', p, k); h('span', '', p, v); };
  if (d) { line('Images par seconde', `${d.fps} en moyenne, ${d.low} dans le pire 1 %`); line('Résolution de rendu', Math.round(d.scale * 100) + ' % · qualité ' + ['Économie', 'Équilibré', 'Haute'][d.tier] + (d.downgrades ? ` (baissée ${d.downgrades} fois)` : '')); if (d.ms) line('Calcul par image', `${d.ms} ms · ${WHY[d.why] || 'rien ne freine'}`); line('Mesuré sur', `${d.frames} images, ${d.minutes.toFixed(1)} min`); }
  if (r) line('Scène', `${r.render.calls} appels de dessin · ${Math.round(r.render.triangles / 1000)} k triangles · ${r.memory.textures} textures`);
  line('Monde', `${s.npcCount} êtres · jour ${s.day}`);
  if (mem) line('Mémoire JS', Math.round(mem.usedJSHeapSize / 1048576) + ' Mo');
  const b = h('button', '', h('div', 'set-actions', el), 'Peser la sauvegarde'); b.onclick = async () => { const bytes = await app.exportSave(); b.textContent = (bytes.length / 1024).toFixed(1) + ' Ko sur 90'; };
  h('button', '', b.parentNode, 'Remettre à zéro').onclick = () => { stepPerf.reset(app.ctx); renderDiag(el, app); };
  return el;
}

export function renderMates(el, app, idx) { // Compagnons : la même fiche que le héros, pour chacun des vôtres
  el.replaceChildren();
  const s = app.state, list = mates.shown(s);
  if (!list.length) { h('p', 'note', el, 'Vous marchez seul. Une recrue, une bête apprivoisée ou un proche qui vous suit apparaîtra ici, avec la même fiche que la vôtre.'); return el; }
  const cur = list.includes(idx) ? idx : list[0], bar = h('div', 'set-actions', el), body = h('div', '', el);
  for (const i of list) { const b = h('button', i === cur ? 'on' : '', bar, mateLabel(s, i)); b.onclick = () => renderMates(el, app, i); }
  const beast = getNpc(s, cur, {}).bitFlags & MATH_CAPS.FLAGS.BEAST;
  const sheet = (msg = '', ok = true) => {
    body.replaceChildren(); if (msg) h('p', 'mg-msg ' + (ok ? 'good' : 'bad'), body, msg);
    renderSheet(h('div', '', body), app, null, cur, { name: mateLabel(s, cur), pick: beast ? null : (slot) => gearPick(body, app, cur, slot, sheet) }); if (!beast) sackBox(body, app, cur, sheet);
  };
  sheet();
  return el;
}
