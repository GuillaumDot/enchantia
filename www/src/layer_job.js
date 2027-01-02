// www/src/layer_job.js — Le calcul complet des couches d'une tenue, hors du fil du jeu. Ranger une tenue au millimètre (couloir des
// bras, axes, layer_fit.fitLayers : ce qui se voit du dehors, peau cachée retirée, solveur) coûte 10 à 60 ms : fait dans l'image,
// c'est un à-coup à chaque habitant neuf qui s'approche. gfx_layers.js pose donc tout de suite le rangement rapide (quick : pièces
// dessus, dessous, peau rentrée, 3-8 ms) et confie le reste à ce module chargé en Worker ; le résultat remplace le premier dès
// qu'il revient. fitJob est pur : sans Worker (tests sous Node, vieux navigateur), gfx_layers l'appelle directement.
// Entrée  { parts: [{ key, P, I, Z, G }], S, SG, yArm, quick }  (positions de repos, index, zone et groupe d'os par sommet ; squelette)
// Sortie  { push, lane, D, rim, left } : par part, la poussée le long du dehors D, le tassement en x du couloir des bras (ou null),
//         les sommets couverts (couture, ou null) ; left : traversées visibles qui restent au repos (-1 : rapide, pas compté).
import { fitLayers, axisOf } from './layer_fit.js';
import { armLane } from './layer_cut.js';

export function fitJob(job) {
  const parts = job.parts, lane = armLane(parts, job.yArm);
  for (const p of parts) Object.assign(p, axisOf(p.P, job.S, job.SG, /hair_/.test(p.key) ? null : p.G));
  const push = fitLayers(parts, job.yArm, job.quick ? 1 : 0);
  return { push: Array.from(push), lane, D: parts.map((p) => p.D), rim: push.rim.map((r) => (r.some((v) => v) ? r : null)), left: push.left };
}

const isWorker = typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function';
if (isWorker) {
  self.onmessage = (e) => {
    try {
      const r = fitJob(e.data); r.id = e.data.id;
      self.postMessage(r, [...r.push, ...r.D, ...r.lane, ...r.rim].filter(Boolean).map((a) => a.buffer));
    } catch (err) { self.postMessage({ id: e.data.id, error: String((err && err.message) || err) }); }
  };
}
