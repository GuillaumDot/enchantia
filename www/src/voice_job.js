// www/src/voice_job.js — Le travail du gosier hors du fil du jeu (fluidité). Analyser une réplique (voice_tract.tractOf, 2,5 à 7 ms) puis la redire
// à la voix d'un habitant (revoice, 1 à 17 ms) dans l'image, c'était un à-coup à chaque passant qui parle, et quatre par seconde à l'arrivée dans
// un bourg. Ce même module, chargé en Worker, fait les deux ; voice_bank.js pose les résultats quand ils reviennent. Sans Worker (tests sous Node,
// vieux navigateur) ou s'il tombe en panne : voiceJob rend false et voice_bank calcule sur place, comme avant.
import { tractOf, revoice, whisper } from './voice_tract.js';

const isWorker = typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function';
const rms = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / (x.length || 1)); };

export function sayJob(T, o, soft) { // la réplique T redite avec le réglage o, au niveau de l'original, sans saturer
  let y = revoice(T, o); if (soft) y = whisper(y, T.sr, o.seed);
  const g = Math.min(3, rms(T.x) * (soft ? 0.5 : 1) / (rms(y) + 1e-6)); let pk = 0; for (let i = 0; i < y.length; i++) { y[i] *= g; if (Math.abs(y[i]) > pk) pk = Math.abs(y[i]); }
  if (pk > 0.97) for (let i = 0; i < y.length; i++) y[i] *= 0.97 / pk;
  return y;
}
sayJob.len = (T, o) => Math.ceil(T.x.length / (o.rate || 1)); // sa longueur, connue avant de la redire

let WK = null, id = 0; const JOBS = new Map();
function worker() {
  if (WK !== null) return WK; if (isWorker || typeof Worker === 'undefined') return (WK = false);
  const fail = (e) => { if (e && e.preventDefault) e.preventDefault(); WK = false; const L = [...JOBS.values()]; JOBS.clear(); for (const J of L) J.done(null); }; // en panne : chacun refait son calcul sur place
  try {
    WK = new Worker(new URL('./voice_job.js', import.meta.url), { type: 'module' }); WK.onerror = fail;
    WK.onmessage = (e) => { const J = JOBS.get(e.data.id); JOBS.delete(e.data.id); if (J) J.done(e.data.r); };
  } catch (e) { WK = false; }
  return WK;
}
export function voiceJob(m, move, done) { // m : { k: 'tract', x, sr } ou { k: 'say', T, o, soft } ; done(résultat, ou null si le Worker a lâché) ; false : pas de Worker, à faire sur place
  const w = worker(); if (!w) return false; m.id = ++id; JOBS.set(id, { done }); w.postMessage(m, move || []); return true;
}
voiceJob.on = () => !!worker();

if (isWorker) {
  self.onmessage = (e) => {
    const m = e.data, r = m.k === 'tract' ? tractOf(m.x, m.sr) : sayJob(m.T, m.o, m.soft), y = m.k === 'tract' ? r : r.slice();
    self.postMessage({ id: m.id, r: y }, m.k === 'tract' ? [...new Set([y.x.buffer, y.m.buffer, y.p.buffer])] : [y.buffer]);
  };
}
