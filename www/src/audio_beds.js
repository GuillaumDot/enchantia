// www/src/audio_beds.js — Lits d'ambiance stéréo EAV-5 (refonte v22) : vent selon le temps et la zone, pluie ou orage, lieu (taverne et
// forge en intérieur sur A.loc, sinon la zone ou la nuit), foule du marché, de la taverne, du village. Stéréo large déjà mixée « autour
// de la tête » : jamais dans un panoramique HRTF ni vers la réverbération (source -> gain -> bus). Fondu enchaîné 3 s, jamais de saut.
// Mémoire : 3 lits joués au plus (le temps, le lieu, la foule ; la foule cède sous la pluie), un lit muet libéré 30 s après, 4 décodés
// au plus (le plus ancien muet part d'abord). Repli : les boucles de main (amb_wind_loop, amb_rain, amb_z*, amb_loc_*, grillons)
// jouent tant que le lit qui les remplace n'est pas décodé ; ensuite elles se taisent (A.bed).
import { loopIt } from './audio_files.js';
import { windBed, rainBed, placeBed, crowdBed } from './audio_eav5.js';
import { windGain } from './audio_weather.js';

const MAX_ON = 3, MAX_DEC = 4, KEEP = 30, FADE = 3, CROWD_R2 = 15 * 15;
const S = { slot: { wind: null, rain: null, place: null, crowd: null }, idle: new Map(), n: 0 }; // slot -> { key, s, g, bus } ; url -> secondes muette
const url = (k) => `./audio/${k}.mp3`;
const ready = (A, k) => { const b = A.buf.get(url(k)); return b && b.duration ? b : null; };

function fadeOut(A, o) { // fondu 3 s puis arrêt ; le tampon reste décodé (libéré plus tard s'il ne sert plus)
  const t = A.ctx.currentTime, g = o.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + FADE); o.s.stop(t + FADE + 0.1);
}

// Met le lit `key` (ou rien) dans l'emplacement, au gain voulu. Rend true si le lit voulu joue.
export function bedTo(A, slot, key, gain, bus) {
  const cur = S.slot[slot], t = A.ctx.currentTime;
  if (cur && cur.key === key && cur.bus === bus) { cur.g.gain.setTargetAtTime(gain, t, 0.8); return true; }
  if (!key) { if (cur) { fadeOut(A, cur); S.slot[slot] = null; } return false; }
  const b = ready(A, key); if (!b) { if (!A.buf.has(url(key))) A.load(url(key)); return false; } // décodage en cours : l'ancien lit (ou la boucle de main) continue
  if (cur) fadeOut(A, cur);
  const s = A.ctx.createBufferSource(), g = A.ctx.createGain(), a = loopIt(s, b, key);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + FADE); s.connect(g); g.connect(bus); s.start(t, a + ((S.n++ * 7.31) % 20));
  S.slot[slot] = { key, s, g, bus };
  return true;
}

function freeIdle(A, dt) { // muets depuis 30 s, ou en trop : rendus au système
  const used = new Set(Object.values(S.slot).filter(Boolean).map((o) => url(o.key)));
  for (const u of used) S.idle.delete(u);
  let dec = 0; for (const u of S.idle.keys()) if (A.buf.get(u) && A.buf.get(u).duration) dec++;
  for (const [u, t] of [...S.idle].sort((a, b) => b[1] - a[1])) {
    const nt = t + dt; S.idle.set(u, nt);
    if (nt > KEEP || dec + used.size > MAX_DEC) { A.buf.delete(u); S.idle.delete(u); dec--; }
  }
}
function touched(k) { if (k) S.idle.set(url(k), S.idle.get(url(k)) || 0); }

// Habitants (pas les bêtes) à moins de 15 m de l'oreille : la densité de la foule.
export function crowdCount(meshes, x, z) {
  let n = 0; if (!meshes) return 0;
  for (const m of meshes.values()) { const u = m.userData; if (!m.visible || u.beast || u.faction === 0) continue; const dx = m.position.x - x, dz = m.position.z - z; if (dx * dx + dz * dz < CROWD_R2 && ++n >= 8) break; }
  return n;
}

// 4 Hz (audio.js) : o = { weather, zone, night, rain (0..1), loc (lieu le plus proche, audio_loc), n (foule) }. Rend les clés jouées.
export function stepBeds(A, o, dt) {
  if (!A.ctx || A.ctx.state !== 'running' || !A.load) return null;
  const w = o.weather | 0, z = o.zone | 0, wg = windGain(w, z), want = [];
  const [wk, wf] = windBed(w, z, A.windTier ?? -1), wGain = (wg > 0 ? 0.25 + 0.35 * Math.min(1, wg / 0.25) : 0.15) * wf * (A.indoor ? 0.5 : 1);
  want.push(['wind', wk, w === 3 ? 0.6 : wGain, A.amb]);
  const r = rainBed(w, o.rain ?? 0.6); want.push(['rain', r && r[0], r ? r[1] : 0, A.amb]);
  const p = placeBed(z, o.night, o.loc); want.push(['place', p && p[0], 0.3, p && p[1] && A.loc ? A.loc : A.amb]);
  const c = crowdBed(o.loc, z, o.n | 0); want.push(['crowd', c && c[0], c ? c[1] : 0, (o.loc === 'tavern' || o.loc === 'inn') && A.loc ? A.loc : A.amb]);
  let on = 0; const got = {};
  for (const [slot, key, gain, bus] of want) {
    const k = key && on < MAX_ON ? key : null; if (k) on++;
    if (S.slot[slot] && S.slot[slot].key !== k) touched(S.slot[slot].key);
    got[slot] = bedTo(A, slot, k, gain, bus) ? k : k && S.slot[slot] ? S.slot[slot].key : null; // le nouveau lit se décode : l'ancien joue encore, la boucle de main reste muette
  }
  freeIdle(A, dt);
  A.bed = got; // lu par audio_weather (vent de main), audio.js (pluie, zone), audio_loc (taverne, forge), audio_amb (grillons)
  return got;
}
stepBeds.state = S;
