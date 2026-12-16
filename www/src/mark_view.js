// www/src/mark_view.js — Ce qu'on découvre d'un point remarquable (pur) : au pied d'une vieille tour de guet, au sommet d'une butte
// (Pierre-Levée), sous l'arche ou le Grand Chêne, le héros voit loin et la carte se dévoile alentour (Zelda BotW : les tours). La
// première fois (des cases neuves sur la carte), un événement 'mark' et une phrase pour le toast (input_move). Rien de sauvé :
// le brouillard de la carte (explore.js) dit déjà ce qui est vu.
import { SITES } from './settle_sites.js';
import { MARK_FR } from './settle_marks.js';
import { revealFog } from './explore.js';

export const MARK_VIEW = Object.freeze({ see: { tower: 44, spire: 30, arch: 22, tree: 18, colossus: 18, drowned: 14 }, near: 1 }); // portée du regard (cases) ; near : cases au-delà du rayon du lieu

const SAY = { tower: 'De la vieille tour, tu découvres le pays alentour.', spire: 'De la butte, ton regard porte loin.' };

// Le héros en (x, y) : s'il est à un point remarquable, dévoile la carte. -> { t, n, text } quand la carte a changé, sinon null.
export function markView(s, x, y) {
  for (const t of SITES) {
    if (t.kind !== 'mark' || Math.max(Math.abs(x - t.x), Math.abs(y - t.y)) > t.r + MARK_VIEW.near) continue;
    const n = revealFog(s, t.x, t.y, MARK_VIEW.see[t.mk] || 14); if (!n) return null;
    s.events.push({ t: 'mark', k: t.mk, key: t.key, x: t.x, y: t.y, n, tick: s.tick });
    return { t, n, text: (SAY[t.mk] || `${t.name} : ${MARK_FR[t.mk] || 'une merveille'}. Tu repères les environs.`) + ` (${t.name})` };
  }
  return null;
}
