// www/src/audio_loc.js — Ambiances de lieux du Bloc 5 (14 boucles amb_loc_*, 18 s, ≈ 3 Mo décodée chacune).
// Budget RAM : une boucle n'est chargée qu'à l'approche (25 m), libérée 30 s après la sortie, 2 boucles décodées au plus.
// Volume selon la distance à la porte (plein < 8 m, nul à 25 m), fondu 2 s ; l'ambiance de zone baisse de moitié pendant ce temps.
// Les intérieurs (taverne, temple, prison, relais) passent par le bus A.loc, hors du passe-bas 950 Hz des toits.
import { LOCATIONS } from './data_world.js';
import { SITES } from './settle_sites.js';

const NEAR = 4, FAR = 12.5, KEEP = 30, GAIN = 0.3, MAX = 2; // cases (1 case = 2 m), secondes
const FILE = { tavern: ['tavern', 1], tavern_port: ['port', 1], bathhouse: ['temple', 0.32], herbalist: ['temple', 0.32], black_market: ['bandit', 0.4] }; // lieux sans boucle dédiée : repli atténué
const INDOOR = /^(tavern|temple|prison|inn)$/;
let SRC = null;
const L = new Map(); // fichier -> { s, g, t (s depuis la sortie), url }

export function locSources() { // [{ x, y, f (fichier), m (gain) }] : lieux des bourgs + lieux de regroupement
  if (SRC) return SRC;
  SRC = [];
  for (const l of LOCATIONS) { const [f, m] = FILE[l.key] || [l.key, 1]; SRC.push({ x: l.x, y: l.y, f, m }); if (l.key === 'tavern_port') SRC.push({ x: l.x, y: l.y, f: 'tavern', m: 0.25 }); } // port : taverne en fond à -12 dB
  for (const t of SITES) if (t.amb !== 0) SRC.push({ x: t.x, y: t.y, f: t.amb || t.kind, m: t.amb ? 0.6 : 1 }); // lieux du grand monde : boucle la plus proche (settle_camps.js)
  return SRC;
}

// Le lit EAV-5 qui joue déjà ce lieu (audio_beds : taverne, forge, foule du marché) : la boucle amb_loc_* se tait.
const BED_OF = { tavern: 'amb_sur_tavern', port: 'amb_sur_tavern', inn: 'amb_sur_tavern', smithy: 'amb_sur_forge', market: 'amb_crowd_market' };
function bedHas(A, f) { const k = BED_OF[f], b = A.bed; return !!(k && b && (b.place === k || b.crowd === k)); }

export function locGain(d) { return d <= NEAR ? 1 : d >= FAR ? 0 : (FAR - d) / (FAR - NEAR); } // d en cases

function stop(A, f, o, free) {
  const t = A.ctx.currentTime;
  if (o.s) { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, 0.5); o.s.stop(t + 2.1); o.s = null; }
  if (free) { A.buf.delete(o.url); L.delete(f); } // rend la mémoire décodée
}

export function stepLocAmbience(A, px, py, dt) { // appelé à 4 Hz par audio.js
  if (!A.ctx || A.ctx.state !== 'running' || !A.load) return 0;
  const want = []; // les 2 lieux audibles les plus proches (un fichier ne compte qu'une fois)
  for (const q of locSources()) {
    const d = Math.hypot(q.x - px, q.y - py); if (d >= FAR) continue;
    const i = want.findIndex((w) => w.f === q.f);
    if (i >= 0) { if (d < want[i].d) { want[i].d = d; want[i].m = q.m; } } else want.push({ f: q.f, d, m: q.m });
  }
  want.sort((a, b) => a.d - b.d); want.length = Math.min(want.length, MAX);
  const t = A.ctx.currentTime; let heard = 0;
  for (const [f, o] of L) { // sortis de portée : fondu, puis libération après 30 s (tout de suite si la place manque)
    if (want.some((w) => w.f === f)) { o.t = 0; continue; }
    o.t += dt; if (o.s) stop(A, f, o, false);
    if (o.t > KEEP || L.size > MAX) stop(A, f, o, true);
  }
  for (const w of want) {
    let o = L.get(w.f);
    if (!o) { if (L.size >= MAX) continue; o = { s: null, g: null, t: 0, url: `./audio/amb_loc_${w.f}.mp3` }; L.set(w.f, o); A.load(o.url); }
    const b = A.buf.get(o.url); if (!b && !A.buf.has(o.url)) A.load(o.url); if (!b || !b.duration) continue; // pas encore décodée (ou fichier absent : silence)
    if (!o.s) {
      o.s = A.ctx.createBufferSource(); o.g = A.ctx.createGain(); o.s.buffer = b; o.s.loop = true; o.g.gain.value = 0;
      o.s.connect(o.g); o.g.connect(INDOOR.test(w.f) && A.loc ? A.loc : A.amb); o.s.start();
    }
    const g = GAIN * locGain(w.d) * w.m * (bedHas(A, w.f) ? 0 : 1); o.g.gain.setTargetAtTime(g, t, 0.6); heard = Math.max(heard, locGain(w.d));
  }
  const zt = A.bed && A.bed.place ? 0 : heard > 0.05 ? 0.175 : 0.35; // ambiance de zone à moitié tant qu'un lieu s'entend ; muette sous un lit EAV-5 (audio_beds)
  if (A.zoneAmb && A.zoneAmb.zt !== zt) { A.zoneAmb.zt = zt; const z = A.zoneAmb.g.gain; z.cancelScheduledValues(t); z.setTargetAtTime(zt, t, 0.7); }
  return L.size;
}
stepLocAmbience.loops = L;
