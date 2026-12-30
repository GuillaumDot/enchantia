// www/src/world_gen.js — Un monde neuf sans figer l'écran. Le Worker (world_worker.js) le bâtit et l'envoie sous la forme d'une sauvegarde ;
// le fil principal n'a plus qu'à la lire et à brancher les règles (20 à 40 ms). Sans Worker (vieux téléphone, panne, plus de 12 s) : même
// monde, bâti ici. Une sauvegarde relue rend le même monde qu'une partie bâtie sur place : même codec, mêmes règles (sim_core.installSim).
//   makeWorld.warm(seed)       pendant le titre, quand aucune partie n'est gardée : le Worker charge ses règles ;
//   makeWorld.graph(seed)      pendant le titre, quand une partie est gardée : le Worker bâtit le graphe des zones (une centaine de ms), puis s'en va ;
//   await makeWorld(seed, hero) -> état prêt à jouer ; makeWorld.last = { via: 'worker' | 'main', ms (là-bas), here (ici), total }.
import { createWorldState } from './state.js';
import { getCell } from './grid.js'; import { landAt } from './land.js';
import { installCollide } from './collide.js';
import { populateWorld, installSim } from './sim_core.js';
import { exportSaveFile, importSaveFile } from './save.js';
import { startScene } from './start_scene.js';
import { zoneGraph } from './zone_graph.js';
import { worldOf } from './climate.js'; import { stepFodderDay } from './fodder.js';
import { cleanFate, wakeOf } from './dream_core.js';

export const DAWN = 7 * 60 + 40; // la partie commence quand les gens sortent : portes ouvertes, premiers feux, charrettes en route
const WINTRY = { ice: 45, snow: 34 }; // un réveil d'hiver : le manteau est déjà là (climate.js)
const WAIT = 12000, W = { w: null, seed: -1, off: 0 };
const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);

function barns(s, day) { // réveil en fin d'été ou en hiver : les foins des jours d'avant sont rentrés, sinon les bêtes jeûnent dès la première nuit
  const now = s.season; s.season = 0; for (let d = 1; d < day; d++) stepFodderDay(s); s.season = now;
}
export function bakeWorld(seed, hero) { // le monde entier, d'un trait
  const s = createWorldState(seed >>> 0), f = hero && cleanFate(hero.fate), w = f && wakeOf(f); s.minute = DAWN; installCollide(s, getCell); // s.blocked avant le peuplement : personne ne naît dans un mur
  if (w) { s.minute = w.minute; s.day = w.day; s.season = w.season; s.weather = w.wx; } // l'heure, la saison et le temps du réveil rêvé (dream_core.js)
  populateWorld(s, hero); installSim(s); if (w) barns(s, w.day); if (w && w.season) { Object.assign(worldOf(s).cl, WINTRY); startScene.winter(s); } // neige au sol, haillons doublés, un feu tout près
  return s;
}
export function packWorld(s) { return { bytes: exportSaveFile(s), start: s.start || null, zones: zoneGraph.pack() }; } // hors de la sauvegarde : s.start (le départ) ne vit que le temps de l'arrivée ; le graphe des zones, déjà bâti là-bas
packWorld.zones = () => zoneGraph.pack();
export async function openWorld(p) { // la sauvegarde du Worker redevient un monde qui tourne ; les traces fraîches ne se sauvent pas : on les repose
  zoneGraph.take(p.zones); const s = await importSaveFile(p.bytes); if (!s) throw new Error('monde illisible');
  installCollide(s, getCell); installSim(s); s.start = p.start; startScene.fresh(s);
  return s;
}

function worker(seed) { // un seul, pour cette graine
  if (W.w && W.seed === seed) return W.w;
  if (W.off || typeof Worker === 'undefined') return null;
  try { W.w = new Worker(new URL('./world_worker.js', import.meta.url), { type: 'module' }); W.seed = seed; W.w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); W.off = 1; if (W.fail) W.fail(); }; } catch (e) { W.w = null; W.off = 1; }
  return W.w;
}
const drop = () => { if (W.w) W.w.terminate(); W.w = null; W.fail = null; }; // sa copie des règles s'en va avec lui

function ask(w, seed, hero) { // réponse du Worker, ou null
  return new Promise((ok) => {
    const t = setTimeout(() => ok(null), WAIT), end = (v) => { clearTimeout(t); ok(v); }; W.fail = () => end(null);
    w.onmessage = (e) => { if (e.data.cmd === 'made') end(e.data); else if (e.data.cmd === 'fail') { console.warn('monde du Worker :', e.data.why); end(null); } };
    w.postMessage({ cmd: 'make', seed, hero, gen: landAt.gen() });
  });
}

export async function makeWorld(seed, hero = null) {
  const t0 = now(), w = worker(seed >>> 0); let s = null, ms = 0, t1 = 0, via = 'worker';
  if (w) { const r = W.off ? null : await ask(w, seed >>> 0, hero); t1 = now(); if (r) try { s = await openWorld(r); ms = r.ms; } catch (e) { s = null; } }
  drop();
  if (!s) { via = 'main'; t1 = now(); s = bakeWorld(seed, hero); }
  makeWorld.last = { via, ms, here: Math.round(now() - t1), total: Math.round(now() - t0) };
  return s;
}
makeWorld.warm = (seed) => { const w = worker(seed >>> 0); if (w) w.postMessage({ cmd: 'warm', seed: seed >>> 0, gen: landAt.gen() }); return !!w; };
makeWorld.graph = (seed) => { // reprise avant la réponse : le graphe se bâtit ici, comme sans Worker (take ne remplace jamais un graphe déjà là)
  const w = worker(seed >>> 0); if (!w) return false;
  w.onmessage = (e) => { if (e.data.cmd === 'graph') zoneGraph.take(e.data.zones); if (W.w === w) drop(); }; w.postMessage({ cmd: 'graph', seed: seed >>> 0, gen: landAt.gen() }); return true;
};
makeWorld.last = null;
