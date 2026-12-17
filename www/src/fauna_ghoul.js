// www/src/fauna_ghoul.js — Les goules et les morts (pur, 0 DOM/Three ; aléa = graine). La goule ne vit que des morts : un corps laissé
// sans sépulture à sa portée (elle le traîne et le dévore, il n'en reste rien : l'âme sans repos de ghosts.js peut alors se lever), ou
// une tombe qu'elle fouille la nuit. Chaque mort d'homme compte : tombé hors des bourgs, il reste où il est, et les goules le trouvent ;
// enterré par les fossoyeurs d'un bourg, c'est une tombe fraîche pour le nid le plus proche (fiche r.gv). Les morts récents (s.w.gd, qui s'efface de
// 20 % par jour) appellent de nouvelles goules ; un pays qui enterre ses morts les voit dépérir. Affamées, elles descendent la nuit sur
// le bétail. Le feu et la lumière les tiennent à distance (beast_mood).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { townCell } from './settlement.js';
import { worldOf } from './climate.js';
import { inView } from './cause_acts.js';

const FL = MATH_CAPS.FLAGS, N = {}, KEEP = FL.ALIVE | FL.PLAYER | FL.GHOST;
// reach : portée (cases) où le nid trouve un corps ; body / grave : faim apaisée par un corps / une tombe ; graves : tombes au plus
// dans un nid ; call : morts récents qui font venir des goules ; fade : ce qui reste des morts récents d'un jour à l'autre.
export const GHOUL = Object.freeze({ reach: 60, body: 240, grave: 150, graves: 60, call: 3, fade: 0.8, max: 40, town: 140 });

// Écoute pure des événements (s.taps) : un homme meurt. Hors des bourgs le corps reste ; au bourg, une tombe pour le nid le plus proche.
export function ghoulTap(s, evs) {
  for (const ev of evs) {
    if (ev.t !== 'death' || !(ev.idx >= 0) || ev.idx >= s.npcCount) continue;
    const n = getNpc(s, ev.idx, N); if (n.bitFlags & FL.BEAST || n.bitFlags & FL.PLAYER) continue;
    const W = worldOf(s); W.gd = Math.min(GHOUL.max, Math.round(((W.gd || 0) + 1) * 10) / 10);
    if (!townCell(n.gridX, n.gridY)) continue; // le corps reste là où il est tombé
    const R = W.cz && W.cz.g; if (!R) continue;
    let best = null, bd = GHOUL.town;
    for (const id in R) { const r = R[id]; if (r.k !== 'ghoul' || !r.p) continue; const d = Math.hypot(r.p[0] - n.gridX, r.p[1] - n.gridY); if (d < bd) { bd = d; best = r; } }
    if (best) best.gv = Math.min(GHOUL.graves, (best.gv | 0) + 1);
  }
}
ghoulTap.day = (s) => { const W = worldOf(s); if (W.gd) { W.gd = Math.round(W.gd * GHOUL.fade * 10) / 10; if (W.gd < 0.5) delete W.gd; } };
// Les morts appellent-ils des goules ? (une niche vide n'en reçoit que si le pays a des morts récents)
export const ghoulCall = (s) => ((s.w && s.w.gd) || 0) >= GHOUL.call;

// Le corps sans sépulture le plus proche de (x, y), à portée, hors des bourgs et des yeux du héros : index ou -1.
export function corpseNear(s, x, y, R = GHOUL.reach) {
  let best = -1, bd = R;
  for (let i = 0; i < s.npcCount; i++) {
    const f = s.dv.getUint32(i * 64 + 32, true); if (!(f & FL.DEAD) || f & KEEP) continue;
    const cx = s.dv.getInt16(i * 64 + 4, true), cy = s.dv.getInt16(i * 64 + 6, true), d = Math.hypot(cx - x, cy - y);
    if (d >= bd || (!cx && !cy) || townCell(cx, cy) || inView(s, cx, cy)) continue;
    best = i; bd = d;
  }
  return best;
}

// Le nid gid dévore le corps i : il n'en reste rien (place libre comme après les fossoyeurs de life.stepCorpseCleanup).
export function devour(s, i, gid) {
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.DEAD) || n.bitFlags & KEEP) return false;
  setNpc(s, i, { stateTimer: 0, bitFlags: n.bitFlags & ~(FL.DEAD | FL.CARCASS), gridX: 0, gridY: 0 });
  s.events.push({ t: 'devoured', idx: i, g: gid, beast: !!(n.bitFlags & FL.BEAST), tick: s.tick });
  return true;
}
