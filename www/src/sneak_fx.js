// www/src/sneak_fx.js — L'infiltration et le vol à l'écran (DOM, aucun état de jeu) : bulles de ceux qui crient au voleur, se cachent, jouent
// ou éclairent ; ce que le héros remarque d'une main dans une poche ; sa propre bourse allégée. Ce qu'il ne voit pas ne s'affiche pas.
import { getNpc } from './state.js';
import { roomAt } from './interiors.js';
import { showBark } from './npc_barks.js';
import { plateOf } from './ui_plate.js';
import { heroSees } from './stealth.js';
import { itemInfo } from './inventory.js';
import { playAt } from './audio.js';
import { sneakSays, sneakLine } from './sneak_lines.js';
import { stake } from './stake.js';

const N = {}, CELL = 2, NEAR = 18;
const who = (s, i) => { const p = plateOf(s, i); return p && p.known ? p.name : p && p.fem ? 'cette inconnue' : 'cet inconnu'; };
const cap = (t) => t[0].toUpperCase() + t.slice(1), coins = (n) => (n > 1 ? `${n} pièces` : 'une pièce');
function toast(app, msg, ms = 3800) {
  const t = app.hud && app.hud.toast; if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(app.sfT); app.sfT = setTimeout(() => t.classList.remove('on'), ms);
}
export function feedSneakFx(app, ev) {
  const s = app.state; if (!s || !app.ctx || typeof document === 'undefined') return; const H = s.playerIdx, B = app.ctx.barks;
  const near = (i) => { if (i < 0) return false; const h = getNpc(s, H, N), x = h.gridX, y = h.gridY, n = getNpc(s, i, N); return Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y)) <= NEAR && !roomAt.apart(x, y, n.gridX, n.gridY); };
  for (const e of ev) {
    let wait = 0; for (const [i, k, hot] of sneakSays(e, s)) { // l'un parle, l'autre répond
      const m = near(i) && app.ctx.entityMeshes.get(getNpc(s, i, N).entityId), t = showBark.there(m) && B && sneakLine(s, i, k); if (t) { showBark(B, m, t, !!hot, wait); if (!wait) m.userData.talkT = 2; } wait += 1.4;
    }
    if (e.t === 'pilfer' && !e.far) {
      const n = getNpc(s, e.idx, N), what = e.item ? itemInfo(e.item).name.toLowerCase() : coins(e.n); playAt('coin', n.gridX * CELL, 1, n.gridY * CELL, 0.12, 1.2);
      if (e.of === H && e.felt) toast(app, e.n ? `Une main dans ta bourse ! ${cap(who(s, e.idx))} file avec ${what}.` : `Une main dans ta bourse ! ${cap(who(s, e.idx))} n'a rien pris.`, 4500);
      else if (e.of !== H && e.hero && stake(s, e) && heroSees(s, e.idx)) toast(app, `Tu as vu ${who(s, e.idx)} faire les poches de ${who(s, e.of)}.`);
    } else if (e.t === 'pilfer_miss' && e.idx === H) toast(app, `Ta bourse est plus légère de ${coins(e.n)}. On t'a volé.`, 4500);
    else if (e.t === 'pilfer_end' && e.how === 'caught' && e.of === H) toast(app, `${cap(who(s, e.by))} a rattrapé ton voleur. Tu retrouves ton argent.`, 4500);
  }
}
