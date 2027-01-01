// www/src/audio_elem.js — Sons des éléments v22.2 (pack EAV-6, CC0) : le vent du moteur (elem_phys.windVec à la case du héros) choisit
// la boucle de vent par beau temps (basse, moyenne, forte : audio_eav5.windBed lit A.windTier) et lance des rafales venues de l'amont ;
// un feu de camp proche sonne vif ou en braises selon sa vie (elem_look.fireLife.gains), le crépitement de synthèse se tait alors ;
// l'eau qui dort (lac, mare large) clapote et le ruisseau se retire ; on patauge lourdement dès 0,22 m ; le travail sonne à l'instant
// où l'étape aboutit ; un feu meurt ou se noie ; le métier et les sens du guet (à l'affût seulement) ont leurs signaux discrets.
// Niveaux : RMS actif (tools/audio_levels.mjs) 3 à 9 dB au-dessus des sons qu'ils côtoient ; banc du moteur (tools/pw/audio.mjs --mix, 3 m) :
// hache -25,8 dB contre act_chop -33,7, pas dans l'eau -29,5 contre step_water -41,4 -> ELEM_MIX (hache ramenée au niveau d'act_chop).
import { getCell } from './grid.js';
import { windVec, fireState } from './elem_phys.js';
import { waterDepthAt } from './elem_water.js';
import { windLevel, cueOf, fireLife, LOOK } from './elem_look.js'; import { noticedBy } from './npc_sense.js'; import { getNpc } from './state.js';
import { heardShown } from './heard.js';
import { loopIt } from './audio_files.js';

export const ELEM_MIX = Object.freeze({ work_axe_wood: 0.4, work_pick_ore: 0.4, work_hoe: 0.4, work_harvest: 0.6, work_tree_fall: 0.7, step_wade: 0.45,
  el_fire_die: 0.5, el_fire_quench: 0.6, el_wind_gust: 0.35, sig_job_tick: 0.4, sig_job_done: 0.5, sig_perc_seen: 0.4, sig_perc_heard: 0.4, fire: 0.45, lake: 0.25 });
const FIRE_R = 14, KEEP = 30, G = [0, 0];
const L = { A: null, play: null, loops: {}, gustT: 0, gust: 0, cd: 0, seen: new Map(), last: {} };

function loopTo(A, slot, key, gain, dt, bus = A.amb) { // boucle stéréo sur le bus Ambiance (le dehors) ou A.loc (ce qui est là, sous le même toit) ; muette 30 s : arrêtée, tampon rendu
  let o = L.loops[slot]; const url = `./audio/${key}.mp3`;
  if (!o) {
    if (gain <= 0.001) return false;
    const b = A.buf.get(url); if (!b || !b.duration) { if (!A.buf.has(url)) A.load(url); return false; }
    const s = A.ctx.createBufferSource(), g = A.ctx.createGain(), a = loopIt(s, b, key); g.gain.value = 0; s.connect(g); g.connect(bus || A.amb); s.start(0, a);
    o = L.loops[slot] = { s, g, idle: 0, url };
  }
  o.g.gain.setTargetAtTime(gain, A.ctx.currentTime, 0.6);
  if (gain > 0.001) o.idle = 0; else if ((o.idle += dt) > KEEP) { o.s.stop(); A.buf.delete(o.url); L.loops[slot] = null; return false; }
  return true;
}

function nearCamp(app, s, x, z) { // feu de camp le plus proche (les feux posés du rendu, puis ceux du moteur) : [distance, vie]
  const c = app && app.fires ? app : null; let bd = 1e9, life = 1;
  if (c) for (let j = 0; j < (c.fireBase | 0); j++) { const d = (c.fires[j * 3] - x) ** 2 + (c.fires[j * 3 + 2] - z) ** 2; if (d < bd) { bd = d; const f = fireState(s, Math.round(c.fires[j * 3] / 2), Math.round(c.fires[j * 3 + 2] / 2)); life = f ? fireLife(f) : 1; } }
  const wf = s.wt && s.wt.fires; if (wf) for (const f of wf.values()) { const d = (f.x * 2 - x) ** 2 + (f.y * 2 - z) ** 2; if (d < bd && f.fuel > 0) { bd = d; life = fireLife(f); } }
  return [Math.sqrt(bd), life];
}
function stillWater(s, gx, gy) { // part d'eau dans les 9 × 9 cases autour : un lac est large, un ruisseau étroit
  let n = 0; for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if ((getCell(s.grid, gx + x, gy + y) & 15) === 4) n++;
  return n < 30 ? 0 : Math.min(1, (n - 30) / 30);
}
const SENSE_R = 14, NS = {};
function senseOne(s, idx, p) { // à l'affût : un habitant qui vient de vous voir, ou de vous entendre (front montant, 0,5 s entre deux signaux)
  const n = getNpc(s, idx, NS); if (idx === s.playerIdx || Math.abs(n.gridX - p.gridX) > SENSE_R || Math.abs(n.gridY - p.gridY) > SENSE_R) return;
  const k = noticedBy(s, idx), was = L.seen.get(idx) | 0; L.seen.set(idx, k);
  if (k > was && L.cd <= 0) { L.play.ui(k === 2 ? 'sig_perc_seen' : 'sig_perc_heard', ELEM_MIX.sig_perc_seen); L.cd = 0.5; }
}

