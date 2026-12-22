// www/src/ui_fight_end.js — Le bilan d'un combat, quelques secondes en haut de l'écran : l'issue, ce que sont devenus ceux d'en face, une
// ligne par compagnon (à terre, coups donnés, état), et « Panser » si quelqu'un en a besoin et que le héros a de quoi. Un toucher le
// ferme ; un nouveau combat aussi. Un accrochage sans une goutte de sang ne laisse que la bannière. Récit : fight_tale.js.
import { getNpc } from './state.js';
import { taleWords } from './fight_tale.js';
import { mateLabel } from './ui_mate_gear.js';
import { kitOf, needsCare, tend } from './mate_care.js';
import { portraitOf } from './gfx_portrait.js';

const N = {}, LIFE = 8000, ROWS = 5;
const el = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const close = (app) => { const F = app.fend; if (!F) return; clearTimeout(F.timer); F.root.remove(); app.fend = null; };

const stateOf = (r) => (r.dead ? 'mort' : r.bleed ? 'saigne' : r.down ? 'relevé' : r.hp < r.maxHp * 0.35 ? 'mal en point' : '');
const deeds = (r) => [r.fell && `${r.fell} à terre`, r.dealt && `${r.dealt} dégâts`, r.care && `${r.care} soin${r.care > 1 ? 's' : ''}`].filter(Boolean).join(' · ') || 'a tenu bon';

// end : le bilan de feedTale, ou null. Retourne true si la carte est montrée (la bannière se tait).
export function fightEnd(app, end) {
  if (app.hud && app.hud.reticle) { app.hud.pending = null; app.hud.reticle.style.display = 'none'; } // plus personne à viser
  if (!end || !end.blood || end.k === 'lost' || typeof document === 'undefined' || !app.hud || !app.hud.root) return false;
  close(app); const s = app.state, w = taleWords(end), F = (app.fend = { root: el('div', 'fend ' + end.k, app.hud.root) }), box = F.root;
  box.onpointerdown = (e) => e.stopPropagation(); box.onpointerup = (e) => e.stopPropagation(); box.onclick = () => close(app);
  el('b', 'fend-t', box, w.title); el('small', 'fend-s', box, w.sub);
  for (const r of end.rows.slice(0, ROWS)) {
    const n = getNpc(s, r.i, N), row = el('div', 'fend-r' + (r.dead ? ' dead' : ''), box), face = el('i', 'fend-f', row), u = portraitOf(app, r.i); if (u) face.style.backgroundImage = `url(${u})`;
    el('b', '', row, r.i === s.playerIdx ? 'Vous' : mateLabel(s, r.i)); el('span', '', row, deeds(r)); const st = stateOf(r); if (st) el('em', '', row, st);
    el('u', '', el('i', 'fend-hp', row)).style.width = (r.dead ? 0 : Math.round(100 * n.hp / Math.max(1, n.maxHp))) + '%';
  }
  if (kitOf(s, s.playerIdx) && end.rows.some((r) => needsCare(getNpc(s, r.i, N)))) {
    const b = el('button', 'fend-b', box, 'Panser les blessés');
    b.onclick = (e) => { e.stopPropagation(); const r = tend.all(s), t = app.hud.toast; close(app); t.textContent = [r.done && `${r.done} pansé${r.done > 1 ? 's' : ''}`, r.coming && `${r.coming} vien${r.coming > 1 ? 'nent' : 't'} se faire panser`, r.left && 'plus de quoi soigner tout le monde'].filter(Boolean).join(', ') || 'Rien à panser'; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 2600); };
  }
  F.timer = setTimeout(() => close(app), LIFE);
  return true;
}
fightEnd.close = close;
