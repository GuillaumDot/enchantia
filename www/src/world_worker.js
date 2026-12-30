// www/src/world_worker.js — Le monde neuf naît ici, hors du fil qui dessine : relief, bourgs, 500 à 700 êtres, tenues, stocks, attelages.
// La graine d'abord (les bourgs et les routes en naissent au chargement des modules : boot.js), les règles ensuite, le monde enfin.
// Chaque message porte aussi gen, la génération du terrain (land.js). Messages : { cmd: 'warm', seed } charge les règles pendant que le titre est à l'écran ; { cmd: 'make', seed, hero } rend
// { cmd: 'made', bytes (fichier de sauvegarde, save.exportSaveFile), start, zones (zone_graph), ms } ou { cmd: 'fail', why } ;
// { cmd: 'graph', seed } rend { cmd: 'graph', zones } : une partie gardée va reprendre. Appelé par world_gen.js.
let RULES = null;
const rules = (seed, gen) => { if (!RULES) { globalThis.ENCHANTIA_SEED = seed >>> 0; globalThis.ENCHANTIA_GEN = gen; RULES = import('./world_gen.js'); } return RULES; };

if (typeof self !== 'undefined' && typeof document === 'undefined' && typeof self.postMessage === 'function') self.onmessage = async (e) => {
  const m = e.data || {};
  try {
    const G = await rules(m.seed, m.gen); if (m.cmd === 'graph') return self.postMessage({ cmd: 'graph', zones: G.packWorld.zones() }); if (m.cmd !== 'make') return self.postMessage({ cmd: 'ready' });
    const t0 = performance.now(), p = G.packWorld(G.bakeWorld(m.seed, m.hero));
    self.postMessage({ cmd: 'made', bytes: p.bytes, start: p.start, zones: p.zones, ms: Math.round(performance.now() - t0) }, [p.bytes.buffer]);
  } catch (err) { self.postMessage({ cmd: 'fail', why: String((err && err.message) || err).slice(0, 200) }); }
};
