// www/src/sf_keys.js — Le Souffle, 9 : du bouton (ou du clavier) à la réponse. sfKey(app, k) : 'sf:<geste>' (sf_pick.js), 'sf:press' (l'appui au
// contact), 'sf:tap' (la scène touchée : l'appui, ou passer plus vite), 'wait' (souffler), 'use' (l'objet rapide prend tout le souffle). true : c'était pour lui ; false : l'ancien chemin (main.js).
// Clavier : 1 Frapper, 2 Devancer, 3 Parer, 4 Esquiver, 5 Frapper fort, 6 Feinter, 7 Pousser, Espace : souffler, ou l'appui pendant l'action.
import { sfAnswer, sfPress, sfSkip, stepBreath } from './sf_flow.js';
import { ORDER } from './sf_pick.js'; import { castKey } from './spell_pick.js'; import { MOVES } from './sf_moves.js';
import { elanOf, ELAN } from './sf_mods.js';
import { dropAim, combatMoveTo } from './combat_flow.js';
import { doTactic } from './ui_tactics.js';
import { doUse } from './ui_attack.js';
import { hapticTap } from './native_bridge.js';

sfKey.app = null; // posé au lancement (main.startGame), pour le clavier
export function sfKey(app, k) {
  const s = app.state, cb = s && s.combat; if (!cb || !cb.sfm || typeof k !== 'string') return false;
  if (k === 'sf:tap') { if (s.settings.sfRing === false || sfPress.left(app) < 0 || sfPress.left(app) > 0.9) sfSkip(app); else if (sfPress(app)) hapticTap('medium'); return true; }
  if (k === 'sf:press') { if (s.settings.sfRing !== false && sfPress(app)) hapticTap('medium'); return true; }
  if (!/^(sf:|wait$|use$|go$)/.test(k)) return false; if (!stepBreath.open(s)) return true;
  const g = dropAim(app); if (k === 'go') return !!g && combatMoveTo(app, g.x, g.y); if (k === 'use') { if (doUse(app)) sfAnswer(app, 'care'); return true; }
  if (k === 'wait') return sfAnswer(app, 'wait'); const m = k.slice(3), tg = app.tac ? app.tac.tg : -1;
  if (m.startsWith('swap:')) { hapticTap('light'); return sfAnswer(app, 'swap', tg, { set: m.slice(5) }) || true; }
  const on = /^(bind|soothe):(\d+)$/.exec(m); if (on || m === 'flee' || m === 'purse' || m === 'help') { hapticTap('light'); return sfAnswer(app, on ? on[1] : m, on ? +on[2] : -1) || true; }
  const sp = castKey(k); if (sp) { hapticTap(sp.hold ? 'light' : 'medium'); return sfAnswer(app, 'cast', sp.sp === 'glow' && !sp.hold ? -1 : tg, sp) || true; }
  if (!MOVES[m]) return false; if (m === 'final' && elanOf(s, s.playerIdx) < ELAN.fin) return true; if (m === 'shove') return doTactic(app, 'shove') || true; hapticTap('light'); return sfAnswer(app, m, tg) || true;
}

if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => {
  const app = sfKey.app; if (e.repeat || !app || !app.state || !app.state.combat || !app.state.combat.sfm || /INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
  const m = /^(?:Digit|Numpad)([1-7])$/.exec(e.code), s = app.state; if (e.code === 'Space') { e.preventDefault(); sfKey(app, s.combat.br && s.combat.br.ph === 'play' ? 'sf:press' : 'wait'); return; }
  if (m) { let k = ORDER[+m[1] - 1]; if (k === 'strike' && elanOf(s, s.playerIdx) >= ELAN.fin) k = 'final'; const a = app.tac && app.tac.list.find((x) => x.k === k); if (a && !a.off) sfKey(app, 'sf:' + k); }
});
