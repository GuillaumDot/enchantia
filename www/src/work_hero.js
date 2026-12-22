// www/src/work_hero.js — Le héros travaille par le moteur v22.2 (CORE pur, 0 Three/DOM/aléa) : couper, miner passent par work_act,
// comme les PNJ. Un geste lance l'ouvrage ; le moteur mène les coups un à un sur l'objet (entailler, abattre ; entamer, extraire),
// l'arbre ou la roche encaisse chaque coup (res_hit), quitter sa case ou être pris à partie arrête net, et l'entaille reste pour
// qui reprendra. Au dernier coup, le geste même du héros (interact_env.useEnv : planches, tour de main, fatigue, risques de la
// mine) donne la récolte : rien ne change à ce qu'il gagne, seulement à la façon dont il le gagne.
import { getNpc } from './state.js';
import { startWork, activeWork, stopWork } from './work_act.js';
import { useEnv } from './interact_env.js';
import { gainLoot } from './loot.js';

export const HERO_WORK = Object.freeze({ kinds: { chop: 'chop', mine: 'mine' }, slow: 0.6 });
const N = {};

function finish(s, rec, it, o) {
  const run = () => useEnv(s, rec.idx, it, o), g = rec.loot ? gainLoot(s, rec.idx, run) : { res: run(), items: null };
  s.events.push({ t: 'hero_work', o, name: it.name || '', x: rec.x, y: rec.y, ok: !!g.res.ok, text: g.res.text || '', items: g.items, tick: s.tick });
  return g.res;
}

// Le héros se met à l'ouvrage sur it (o : 'chop' | 'mine'). opt.loot : la récolte passe par la fenêtre de fouille (gainLoot) ;
// opt.anim : un corps animé portera les coups (stepWork.strike), les durées du moteur ne sont plus qu'un filet. Rend l'ouvrage,
// ou null : pas d'outil, plus rien ici, combat (le geste d'avant, useEnv, dit alors pourquoi).
export function heroWork(s, it, o, opt = {}) {
  const kind = HERO_WORK.kinds[o], idx = s.playerIdx;
  if (!kind || s.combat || idx < 0 || !it) return null;
  const cur = activeWork(s, idx); if (cur && cur.hero && cur.x === it.x && cur.y === it.y) return cur; // déjà à l'ouvrage ici
  if (!useEnv.grip(s, idx, o)) return null;
  const r = startWork(s, idx, kind, it.x, it.y, { clip: kind }); if (!r.ok) return null;
  const w = r.work, n = getNpc(s, idx, N);
  w.hero = 1; w.o = o; w.hx = n.gridX; w.hy = n.gridY; w.loot = !!opt.loot; w.k = opt.anim ? HERO_WORK.slow : 1;
  w.fin = (st, rec) => finish(st, rec, it, o);
  return w;
}

// Chaque pas du cœur, avant stepWork.all : le héros a quitté sa case, il lâche l'ouvrage (l'entaille reste).
export function stepHeroWork(s) {
  const w = s.playerIdx >= 0 ? activeWork(s, s.playerIdx) : null; if (!w || !w.hero) return false;
  const n = getNpc(s, s.playerIdx, N); if (n.gridX === w.hx && n.gridY === w.hy) return true;
  stopWork(s, s.playerIdx, 'moved');
  return false;
}