// 4 Hz (audio.js playerPulse, avant les lits) : p = le héros (getNpc).
export function stepElemAudio(A, s, p, dt) {
  if (!A || !A.ctx || A.ctx.state !== 'running' || !A.load || !s.grid) return null;
  const w = windVec(s, p.gridX, p.gridY), lv = windLevel(w.speed);
  A.windTier = windLevel.tier(lv, A.windTier ?? -1); A.windK = lv;
  L.gustT -= dt; L.cd -= dt;
  if (w.gust > 0.25 && L.gust <= 0.25 && L.gustT <= 0 && !A.indoor && s.weather <= 1 && lv > 0.3 && w.speed > 0) { // rafale qui arrive de l'amont, 8 m
    L.gustT = 4; L.play.at('el_wind_gust', A.lx - (w.vx / w.speed) * 8, 3, A.lz - (w.vz / w.speed) * 8, ELEM_MIX.el_wind_gust * (0.6 + 0.4 * lv));
  }
  L.gust = w.gust;
  const [d, life] = nearCamp(A.app, s, A.lx, A.lz), k = d < FIRE_R && (!A.indoor || A.lx < -10240) ? Math.pow(1 - d / FIRE_R, 1.5) * ELEM_MIX.fire : 0;
  fireLife.gains(life, G);
  const on = loopTo(A, 'fire', 'amb_fire_bright', k * G[0], dt, A.loc) | loopTo(A, 'ember', 'amb_fire_embers', k * G[1], dt, A.loc);
  A.elemFire = !!on && k > 0; // audio.js : le crépitement de synthèse (audio_amb) se tait près d'un feu qui a ses boucles
  A.lakeK = A.indoor ? 0 : stillWater(s, p.gridX, p.gridY); loopTo(A, 'lake', 'amb_water_lake', A.lakeK * ELEM_MIX.lake * (s.weather === 2 || s.weather === 3 ? 0.6 : 1), dt);
  loopTo(A, 'sewer', 'amb_river', A.lx < -10240 && stepElemAudio.sewer ? stepElemAudio.sewer(s, p) : 0, dt, A.loc); // l'eau qui court dans l'égout (drain_fx.js)
  if (heardShown(s)) for (let i = 0; i < s.npcCount; i++) senseOne(s, i, p); else L.seen.clear();
  return A.windTier;
}

// Pas dans l'eau (audio.js playSurfaceFootstep) : 'step_wade' dès 0,22 m (jusqu'à 1,1 m), hors pont, glace et barque ; '' sinon.
stepElemAudio.wade = (s, x, y) => {
  if (!s || !s.grid) return '';
  const v = getCell(s.grid, x, y); if ((v & 15) !== 4 || ((v >> 10) & 3) === 3) return '';
  const d = waterDepthAt(s, x, y); return d >= LOOK.wadeStep && d <= LOOK.wadeMax ? 'step_wade' : '';
};

// Événements du moteur v22.2 : feu éteint, étape de travail aboutie, objectif du métier (le héros seul, sur le bus UI).
export function feedElemAudio(app, ev) {
  const s = app.state; if (!L.play || !ev) return 0;
  let n = 0;
  for (const e of ev) {
    if (e.t !== 'fire_out' && e.t !== 'work_stage' && e.t !== 'work_stop' && e.t !== 'quota_prog' && e.t !== 'quota_done') continue;
    if (e.t === 'work_stage') L.last[e.idx] = e.stage;
    const c = cueOf(e, s, e.t === 'work_stop' ? L.last[e.idx] : ''); if (!c || !c.snd) continue;
    const g = (ELEM_MIX[c.snd] || 0.5) * c.vol;
    if (c.ui) { if (e.idx === s.playerIdx) { L.play.ui(c.snd, g); n++; } continue; }
    L.play.at(c.snd, e.x * 2, c.y, e.y * 2, g); n++;
  }
  return n;
}

export function wireElemAudio(A, play) { L.A = A; L.play = play; return L; } // play = { at(key, x, y, z, vol), ui(key, vol) } d'audio.js
stepElemAudio.state = L;
