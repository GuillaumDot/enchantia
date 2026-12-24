// www/src/npc_wait.js — Attendre le héros (pur, headless ; appelé par sim_core.simTick à chaque minute de jeu). Quand le joueur lâche
// les commandes, le héros reste planté là : ceux qui le suivent (escouade, recrues) ne restent pas figés comme des piquets.
//  - au bout de quelques minutes ils s'assoient (le corps : wait_anim.js, qui lit waitOf) ;
//  - la nuit, celui qui porte un feu de camp dans son sac le pose (camp.placeCampfire, le vrai : il chauffe, on peut s'y reposer)
//    et le range quand on repart (camp.takeCampfire) ; sans feu, celui qui a une torche l'allume (light.lightTorch) ;
//  - la nuit tombée, si le héros ne bouge toujours pas, ils se plaignent (froid, faim, pas de feu, la nuit) : événement wait_moan.
// Rien n'est tiré au hasard : hash2D sur la graine. État transitoire s.wt.wait (jamais sauvé) ; le feu posé est une structure ordinaire.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { mates } from './squad.js';
import { placeCampfire, takeCampfire } from './camp.js';
import { lightTorch } from './light.js'; import { hearthLit } from './hearth.js';
import { transientOf } from './climate.js';
import { stepCamp } from './npc_camp.js'; // guetteur, cuisinier, soigneur, dormeurs
import { campSet, CAMPSET } from './camp_set.js'; // le joueur a lâché l'écran : on monte le camp

const FL = MATH_CAPS.FLAGS, N = {}, H = {};
export const WAIT = { sit: 8, fire: 20, moan: 35, again: 45, near: 10, warm: 5, leave: 4, keep: 14, camp: 10, room: 200 }; // minutes ; cases ; keep : le feu que le héros a demandé ; camp : le camp qu'il a fait monter tient tant qu'il reste là autour
export const WAIT_LINES = {
  night: ['La nuit tombe… on reste plantés là ?', 'Il fait noir, on bouge ou on campe ?', 'On ne voit plus rien. Tu dors debout ?'],
  cold: ['Je me gèle, moi.', 'Un feu, au moins ! J\'ai les doigts gourds.', 'Ce froid… on va crever ici.'],
  hungry: ['J\'ai l\'estomac dans les talons.', 'On mange quand, au juste ?'],
  nofire: ['Personne n\'a de quoi faire un feu ?', 'Sans feu, la nuit va être longue.'],
  fire: ['Je fais un feu, on y verra plus clair.', 'Assieds-toi, je m\'occupe du feu.'],
  torch: ['J\'allume une torche.', 'Attends, un peu de lumière.']
};
export const isNight = (s) => s.minute >= 19 * 60 || s.minute < 6 * 60;
const wt = (s) => { const T = transientOf(s); return T.wait || (T.wait = { x: 0, y: 0, m: 0, fire: null, said: {}, lit: {} }); }; // s.wt est partagé (climate.transientOf)
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// Feu allumé à moins de r cases de (x, y) : la structure, ou null.
export function fireNear(s, x, y, r = WAIT.warm) {
  return hearthLit.at(s, x, y, r); // un feu mort ne compte pas (hearth.js)
}

// Ce que fait i en attendant le héros : '' (rien, il vit sa vie), 'sit', 'fire' (assis au feu), 'moan' (il râle), et son rôle au camp
// (npc_camp.js) : 'guard', 'cook', 'mend', 'brew', 'ward', 'whet', 'rest' (endormi). Lu par wait_anim.js.
export function waitOf(s, i) {
  const w = s.wt && s.wt.wait, z = s.wt && s.wt.mate && s.wt.mate.nap, q = s.ext[i]; if (q && q.follow && ((z && z[i]) || (w && w.slept && w.slept[i])) && getNpc(s, i, N).bitFlags & FL.ASLEEP) return 'rest'; // il dort : couché tout de suite, que le héros bouge ou non (mate_bed.js)
  if (!w || w.m < WAIT.sit || !s.ext[i] || !s.ext[i].follow || (s.wt.mate && s.wt.mate.go[i])) return ''; // en course (mate_go.js) : il marche
  const r = w.role && w.role[i]; if (r === 'guard' || r === 'mend' || r === 'brew' || r === 'ward' || (r === 'rest' && w.slept && w.slept[i])) return r; // le guetteur ne râle pas, le soigneur soigne, le dormeur dort
  return w.said[i] && w.said[i] > s.tick - 30 ? 'moan' : r === 'cook' ? 'cook' : hearthLit.camp(s, w, WAIT.warm) ? 'fire' : r === 'whet' ? 'whet' : 'sit';
}
// Minutes depuis que le héros n'a plus bougé (0 s'il bouge, se bat ou dort).
waitOf.idle = (s) => { const w = s.wt && s.wt.wait; return !w ? 0 : w.ask ? w.still | 0 : w.m; }; // au camp qu'il a fait monter, il va et vient : seule son immobilité à lui compte

function moanKind(n, s, w) {
  if (n.cold > 120) return 'cold';
  if (n.hunger > 170) return 'hungry';
  return hearthLit.camp(s, w, WAIT.warm) ? 'night' : 'nofire';
}

