// www/src/hero_work_fx.js — L'ouvrage du héros à l'écran (rendu). Couper, miner : le héros se met à l'ouvrage par le moteur
// (work_hero.js) et son corps tient le geste tant que l'ouvrage dure ; chaque coup que porte l'animation (événement « impact » du
// clip) fait aboutir l'étape en cours (stepWork.strike) : l'arbre tremble, les éclats volent et le coup sonne à l'instant où la
// hache touche. Au dernier coup, la récolte s'ouvre dans la fenêtre de fouille, comme avant.
import { heroWork } from './work_hero.js';
import { activeWork, stepWork } from './work_act.js';
import { playGesture } from './anim_live.js';
import { TOUCH } from './anim_touch.js';
import { openLootWindow } from './ui_loot.js';
import { spawnFloatingText } from './vfx_text.js';
import { useWorldObject } from './interact.js';

const W = { app: null, tt: 0 };
const subOf = (m) => (m || '').replace(/\+ [^(—]*/, '').replace(/[()—]|: *$/g, ' ').trim();

function strike(name, mesh) { // l'outil frappe : l'étape du moteur aboutit (le héros seul : l'ouvrage des PNJ garde le pas du cœur)
  const s = W.app && W.app.state; if (!s || (name !== 'impact' && name !== 'cut')) return;
  if ((mesh.userData.entityId | 0) - 1 === s.playerIdx) stepWork.strike(s, s.playerIdx);
}

function toast(app, text) {
  const t = app.hud && app.hud.toast; if (!t || !text) return;
  t.textContent = text; t.classList.add('on'); clearTimeout(W.tt); W.tt = setTimeout(() => t.classList.remove('on'), 3200);
}

// Dans interact_fx.run : it (option o) est-il un ouvrage que mène le moteur ? Vrai : l'ouvrage est lancé, le geste tenu.
export function workTry(app, it, o, pm, x, y, z) {
  const s = app.state; if (it.kind !== 'env' || (o !== 'chop' && o !== 'mine')) return false;
  const rig = pm && pm.userData.rig, w = heroWork(s, it, o, { loot: typeof document !== 'undefined' && !s.net, anim: !!(rig && rig.flow) });
  if (!w) return false;
  W.app = app; TOUCH.strike = strike; app.ia.sync = 0; app.ia.key = '';
  if (pm) playGesture(app, pm, it, o, 'forge_hammer', x, y, z, { keep: () => activeWork(s, s.playerIdx) === w });
  return true;
}

// Événements du cœur (main.onEvents) : la récolte du héros au dernier coup (hero_work).
export function feedWorkFx(app, ev) {
  let k = 0;
  for (const e of ev) {
    if (e.t !== 'hero_work') continue; k++;
    const got = e.items && Object.keys(e.items).length, x = e.x * 2, z = e.y * 2;
    if (!got || typeof document === 'undefined') { toast(app, e.text); continue; }
    const float = (g) => app.ctx.floatText && spawnFloatingText(app.ctx.floatText, 'xp', '+ ' + Object.keys(g).map((q) => g[q] + ' ' + useWorldObject.lootText({ [q]: 0 }).slice(2)).join(', '), x, 1.2, z);
    openLootWindow(app, { title: e.name || 'Récolte', sub: subOf(e.text), items: e.items, x: e.x, y: e.y, live: true }, float); // bois, pierre, minerai : au sol dès l'abattage
  }
  return k;
}
