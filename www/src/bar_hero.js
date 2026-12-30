// www/src/bar_hero.js — Le héros devant un obstacle (pur, headless, 0 aléa). L'arbre couché se débite comme un arbre debout (work_act.js, hache
// en main) ou s'enjambe en le poussant (climb_use.js) ; devant lui, comme devant un objet trop lourd, on peut demander un coup de main : les
// voisins répondent selon les liens, le caractère, la fatigue ou une pièce (bar_mind.askAid), et viennent pousser ou manier la hache pour de bon.
// Ceux qui attendaient derrière l'obstacle s'en souviennent (npc_bonds.addOpinion).
import { getNpc, setNpc } from './state.js';
import { useEnv } from './interact_env.js';
import { useHeft } from './interact_heft.js';
import { canWorkTarget } from './work_act.js';
import { aimAt } from './act_rank.js';
import { addOpinion } from './npc_bonds.js';
import { crew } from './movables.js';
import { toolOwned } from './tool_hand.js';
import { logAt, clearLog } from './road_log.js';
import { helpFor } from './bar_mind.js';
import { askFor, barJob } from './bar_act.js';
import { tracesOf, takeTrace } from './traces.js';
import { downOf } from './balance.js';
import { PRIO } from './act_rank.js';
import { raise } from './throng.js';

const N = {}, ext = (s, i) => s.ext[i] || (s.ext[i] = { inv: {} }), cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
canWorkTarget.log = (s, x, y) => !!logAt(s, x, y); // le moteur de l'ouvrage accepte aussi un tronc couché
const waiting = (s, g) => (s.wt && s.wt.bar ? [...s.wt.bar.jobs].filter(([, j]) => j.g === g) : []);

// Le tronc à portée du héros : une action comme un arbre debout (l'interface, le geste et le bruit sont les mêmes), ou null.
export function findLog(s, p) {
  if (!s.w || !s.w.lg) return null; let b = null, bd = 9;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const g = logAt(s, p.gridX + dx, p.gridY + dy), d = g ? aimAt(p, p.gridX + dx, p.gridY + dy) : 9; if (d < bd) { bd = d; b = [p.gridX + dx, p.gridY + dy, g]; } }
  if (!b) return null; const axe = toolOwned(s, s.playerIdx, 'chop') !== null, cut = { k: 'chop', label: axe ? 'Débiter le tronc' : 'Débiter le tronc (hache requise)' }, aid = { k: 'aid', label: 'Demander un coup de main' }, menu = axe ? [cut, aid] : [aid, cut];
  return { kind: 'env', sub: 'tree', log: 1, name: 'Arbre couché', x: b[0], y: b[1], dist: 1, text: 'Un arbre barre la route. Marche contre lui pour l\'enjamber.', label: menu[0].label + ' …', menu };
}

// Demander autour de soi. b : { k: 'log', g, x, y } ou { k: 'obj', o, kg, x, y }. -> { ok, text, who }.
export function heroAsk(s, b) {
  const i = s.playerIdx, L = helpFor(s, i, b); if (!L.length) return { ok: false, text: b.k === 'log' ? 'Personne avec une hache dans les parages.' : 'Personne d\'assez costaud dans les parages.' };
  for (const j of L) if (askFor(s, i, j, b, 0.3, () => askFor.come(s, j, b, i))) return { ok: true, text: '', who: j }; // sa réponse se lit au-dessus de sa tête
  return { ok: false, text: 'Personne ne veut t\'aider pour l\'instant.' };
}