function lightUp(s, w, who) { // la nuit : un feu si quelqu'un en porte un (hors du bourg), sinon une torche (fil Nuit)
  if (hearthLit.camp(s, w, WAIT.warm)) return;
  if (!w.fire) for (const i of who) { // le nôtre est mort sous la pluie : on le rallumera (hearth.js), les torches d'ici là
    if (((s.ext[i].inv || {}).campfire | 0) < 1 || (s.structures || []).length >= WAIT.room) continue;
    const r = placeCampfire(s, i); if (!r.ok) continue;
    w.fire = { by: i, uid: s.structures[r.sidx - 1] ? s.structures[r.sidx - 1].uid : 0, x: r.x, y: r.y };
    s.events.push({ t: 'wait_fire', idx: i, x: r.x, y: r.y, k: 'fire', tick: s.tick }); return;
  }
  for (const i of who) {
    if (w.lit[i] || s.ext[i].lit > s.tick || ((s.ext[i].inv || {}).torch | 0) < 1) continue; // déjà allumée : lightTorch l'éteindrait
    const r = lightTorch(s, i); if (!r || !r.ok) continue; // l'orage l'éteint aussitôt (light.js)
    w.lit[i] = 1; s.events.push({ t: 'wait_fire', idx: i, k: 'torch', tick: s.tick }); return;
  }
}

function packUp(s, w) { // on repart : celui qui a posé le feu le range dans son sac
  const f = w.fire, z = s.wt.mate && s.wt.mate.nap; if (f && z) for (const i in z) { const n = getNpc(s, +i, N); if (Math.max(Math.abs(n.gridX - f.x), Math.abs(n.gridY - f.y)) <= WAIT.near) return; } // l'un des siens dort au bord de ce feu : on le lui laisse
  w.fire = null; w.lit = {}; if (!f) return;
  const st = (s.structures || []).find((m) => m.uid === f.uid && m.kind === 'campfire');
  if (st && !st.taken && s.ext[f.by] && getNpc(s, f.by, N).bitFlags & FL.ALIVE) takeCampfire(s, f.by, st);
}

// Une fois par minute de jeu (clk) : le héros a-t-il bougé ? sinon, qui s'assoit, qui fait du feu, qui se plaint.
export function stepWaiting(s, clk) {
  if (!clk) return;
  const w = wt(s), p = getNpc(s, s.playerIdx, H), busy = s.combat || !(p.bitFlags & FL.ALIVE) || p.bitFlags & FL.ASLEEP;
  if (w.ask && !s.combat && p.bitFlags & FL.ASLEEP) return;
  if (busy || Math.max(Math.abs(p.gridX - w.x), Math.abs(p.gridY - w.y)) > (w.ask ? WAIT.camp : 1)) { // il a bougé (un pas sur place ne compte pas ; le camp qu'il a demandé tient à dix cases autour)
    if (w.slept && (s.combat || !(p.bitFlags & FL.ASLEEP))) stepCamp.wake(s, w, s.combat ? 'fight' : 'go'); w.role = null; // le camp se lève (pas si le héros s'endort avec eux)
    if (w.fire && Math.max(Math.abs(p.gridX - w.fire.x), Math.abs(p.gridY - w.fire.y)) >= (w.fire.ask ? WAIT.keep : WAIT.leave)) packUp(s, w);
    if (!w.fire) w.lit = {};
    w.x = p.gridX; w.y = p.gridY; w.m = 0; w.camp = null; delete w.ward; delete w.ask; return;
  }
  if (w.ask) { w.still = p.gridX === w.hx && p.gridY === w.hy ? (w.still | 0) + 1 : 0; w.hx = p.gridX; w.hy = p.gridY; }
  if (++w.m < WAIT.sit) return;
  const who = mates(s).filter((i) => { const n = getNpc(s, i, N); return (!(n.bitFlags & (FL.ASLEEP | FL.COMBAT)) || (w.slept && w.slept[i])) && cheb(n, p) <= (w.ask ? WAIT.keep : WAIT.near); });
  if (w.slept && !isNight(s)) stepCamp.wake(s, w, 'day');
  if (w.m >= CAMPSET.idle && !w.camp && !(s.idleIn < CAMPSET.idle)) campSet(s, w, who, 'idle'); else campSet.tick(s, w, who); // s.idleIn : secondes sans toucher l'écran (main.js)
  stepCamp(s, w, who, isNight(s), !!hearthLit.camp(s, w, WAIT.warm)); // chacun sa part : garde, cuisine, soins, métiers, repos
  if (!who.length || !isNight(s)) return;
  if (w.m >= WAIT.fire) lightUp(s, w, who);
  if (w.m < WAIT.moan) return;
  for (const i of who) { // chacun à son heure, pas tous en chœur ; le guetteur et les dormeurs se taisent
    if (w.role && (w.role[i] === 'guard' || (w.slept && w.slept[i]))) continue;
    const last = w.said[i] || 0, gap = WAIT.again * 10 * (1 + ((hash2D(i, s.day | 0, s.seed | 0) >>> 0) % 3) * 0.5);
    if (last && s.tick - last < gap) continue;
    const n = getNpc(s, i, N), k = moanKind(n, s, w); if (w.camp && k === 'night') continue; w.said[i] = s.tick; // le camp est monté : la nuit ne fait plus peur
    s.events.push({ t: 'wait_moan', idx: i, k, line: (hash2D(i, s.tick, s.seed | 0) >>> 0) % WAIT_LINES[k].length, tick: s.tick }); break;
  }
}