// interact_env.useEnv sur un tronc couché : demander, ou (dernier coup de hache) le passage s'ouvre.
useEnv.log = (s, idx, it, o) => {
  const g = logAt(s, it.x, it.y); if (!g) return { ok: false, text: 'La route est libre.' };
  if (o === 'aid') return heroAsk(s, { k: 'log', g, x: it.x, y: it.y });
  const t = useEnv.grip(s, idx, 'chop'); if (!t) return { ok: false, text: 'Il te faut une hache.', need: 'une hache' };
  const e = ext(s, idx), W = waiting(s, g), q = 5; e.inv.plank = (e.inv.plank | 0) + q; clearLog(s, g, idx);
  setNpc(s, idx, { fatigue: Math.min(255, getNpc(s, idx, N).fatigue + 12) });
  for (const [j] of W) addOpinion(s, j, 6);
  return { ok: true, text: `+ ${q} planches : la route est libre${W.length ? ', on te remercie' : ''}.`, clip: 'chop', loot: { plank: q } };
};
// interact_heft.useHeft, choix « Demander un coup de main » : celui qui vient pousse avec le héros (movables.crew).
useHeft.aid = (s, idx, o, kg) => heroAsk(s, { k: 'obj', o, kg, x: o.x, y: o.y });
const with0 = (s, o) => { const B = s.wt && s.wt.bar; if (!B) return null; for (const [j, q] of B.jobs) if (q.k === 'join' && q.o === o.id) { const n = getNpc(s, j, N); if (cheb(n.gridX, n.gridY, o.x, o.y) <= 1) return j; } return null; };
crew.aid = (s, idx, o) => (idx === s.playerIdx ? with0(s, o) : null);
export const helping = (s, i) => { const j = barJob(s, i); return !!j && j.with === s.playerIdx; };

// Une chope vide, un os, une cruche brisée à ses pieds (traces.js) : le héros peut ramasser comme n'importe qui ; celui dont c'est la charge s'en souvient.
const LEFT = { mug: ['Chope vide', 'Ramasser la chope', 'Tu ramasses la chope vide.'], bone: ['Os rongé', 'Ramasser l\'os', 'Tu ramasses l\'os.'], shard: ['Cruche brisée', 'Ramasser les tessons', 'Tu ramasses les tessons.'] };
export function findTrace(s, p) {
  let b = null, bd = 9; for (const q of tracesOf(s)) { if (!LEFT[q.k] || cheb(p.gridX, p.gridY, q.cx, q.cy) > 1) continue; const d = aimAt(p, q.x, q.y); if (d < bd) { bd = d; b = q; } }
  return b && { kind: 'env', sub: 'trace', trace: b.id, name: LEFT[b.k][0], x: b.cx, y: b.cy, dist: 1, text: 'Laissé là par quelqu\'un.', label: LEFT[b.k][1], menu: [{ k: 'tidy', label: LEFT[b.k][1] }] };
}
useEnv.trace = (s, idx, it) => {
  const q = takeTrace(s, idx, it.trace); if (!q) return { ok: false, text: 'Quelqu\'un l\'a déjà ramassé.' };
  for (let j = 0; j < s.npcCount; j++) { const r = s.rt && s.rt[j]; if (!r || j === idx || s.tick - r.seen > 20) continue; const n = getNpc(s, j, N); if (cheb(n.gridX, n.gridY, it.x, it.y) <= 5 && /innkeeper|servant|homemaker/.test(r.role || '')) { addOpinion(s, j, 1); break; } }
  return { ok: true, text: LEFT[q.k][2], clip: 'pickup_low' };
};

// Quelqu'un est tombé à deux pas : le héros peut lui tendre la main, comme le ferait n'importe qui (throng.js).
export function findDown(s, p) {
  const D = s.wt && s.wt.bal && s.wt.bal.dn; if (!D || !D.size) return null;
  for (const i of D.keys()) { if (!downOf.lies(s, i) || i === s.playerIdx) continue; const n = getNpc(s, i, N), x = n.gridX, y = n.gridY; if (cheb(p.gridX, p.gridY, x, y) <= 1) return { kind: 'env', sub: 'raise', tier: PRIO.halt, raise: i, name: 'Quelqu\'un à terre', x, y, dist: 1, text: 'Il est tombé.', label: 'Aider à se relever', menu: [{ k: 'raise', label: 'Aider à se relever' }] }; }
  return null;
}
useEnv.raise = (s, idx, it) => (raise(s, idx, it.raise) ? { ok: true, text: 'Tu l\'aides à se relever.', clip: '' } : { ok: false, text: 'Il est déjà debout.' });
